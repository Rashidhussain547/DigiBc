export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
export const pad = (n) => String(n).padStart(2, '0')

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const nowMonthISO = () => todayISO().slice(0, 7)

// start = "YYYY-MM", i = month index (0 based)
export const monthLabel = (start, i) => {
  const [y, m] = start.split('-').map(Number)
  const t = m - 1 + i
  return `${MONTHS[t % 12]} ${y + Math.floor(t / 12)}`
}
export const currentIndex = (start) => {
  const [y, m] = start.split('-').map(Number)
  const [ty, tm] = nowMonthISO().split('-').map(Number)
  return (ty - y) * 12 + (tm - m)
}
export const fmt = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-US')
export const fmtDate = (iso) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
export const payKey = (memberId, idx) => `${memberId}:${idx}`
