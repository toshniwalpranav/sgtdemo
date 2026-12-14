// Reads a date typed as 2027-01-31, 2027-1-31, 31-01-2027 or 31/01/2027.
// Returns 'YYYY-MM-DD', or '' if it is empty or not a real date.
export function isoDate(v) {
  const s = String(v ?? '').trim()
  let y, m, d, x
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [, y, m, d] = x
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [, d, m, y] = x
  else return ''
  const t = new Date(Date.UTC(+y, m - 1, +d))
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== +d) return ''
  return t.toISOString().slice(0, 10)
}

// Why a job is not on the website ('' means it is shown)
export function hiddenReason(job) {
  if (job.open === false) return 'the job is closed'
  const closes = isoDate(job.closes)
  if (closes && new Date(`${closes}T23:59:59`) < new Date()) return 'the last date to apply has passed'
  return ''
}
