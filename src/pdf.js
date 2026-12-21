import { jsPDF } from 'jspdf'
import autoTableModule from 'jspdf-autotable'
import { monthLabel, fmt, fmtDate, payKey, todayISO } from './utils.js'

// works with both the browser (ESM) and Node (CommonJS) builds of the plugin
const autoTable =
  typeof autoTableModule === 'function' ? autoTableModule : autoTableModule.default || autoTableModule.autoTable

const GREEN = [22, 163, 106]
const RED = [220, 38, 38]
const AMBER = [202, 138, 4]
const INK = [24, 27, 34]
const GREY = [107, 114, 128]
const HEAD = [31, 41, 55]
const M = 14 // page margin (mm)

const monthStats = (c, idx) => {
  let paid = 0
  let cash = 0
  let online = 0
  c.members.forEach((m) => {
    const r = c.payments[payKey(m.id, idx)]
    if (r?.paid) {
      paid++
      if (r.mode === 'online') online += c.perMonth
      else cash += c.perMonth
    }
  })
  return { paid, unpaid: c.members.length - paid, cash, online, collected: cash + online }
}

const paidCountOf = (c, memberId) => {
  let n = 0
  for (let i = 0; i < c.totalMonths; i++) if (c.payments[payKey(memberId, i)]?.paid) n++
  return n
}

const tableDefaults = {
  theme: 'grid',
  margin: { left: M, right: M },
  styles: { fontSize: 9.5, cellPadding: 2.6, textColor: INK, lineColor: [220, 223, 228], lineWidth: 0.2 },
  headStyles: { fillColor: HEAD, textColor: 255, fontStyle: 'bold' },
  alternateRowStyles: { fillColor: [247, 248, 250] },
}

const heading = (doc, text, y) => {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...INK)
  doc.text(text, M, y)
}

const colorStatus = (colIndex, texts) => (data) => {
  if (data.section !== 'body' || data.column.index !== colIndex) return
  const t = String(data.cell.raw)
  if (texts.ok.includes(t)) {
    data.cell.styles.textColor = GREEN
    data.cell.styles.fontStyle = 'bold'
  } else if (texts.bad.includes(t)) {
    data.cell.styles.textColor = RED
    data.cell.styles.fontStyle = 'bold'
  } else if (texts.warn?.includes(t)) {
    data.cell.styles.textColor = AMBER
    data.cell.styles.fontStyle = 'bold'
  }
}

function summaryPage(doc, c) {
  const W = doc.internal.pageSize.getWidth()
  const start = monthLabel(c.startMonth, 0)
  const end = monthLabel(c.startMonth, c.totalMonths - 1)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...INK)
  doc.text(c.name, M, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...GREY)
  doc.text(`BC report  |  ${start} to ${end}  |  Generated on ${fmtDate(todayISO())}`, M, 27)
  doc.setDrawColor(...GREEN)
  doc.setLineWidth(0.8)
  doc.line(M, 31, W - M, 31)

  let collected = 0
  for (let i = 0; i < c.totalMonths; i++) collected += monthStats(c, i).collected
  const expected = c.members.length * c.totalMonths * c.perMonth

  heading(doc, 'Summary', 40)
  autoTable(doc, {
    ...tableDefaults,
    startY: 43,
    body: [
      ['Members', `${c.members.length} added (of ${c.totalMembers})`],
      ['Amount per member, per month', fmt(c.perMonth)],
      ['Total months', `${c.totalMonths}  (${start} to ${end})`],
      ['BC amount each month', fmt(c.perMonth * c.totalMembers)],
      ['Total collected so far', fmt(collected)],
      ['Still unpaid (all months)', fmt(Math.max(expected - collected, 0))],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70, fillColor: [243, 244, 246] } },
  })

  const sorted = [...c.members].sort((a, b) => a.payoutMonth - b.payoutMonth)
  heading(doc, 'Members', doc.lastAutoTable.finalY + 12)
  autoTable(doc, {
    ...tableDefaults,
    startY: doc.lastAutoTable.finalY + 15,
    head: [['#', 'Member', 'Receives BC in', 'Installments paid', 'Amount paid', 'BC status']],
    body: sorted.map((m, i) => {
      const n = paidCountOf(c, m.id)
      return [
        i + 1,
        m.name,
        monthLabel(c.startMonth, m.payoutMonth),
        `${n} / ${c.totalMonths}`,
        fmt(n * c.perMonth),
        m.delivered ? `Delivered${m.deliveredDate ? ' (' + fmtDate(m.deliveredDate) + ')' : ''}` : 'Not delivered',
      ]
    }),
    columnStyles: { 0: { cellWidth: 10 } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.column.index === 5) {
        const delivered = String(d.cell.raw).startsWith('Delivered')
        d.cell.styles.textColor = delivered ? GREEN : AMBER
        d.cell.styles.fontStyle = 'bold'
      }
    },
  })

  heading(doc, 'Month overview', doc.lastAutoTable.finalY + 12)
  autoTable(doc, {
    ...tableDefaults,
    startY: doc.lastAutoTable.finalY + 15,
    head: [['Month', 'BC goes to', 'Paid', 'Unpaid', 'Collected']],
    body: Array.from({ length: c.totalMonths }, (_, i) => {
      const s = monthStats(c, i)
      const who = c.members.find((m) => m.payoutMonth === i)
      return [monthLabel(c.startMonth, i), who ? who.name : '-', s.paid, s.unpaid, fmt(s.collected)]
    }),
  })
}

function monthPage(doc, c, idx) {
  doc.addPage()
  const W = doc.internal.pageSize.getWidth()
  const label = monthLabel(c.startMonth, idx)
  const s = monthStats(c, idx)
  const who = c.members.find((m) => m.payoutMonth === idx)
  const pot = c.perMonth * c.totalMembers

  // header band
  doc.setFillColor(...HEAD)
  doc.rect(0, 0, W, 24, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text(label, M, 15)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`${c.name}  |  Month ${idx + 1} of ${c.totalMonths}`, W - M, 15, { align: 'right' })

  // BC receiver
  heading(doc, 'BC receiver', 34)
  autoTable(doc, {
    ...tableDefaults,
    startY: 37,
    body: [
      ['Receives BC this month', who ? who.name : 'Not assigned'],
      ['BC amount', fmt(pot)],
      ['Status', who ? (who.delivered ? `Delivered${who.deliveredDate ? ' on ' + fmtDate(who.deliveredDate) : ''}` : 'Not delivered yet') : '-'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60, fillColor: [243, 244, 246] } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.row.index === 2 && d.column.index === 1 && who) {
        d.cell.styles.textColor = who.delivered ? GREEN : AMBER
        d.cell.styles.fontStyle = 'bold'
      }
    },
  })

  heading(doc, 'Collection', doc.lastAutoTable.finalY + 10)
  autoTable(doc, {
    ...tableDefaults,
    startY: doc.lastAutoTable.finalY + 13,
    head: [['Paid', 'Unpaid', 'Collected', 'Remaining', 'Cash', 'Online']],
    body: [[s.paid, s.unpaid, fmt(s.collected), fmt(Math.max(pot - s.collected, 0)), fmt(s.cash), fmt(s.online)]],
    styles: { ...tableDefaults.styles, halign: 'center' },
    alternateRowStyles: {},
  })

  heading(doc, 'Member payments', doc.lastAutoTable.finalY + 10)
  autoTable(doc, {
    ...tableDefaults,
    startY: doc.lastAutoTable.finalY + 13,
    head: [['#', 'Member', 'Status', 'Method', 'Date paid', 'Amount']],
    body: c.members.map((m, i) => {
      const r = c.payments[payKey(m.id, idx)]
      return [
        i + 1,
        m.payoutMonth === idx ? `${m.name} (BC month)` : m.name,
        r?.paid ? 'Paid' : 'Unpaid',
        r?.paid ? (r.mode === 'online' ? 'Online' : 'Cash') : '-',
        r?.paid ? fmtDate(r.date) : '-',
        r?.paid ? fmt(c.perMonth) : '-',
      ]
    }),
    columnStyles: { 0: { cellWidth: 10 } },
    didParseCell: colorStatus(2, { ok: ['Paid'], bad: ['Unpaid'] }),
  })
}

export function buildReport(committees) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  committees.forEach((c, n) => {
    if (n > 0) doc.addPage()
    summaryPage(doc, c)
    for (let i = 0; i < c.totalMonths; i++) monthPage(doc, c, i)
  })

  const pages = doc.internal.getNumberOfPages()
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...GREY)
    doc.text(`Page ${p} of ${pages}`, W / 2, H - 8, { align: 'center' })
  }
  return doc
}

export function downloadReport(committees, name) {
  const safe = (name || 'bc-report').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'bc-report'
  buildReport(committees).save(`${safe}-${todayISO()}.pdf`)
}
