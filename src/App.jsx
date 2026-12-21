import { useEffect, useMemo, useRef, useState } from 'react'

/* ---------- helpers ---------- */
const KEY = 'bc-hisab-v1'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
const pad = (n) => String(n).padStart(2, '0')
const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const nowMonthISO = () => todayISO().slice(0, 7)
const monthLabel = (start, i) => {
  const [y, m] = start.split('-').map(Number)
  const t = m - 1 + i
  return `${MONTHS[t % 12]} ${y + Math.floor(t / 12)}`
}
const currentIndex = (start) => {
  const [y, m] = start.split('-').map(Number)
  const [ty, tm] = nowMonthISO().split('-').map(Number)
  return (ty - y) * 12 + (tm - m)
}
const fmt = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-PK')
const fmtDate = (iso) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
const payKey = (memberId, idx) => `${memberId}:${idx}`

const loadData = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.committees)) return parsed
    }
  } catch (e) {
    /* ignore */
  }
  return { committees: [] }
}

const downloadPdf = async (committees, name) => {
  try {
    const { downloadReport } = await import('./pdf.js')
    downloadReport(committees, name)
  } catch (e) {
    alert('Could not create the PDF. Please try again.')
  }
}

/* ---------- small UI pieces ---------- */
function Modal({ title, onClose, children }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Band karo">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

/* ---------- Payment sheet ---------- */
function PaySheet({ committee, member, idx, onSave, onClose }) {
  const rec = committee.payments[payKey(member.id, idx)]
  const [paid, setPaid] = useState(rec ? rec.paid : true)
  const [mode, setMode] = useState(rec?.mode || 'cash')
  const [date, setDate] = useState(rec?.date || todayISO())

  return (
    <Modal title={`${member.name} · ${monthLabel(committee.startMonth, idx)}`} onClose={onClose}>
      <p className="muted">Amount to be paid: {fmt(committee.perMonth)}</p>
      <div className="seg">
        <button className={paid ? 'seg-on ok' : ''} onClick={() => setPaid(true)}>
          ✅ Paid
        </button>
        <button className={!paid ? 'seg-on bad' : ''} onClick={() => setPaid(false)}>
          ❌ Unpaid
        </button>
      </div>
      {paid && (
        <>
          <div className="seg">
            <button className={mode === 'cash' ? 'seg-on' : ''} onClick={() => setMode('cash')}>
              💵 Cash
            </button>
            <button className={mode === 'online' ? 'seg-on' : ''} onClick={() => setMode('online')}>
              📲 Online
            </button>
          </div>
          <Field label="Payment Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </>
      )}
      <button
        className="btn primary full"
        onClick={() => onSave(paid ? { paid: true, mode, date: date || todayISO() } : null)}
      >
        Save
      </button>
    </Modal>
  )
}

/* ---------- Member ledger (saare mahine) ---------- */
function Ledger({ committee, member, onPick, onClose }) {
  const total = committee.totalMonths
  let paidCount = 0
  for (let i = 0; i < total; i++) if (committee.payments[payKey(member.id, i)]?.paid) paidCount++
  return (
    <Modal title={member.name} onClose={onClose}>
      <p className="muted">
        {paidCount}/{total} Month paid · {fmt(paidCount * committee.perMonth)} paid · {fmt((total - paidCount) * committee.perMonth)} remaining
      </p>
      <div className="list">
        {Array.from({ length: total }, (_, i) => {
          const r = committee.payments[payKey(member.id, i)]
          return (
            <button key={i} className="row tap" onClick={() => onPick(i)}>
              <div className="row-main">
                <b>
                  {monthLabel(committee.startMonth, i)} {member.payoutMonth === i && <span title="BC month">🎁</span>}
                </b>
                {r?.paid && (
                  <small>
                    {r.mode === 'online' ? 'Online' : 'Cash'} · {fmtDate(r.date)}
                  </small>
                )}
              </div>
              <span className={'chip ' + (r?.paid ? 'ok' : 'bad')}>{r?.paid ? 'Paid' : 'Unpaid'}</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

/* ---------- Home ---------- */
function Home({ data, setData, open }) {
  const [creating, setCreating] = useState(data.committees.length === 0)
  const [f, setF] = useState({
    name: '',
    totalMembers: 10,
    perMonth: 5000,
    startMonth: nowMonthISO(),
    totalMonths: 10,
  })
  const [monthsTouched, setMonthsTouched] = useState(false)

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const endLabel =
    f.startMonth && Number(f.totalMonths) > 0 ? monthLabel(f.startMonth, Number(f.totalMonths) - 1) : '—'

  const create = () => {
    const tm = Number(f.totalMembers)
    const mo = Number(f.totalMonths)
    const pm = Number(f.perMonth)
    if (!f.name.trim()) return alert('Enter BC name')
    if (!(tm > 0) || !(mo > 0) || !(pm > 0) || !f.startMonth) return alert('enter fields correctly')
    const c = {
      id: uid(),
      name: f.name.trim(),
      totalMembers: tm,
      perMonth: pm,
      startMonth: f.startMonth,
      totalMonths: mo,
      members: [],
      payments: {},
      createdAt: Date.now(),
    }
    setData((d) => ({ ...d, committees: [c, ...d.committees] }))
    setCreating(false)
    setF({ ...f, name: '' })
    open(c.id)
  }

  return (
    <div className="page">
      <header className="top">
        <h1>💰 Digi BC</h1>
        <p className="muted">Comittee calculation at one place</p>
      </header>

      {!creating && (
        <button className="btn primary full" onClick={() => setCreating(true)}>
          ＋ Create new BC
        </button>
      )}

      {creating && (
        <section className="card">
          <h2>New BC (Committee)</h2>
          <Field label="BC Name">
            <input
              placeholder="Example: BC abc"
              value={f.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <div className="two">
            <Field label="Total members">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={f.totalMembers}
                onChange={(e) => {
                  set('totalMembers', e.target.value)
                  if (!monthsTouched) set('totalMonths', e.target.value)
                }}
              />
            </Field>
            <Field label="Per month amount">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={f.perMonth}
                onChange={(e) => set('perMonth', e.target.value)}
              />
            </Field>
          </div>
          <div className="two">
            <Field label="Start month">
              <input type="month" value={f.startMonth} onChange={(e) => set('startMonth', e.target.value)} />
            </Field>
            <Field label="Total month">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={f.totalMonths}
                onChange={(e) => {
                  setMonthsTouched(true)
                  set('totalMonths', e.target.value)
                }}
              />
            </Field>
          </div>
          <div className="info">
            📅 {f.startMonth ? monthLabel(f.startMonth, 0) : '—'} to {endLabel} · Every month BC:{' '}
            <b>{fmt(Number(f.totalMembers) * Number(f.perMonth))}</b>
          </div>
          <div className="two">
            <button className="btn primary" onClick={create}>
              Create BC
            </button>
            {data.committees.length > 0 && (
              <button className="btn" onClick={() => setCreating(false)}>
                Cancel
              </button>
            )}
          </div>
        </section>
      )}

      <div className="list">
        {data.committees.map((c) => {
          const delivered = c.members.filter((m) => m.delivered).length
          return (
            <button key={c.id} className="card tap" onClick={() => open(c.id)}>
              <div className="row-main">
                <h2>{c.name}</h2>
                <small>
                  {monthLabel(c.startMonth, 0)} → {monthLabel(c.startMonth, c.totalMonths - 1)}
                </small>
              </div>
              <div className="stats">
                <div>
                  <b>
                    {c.members.length}/{c.totalMembers}
                  </b>
                  <small>Members</small>
                </div>
                <div>
                  <b>{fmt(c.perMonth)}</b>
                  <small>Per month</small>
                </div>
                <div>
                  <b>{c.totalMonths}</b>
                  <small>Month</small>
                </div>
                <div>
                  <b>{delivered}</b>
                  <small>Delivered</small>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Committee screen ---------- */
function CommitteeView({ committee: c, updateC, back, deleteC, data, setData }) {
  const [tab, setTab] = useState('month')
  const total = c.totalMonths
  const curIdx = currentIndex(c.startMonth)
  const [idx, setIdx] = useState(Math.min(Math.max(curIdx, 0), total - 1))
  const [filter, setFilter] = useState('all')
  const [pay, setPay] = useState(null) // {memberId, idx}
  const [ledger, setLedger] = useState(null) // memberId
  const chipsRef = useRef(null)

  useEffect(() => {
    const el = chipsRef.current?.querySelector('.on')
    el?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [idx, tab])

  const monthStats = useMemo(() => {
    let paid = 0, cash = 0, online = 0
    c.members.forEach((m) => {
      const r = c.payments[payKey(m.id, idx)]
      if (r?.paid) {
        paid++
        if (r.mode === 'online') online += c.perMonth
        else cash += c.perMonth
      }
    })
    return { paid, unpaid: c.members.length - paid, cash, online, collected: cash + online }
  }, [c, idx])

  const payoutMember = c.members.find((m) => m.payoutMonth === idx)
  const bcAmount = c.perMonth * c.totalMembers

  const savePay = (memberId, i, rec) => {
    updateC(c.id, (x) => {
      const payments = { ...x.payments }
      if (rec) payments[payKey(memberId, i)] = rec
      else delete payments[payKey(memberId, i)]
      return { ...x, payments }
    })
    setPay(null)
  }

  const toggleDelivered = (m) =>
    updateC(c.id, (x) => ({
      ...x,
      members: x.members.map((y) =>
        y.id === m.id
          ? { ...y, delivered: !y.delivered, deliveredDate: !y.delivered ? todayISO() : null }
          : y
      ),
    }))

  /* members tab state */
  const [mName, setMName] = useState('')
  const [mMonth, setMMonth] = useState('')
  const takenMonths = new Set(c.members.map((m) => m.payoutMonth))
  const full = c.members.length >= c.totalMembers

  const addMember = () => {
    if (!mName.trim()) return alert('Enter member name')
    if (mMonth === '') return alert('select BC month of that person')
    if (full) return alert('Total members poore ho gaye')
    const m = { id: uid(), name: mName.trim(), payoutMonth: Number(mMonth), delivered: false, deliveredDate: null }
    updateC(c.id, (x) => ({ ...x, members: [...x.members, m] }))
    setMName('')
    setMMonth('')
  }

  const removeMember = (m) => {
    if (!confirm(`"${m.name}" are you sure to remove?.Payment of that person will also be deleted.`)) return
    updateC(c.id, (x) => {
      const payments = { ...x.payments }
      Object.keys(payments).forEach((k) => k.startsWith(m.id + ':') && delete payments[k])
      return { ...x, members: x.members.filter((y) => y.id !== m.id), payments }
    })
  }

  const changePayoutMonth = (m, v) =>
    updateC(c.id, (x) => ({
      ...x,
      members: x.members.map((y) => (y.id === m.id ? { ...y, payoutMonth: Number(v) } : y)),
    }))

  /* settings tab */
  const [sName, setSName] = useState(c.name)
  const [sAmt, setSAmt] = useState(c.perMonth)
  const [sMembers, setSMembers] = useState(c.totalMembers)
  const [sMonths, setSMonths] = useState(c.totalMonths)

  const saveSettings = () => {
    const am = Number(sAmt), mo = Number(sMonths), tm = Number(sMembers)
    if (!sName.trim() || !(am > 0) || !(mo > 0) || !(tm > 0)) return alert('Enter fields correctlt.')
    const maxPayout = c.members.reduce((a, m) => Math.max(a, m.payoutMonth), -1)
    if (mo < maxPayout + 1)
      return alert(`Kisi member ka BC mahina ${monthLabel(c.startMonth, maxPayout)} hai, is se kam mahine nahi ho sakte.`)
    if (tm < c.members.length) return alert('Total members, maujooda members se kam nahi ho sakte.')
    updateC(c.id, (x) => ({ ...x, name: sName.trim(), perMonth: am, totalMonths: mo, totalMembers: tm }))
    if (idx > mo - 1) setIdx(mo - 1)
    alert('Save successfully ✅')
  }

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bc-backup-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importBackup = (file) => {
    if (!file) return
    const r = new FileReader()
    r.onload = () => {
      try {
        const parsed = JSON.parse(r.result)
        if (!Array.isArray(parsed.committees)) throw new Error('bad')
        if (!confirm('Are you sure you want change the current month?')) return
        setData(parsed)
        back()
      } catch {
        alert('Currepted file')
      }
    }
    r.readAsText(file)
  }

  const rows = c.members.filter((m) => {
    const paid = !!c.payments[payKey(m.id, idx)]?.paid
    return filter === 'all' || (filter === 'paid' ? paid : !paid)
  })

  const payMember = pay && c.members.find((m) => m.id === pay.memberId)
  const ledgerMember = ledger && c.members.find((m) => m.id === ledger)

  return (
    <div className="page with-tabs">
      <header className="top bar">
        <button className="icon-btn" onClick={back} aria-label="Wapis">
          ←
        </button>
        <div>
          <h1>{c.name}</h1>
          <p className="muted">
            {monthLabel(c.startMonth, 0)} → {monthLabel(c.startMonth, total - 1)} · {fmt(c.perMonth)}/month
          </p>
        </div>
      </header>

      {/* ---------------- MAHINA ---------------- */}
      {tab === 'month' && (
        <>
          <div className="chips" ref={chipsRef}>
            {Array.from({ length: total }, (_, i) => (
              <button key={i} className={'mchip' + (i === idx ? ' on' : '') + (i === curIdx ? ' now' : '')} onClick={() => setIdx(i)}>
                {monthLabel(c.startMonth, i)}
              </button>
            ))}
          </div>

          <section className="card payout">
            <div className="row-main">
              <small>🎁 {monthLabel(c.startMonth, idx)} BC</small>
              <h2>{payoutMember ? payoutMember.name : 'No member set yet'}</h2>
              <small>BC amount: {fmt(bcAmount)}</small>
            </div>
            {payoutMember && (
              <button
                className={'btn ' + (payoutMember.delivered ? 'okbtn' : 'primary')}
                onClick={() => toggleDelivered(payoutMember)}
              >
                {payoutMember.delivered ? '✅ BC Delivered' : 'Please Deliver BC'}
              </button>
            )}
          </section>

          <section className="stats card">
            <div>
              <b className="g">{monthStats.paid}</b>
              <small>Paid</small>
            </div>
            <div>
              <b className="r">{monthStats.unpaid}</b>
              <small>Unpaid</small>
            </div>
            <div>
              <b>{fmt(monthStats.collected)}</b>
              <small>Collected</small>
            </div>
            <div>
              <b>{fmt(Math.max(bcAmount - monthStats.collected, 0))}</b>
              <small>Remaining</small>
            </div>
          </section>
          <p className="muted small">
            💵 Cash {fmt(monthStats.cash)} · 📲 Online {fmt(monthStats.online)}
          </p>

          <div className="seg slim">
            {[
              ['all', 'all'],
              ['paid', 'Paid'],
              ['unpaid', 'Unpaid'],
            ].map(([k, l]) => (
              <button key={k} className={filter === k ? 'seg-on' : ''} onClick={() => setFilter(k)}>
                {l}
              </button>
            ))}
          </div>

          {c.members.length === 0 && <div className="empty">Please Enter member first on member tab. 👥</div>}

          <div className="list">
            {rows.map((m) => {
              const r = c.payments[payKey(m.id, idx)]
              return (
                <button key={m.id} className="row tap" onClick={() => setPay({ memberId: m.id, idx })}>
                  <div className="row-main">
                    <b>
                      {m.name} {m.payoutMonth === idx && '🎁'}
                    </b>
                    {r?.paid ? (
                      <small>
                        {r.mode === 'online' ? '📲 Online' : '💵 Cash'} · {fmtDate(r.date)}
                      </small>
                    ) : (
                      <small>Not paid yet</small>
                    )}
                  </div>
                  <span className={'chip ' + (r?.paid ? 'ok' : 'bad')}>{r?.paid ? 'Paid' : 'Unpaid'}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* ---------------- MEMBERS ---------------- */}
      {tab === 'members' && (
        <>
          <section className="card">
            <h2>
              Add member <span className="muted">({c.members.length}/{c.totalMembers})</span>
            </h2>
            <Field label="Member name">
              <input placeholder="Name" value={mName} onChange={(e) => setMName(e.target.value)} />
            </Field>
            <Field label="On which month that person get his/her BC">
              <select value={mMonth} onChange={(e) => setMMonth(e.target.value)}>
                <option value="">— select month —</option>
                {Array.from({ length: total }, (_, i) => (
                  <option key={i} value={i} disabled={takenMonths.has(i)}>
                    {monthLabel(c.startMonth, i)}
                    {takenMonths.has(i) ? ' (taken)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            <button className="btn primary full" onClick={addMember} disabled={full}>
              {full ? 'Members completed' : '＋ add Member'}
            </button>
          </section>

          <div className="list">
            {[...c.members]
              .sort((a, b) => a.payoutMonth - b.payoutMonth)
              .map((m) => {
                let paidCount = 0
                for (let i = 0; i < total; i++) if (c.payments[payKey(m.id, i)]?.paid) paidCount++
                return (
                  <div key={m.id} className="card member">
                    <div className="row-main tap" onClick={() => setLedger(m.id)}>
                      <h2>{m.name}</h2>
                      <small>
                        🎁 {monthLabel(c.startMonth, m.payoutMonth)} · {paidCount}/{total} installment paid
                      </small>
                      <div className="bar-bg">
                        <div className="bar-fill" style={{ width: `${(paidCount / total) * 100}%` }} />
                      </div>
                    </div>
                    <div className="member-actions">
                      <button
                        className={'chip btnchip ' + (m.delivered ? 'ok' : 'warn')}
                        onClick={() => toggleDelivered(m)}
                      >
                        {m.delivered ? `✅ BC Delivered${m.deliveredDate ? ' · ' + fmtDate(m.deliveredDate) : ''}` : '⏳ BC Not Delivered yet'}
                      </button>
                      <select value={m.payoutMonth} onChange={(e) => changePayoutMonth(m, e.target.value)}>
                        {Array.from({ length: total }, (_, i) => (
                          <option key={i} value={i} disabled={i !== m.payoutMonth && takenMonths.has(i)}>
                            {monthLabel(c.startMonth, i)}
                          </option>
                        ))}
                      </select>
                      <button className="icon-btn danger" onClick={() => removeMember(m)} aria-label="Delete">
                        🗑
                      </button>
                    </div>
                  </div>
                )
              })}
          </div>
          {c.members.length === 0 && <div className="empty">No member added yet</div>}
        </>
      )}

      {/* ---------------- SETTINGS ---------------- */}
      {tab === 'settings' && (
        <>
          <section className="card">
            <h2>BC settings</h2>
            <Field label="BC name">
              <input value={sName} onChange={(e) => setSName(e.target.value)} />
            </Field>
            <div className="two">
              <Field label="Total members">
                <input type="number" inputMode="numeric" value={sMembers} onChange={(e) => setSMembers(e.target.value)} />
              </Field>
              <Field label="Per month amount">
                <input type="number" inputMode="numeric" value={sAmt} onChange={(e) => setSAmt(e.target.value)} />
              </Field>
            </div>
            <Field
              label="Total Month"
              hint={`Start: ${monthLabel(c.startMonth, 0)} · End: ${Number(sMonths) > 0 ? monthLabel(c.startMonth, Number(sMonths) - 1) : '—'}`}
            >
              <div className="stepper">
                <button className="btn" onClick={() => setSMonths(Math.max(1, Number(sMonths) - 1))}>
                  −
                </button>
                <input type="number" inputMode="numeric" value={sMonths} onChange={(e) => setSMonths(e.target.value)} />
                <button className="btn" onClick={() => setSMonths(Number(sMonths) + 1)}>
                  ＋
                </button>
              </div>
            </Field>
            <button className="btn primary full" onClick={saveSettings}>
              Save
            </button>
          </section>

          <section className="card">
            <h2>Backup</h2>
            <p className="muted small">
             Please take backup every month beacause data saved on browser local storage , if history/cache clear data may lost.
            </p>
            <button className="btn primary full" onClick={() => downloadPdf([c], c.name)}>
              ⬇ Download PDF report
            </button>
            <div className="two">
              <button className="btn" onClick={exportBackup}>
                ⬇ Backup
              </button>
              <label className="btn filebtn">
                ⬆ Restore
                <input type="file" accept="application/json,.json" hidden onChange={(e) => importBackup(e.target.files[0])} />
              </label>
            </div>
          </section>

          <button className="btn danger full" onClick={() => deleteC(c.id)}>
            🗑 Delete BC
          </button>
        </>
      )}

      {/* bottom tabs */}
      <nav className="tabs">
        {[
          ['month', '📅', 'month'],
          ['members', '👥', 'Members'],
          ['settings', '⚙️', 'Settings'],
        ].map(([k, ic, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            <span>{ic}</span>
            {l}
          </button>
        ))}
      </nav>

      {ledgerMember && (
        <Ledger
          committee={c}
          member={ledgerMember}
          onPick={(i) => setPay({ memberId: ledgerMember.id, idx: i })}
          onClose={() => setLedger(null)}
        />
      )}
      {payMember && (
        <PaySheet
          key={pay.memberId + pay.idx}
          committee={c}
          member={payMember}
          idx={pay.idx}
          onSave={(rec) => savePay(payMember.id, pay.idx, rec)}
          onClose={() => setPay(null)}
        />
      )}
    </div>
  )
}

/* ---------- App root ---------- */
export default function App() {
  const [data, setData] = useState(loadData)
  const [openId, setOpenId] = useState(() => {
    try {
      return localStorage.getItem(KEY + ':open') || null
    } catch {
      return null
    }
  })

  // har change local storage mein save
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch (e) {
      /* storage full / blocked */
    }
  }, [data])

  useEffect(() => {
    try {
      if (openId) localStorage.setItem(KEY + ':open', openId)
      else localStorage.removeItem(KEY + ':open')
    } catch (e) {
      /* ignore */
    }
  }, [openId])

  // browser ko kahein ke data na uraye
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  const updateC = (id, fn) =>
    setData((d) => ({ ...d, committees: d.committees.map((c) => (c.id === id ? fn(c) : c)) }))

  const deleteC = (id) => {
    if (!confirm('Are you sure to delete this BC completey data will be wipeout?')) return
    setData((d) => ({ ...d, committees: d.committees.filter((c) => c.id !== id) }))
    setOpenId(null)
  }

  const committee = data.committees.find((c) => c.id === openId)

  return committee ? (
    <CommitteeView
      key={committee.id}
      committee={committee}
      updateC={updateC}
      back={() => setOpenId(null)}
      deleteC={deleteC}
      data={data}
      setData={setData}
    />
  ) : (
    <Home data={data} setData={setData} open={setOpenId} />
  )
}
