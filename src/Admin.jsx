import { useEffect, useRef, useState } from 'react'
import * as data from './data.js'
import './admin.css'
import { isoDate, hiddenReason } from './dates.js'
import { downloadPdf } from './pdf.js'

const api = async (url, method = 'GET', body) => {
  const r = await fetch('/api/' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Server is not running.')
  return j
}
const PAGES = {
  'Services': ['SERVICES'], 'FAQ': ['FAQS'], 'Home': ['INDUSTRIES', 'WHY', 'STEPS'], 'Gallery': ['SETTINGS', 'GALLERY'],
  'Contact': ['COMPANY'], 'Careers text': ['PERKS', 'HIRING_STEPS'],
}
const has = (item, q) => JSON.stringify(item).toLowerCase().includes(q.toLowerCase())
const load0 = id => (window.__content ||= {})[id] ?? data[id]
const isRecords = v => Array.isArray(v) && typeof v[0] === 'object'
const titleOf = (x, i) => x.title || x.q || x.name || `Block ${i + 1}`

const blank = v => Array.isArray(v) ? (v.every(x => typeof x === 'string') ? [] : v.map(blank))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, blank(x)]))
  : typeof v === 'boolean' ? true : typeof v === 'number' ? 0 : ''

const LABELS = { title: 'Title', dept: 'Department', type: 'Job type', mode: 'Work mode', location: 'Location', experience: 'Experience', posted: 'Posted', closes: 'Last date to apply', summary: 'Short summary', about: 'About the role', does: 'Work to do (one per line)', needs: 'Skills needed (one per line)', nice: 'Good to have (one per line)', open: 'Open for applications' }
function Field({ value, set }) {
  if (typeof value === 'boolean') return <input type="checkbox" checked={value} onChange={e => set(e.target.checked)} />
  if (typeof value !== 'object' || !value) return <textarea rows={String(value).length > 70 ? 3 : 1} value={value ?? ''} onChange={e => set(typeof value === 'number' ? Number(e.target.value) || 0 : e.target.value)} />
  if (Array.isArray(value) && value.every(x => typeof x === 'string'))
    return <textarea rows={value.length + 1} value={value.join('\n')} onChange={e => set(e.target.value.split('\n'))} />
  const list = Array.isArray(value)
  return Object.entries(value).filter(([k]) => k !== 'id' && k !== 'hidden').map(([k, v]) => (
    <label key={k} className={typeof v === 'object' ? 'card' : ''}>
      <b>{list ? `#${+k + 1}` : LABELS[k] || k}</b>
      {k === 'posted' || k === 'closes'
        ? <input type="date" value={isoDate(v)} onChange={e => set({ ...value, [k]: e.target.value })} />
        : <Field value={v} set={n => set(list ? value.map((x, i) => i === +k ? n : x) : { ...value, [k]: n })} />}
    </label>
  ))
}

// Job form with a fixed field order (the database does not keep the order of fields)
function JobForm({ job, set }) {
  const up = k => e => set({ ...job, [k]: e.target.value })
  const input = (k, label, hint) => <label>{label}<input value={job[k] ?? ''} placeholder={hint} onChange={up(k)} /></label>
  const pick = (k, label, options) => <label>{label}
    <select value={job[k] ?? ''} onChange={up(k)}>
      {!options.includes(job[k]) && <option value={job[k] ?? ''}>{job[k] || 'Select'}</option>}
      {options.map(o => <option key={o}>{o}</option>)}
    </select></label>
  const date = (k, label) => <label>{label}<input type="date" value={isoDate(job[k])} onChange={up(k)} /></label>
  const lines = (k, label) => <label>{label}<textarea rows="5" value={(job[k] || []).join('\n')} onChange={e => set({ ...job, [k]: e.target.value.split('\n') })} /></label>
  const group = (title, children, wide) => <fieldset><legend>{title}</legend><div className={wide ? 'one' : 'three'}>{children}</div></fieldset>
  return <div className="jobform">
    {group('Job basics', <>
      {input('title', 'Job title', 'For example React Developer')}
      {pick('dept', 'Department', data.JOB_DEPARTMENTS.slice(1))}
      {pick('type', 'Job type', data.JOB_TYPES.slice(1))}
      {pick('mode', 'Work mode', data.JOB_MODES.slice(1))}
      {input('location', 'Location', 'For example Pune')}
      {input('experience', 'Experience', 'For example 2 to 4 years')}
    </>)}
    {group('Dates and status', <>
      {date('posted', 'Posted on')}
      {date('closes', 'Last date to apply (optional)')}
      <label className="openbox"><input type="checkbox" checked={job.open !== false} onChange={e => set({ ...job, open: e.target.checked })} /> Open for applications</label>
    </>)}
    {group('Description', <>
      <label>Short summary (shown on the job card)<textarea rows="2" value={job.summary ?? ''} onChange={up('summary')} /></label>
      <label>About the role<textarea rows="4" value={job.about ?? ''} onChange={up('about')} /></label>
    </>, true)}
    {group('Requirements (one point per line)', <>
      {lines('does', 'Work to do')}
      {lines('needs', 'Skills needed')}
      {lines('nice', 'Good to have')}
    </>, true)}
  </div>
}

function Editor({ id }) {
  const [value, setValue] = useState(() => load0(id))
  const [history, setHistory] = useState([])
  const [open, setOpen] = useState(0)
  const [msg, setMsg] = useState('All saved')
  const [phone, setPhone] = useState(false)
  const jobs = id === 'JOBS'
  const records = isRecords(value)
  const change = next => { setHistory([...history, value]); setValue(next); setMsg('Unsaved changes') }
  const undo = () => { setValue(history.at(-1)); setHistory(history.slice(0, -1)); setMsg('Unsaved changes') }
  const fresh = item => ({ ...item, ...('id' in item && { id: `${id.toLowerCase()}-${Date.now()}` }) })
  const insert = (at, item) => { change([...value.slice(0, at), item, ...value.slice(at)]); setOpen(at) }
  const add = () => {
    const item = fresh(blank(value[0]))
    if ('title' in item) item.title = jobs ? 'New job' : 'New block'
    if ('cat' in item) item.cat = value[0].cat
    if (jobs) item.posted = new Date().toISOString().slice(0, 10)
    insert(value.length, item)
  }
  // writes to the database; the website reads it on its next load
  const publish = async (next, done = 'Saved and published') => {
    try {
      await api('admin/content/' + id, 'PUT', { value: next })
      window.__content[id] = next; setMsg(done); return true
    } catch (e) { setMsg(e.message); return false }
  }
  // remove / hide / show / move / close job: change the list AND publish straight away
  const apply = async (next, done) => {
    if (records && !next.some(x => !x.hidden)) return setMsg('Keep at least one block visible.')
    change(next); await publish(next, done)
  }
  const move = (i, d) => {
    const n = [...value]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    apply(n, 'Moved and published'); setOpen(i + d)
  }
  const patch = (i, item) => change(value.map((x, j) => j === i ? item : x))
  const patchNow = (i, item, done) => apply(value.map((x, j) => j === i ? item : x), done)
  const save = async () => {
    if (records && !value.some(x => !x.hidden)) return setMsg('Keep at least one block visible.')
    if (await publish(value)) setHistory([])
  }
  const current = records ? value[open] : null
  return (
    <section>
      <div className="bar">
        <h3>{id.replace('_', ' ')}</h3><span>{msg}</span>
        <button disabled={!history.length} onClick={undo}>Undo</button>
        <button className="orange" onClick={save}>Save and publish</button>
      </div>
      <div className="cols">
        {records && <div className="list">
          {value.map((item, i) => (
            <div key={i} className={i === open ? 'block on' : 'block'}>
              <button className="title" onClick={() => setOpen(i)}>{titleOf(item, i)}
                <small className={(jobs ? hiddenReason(item) : item.hidden) ? 'off' : 'live'}>{jobs ? (hiddenReason(item) ? `Not on website: ${hiddenReason(item)}` : 'Live') : item.hidden ? 'Hidden' : 'Shown on website'}</small>
              </button>
              {!jobs && <div>
                <button aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}>↑</button>
                <button aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button onClick={() => patchNow(i, { ...item, hidden: !item.hidden }, item.hidden ? 'Shown on website' : 'Hidden from website')}>{item.hidden ? 'Show' : 'Hide'}</button>
              </div>}
            </div>
          ))}
          <button className="add" onClick={add}>{jobs ? '+ Add job post' : '+ Add new block'}</button>
        </div>}
        <section className="grow">
          {!records && <Field value={value} set={change} />}
          {records && !current && <p>Choose an item from the list.</p>}
          {current && <div key={open}>
            {jobs ? <JobForm job={current} set={n => patch(open, n)} /> : <Field value={current} set={n => patch(open, n)} />}
            <div className="actions">
              <button className="orange" onClick={save}>Save and publish</button>
              {jobs && <button onClick={() => patchNow(open, { ...current, open: current.open === false }, current.open === false ? 'Job reopened and published' : 'Job closed and published')}>{current.open === false ? 'Reopen' : 'Close job'}</button>}
              <button onClick={() => insert(open + 1, fresh(current))}>Duplicate</button>
              <button className="danger" disabled={value.length < 2} onClick={() => { apply(value.filter((_, j) => j !== open), 'Removed from website'); setOpen(-1) }}>Delete</button>
            </div>
          </div>}
        </section>
        {!jobs && <aside className="preview">
          <button onClick={() => setPhone(!phone)}>{phone ? 'Desktop view' : 'Phone view'}</button>
          <div style={{ maxWidth: phone ? 260 : '100%' }}>
            <small>Simple preview{current?.hidden ? ' (this block is hidden)' : ''}</small>
            {(records ? (current ? [current] : []) : [value]).map((item, i) => (
              <article key={i}>{Object.entries(item).filter(([k, v]) => k !== 'id' && typeof v === 'string' && v).slice(0, 3).map(([k, v]) => <p key={k}>{v}</p>)}</article>
            ))}
          </div>
        </aside>}
      </div>
    </section>
  )
}

/* ---------- date filter and PDF, shared by enquiries, applications and website requests ---------- */
const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const dayText = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const timeText = d => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
const inRange = (item, r) => (!r.from || dayKey(item.date) >= r.from) && (!r.to || dayKey(item.date) <= r.to)
const rangeText = r => !r.from && !r.to ? 'All dates' : `${r.from ? dayText(r.from + 'T00:00') : 'Start'} to ${r.to ? dayText(r.to + 'T00:00') : 'today'}`
function preset(name) {
  const now = new Date(), to = dayKey(now)
  if (name === 'Today') return { from: to, to }
  if (name === 'Last 7 days') return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), to }
  if (name === 'This month') return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to }
  return { from: '', to: '' }
}

const contact = f => [f.email, f.phone].filter(Boolean).join('\n')
const extra = (fields, skip) => Object.entries(fields).filter(([k, v]) => v && !skip.includes(k)).map(([k, v]) => `${SITE_LABELS[k] || k.replaceAll('_', ' ')}: ${v}`)
// job applications keep Done / New; everything else uses the four stages
const stageLabel = l => l.type === 'Job application' ? (l.done ? 'Done' : 'New') : stageOf(l)
// all records in one table
function reportPdf(name, title, list, range, typeOf) {
  const rows = list.map(l => [`${dayText(l.date)}\n${timeText(l.date)}`, l.fields.name, contact(l.fields), typeOf(l),
    [...extra(l.fields, ['name', 'email', 'phone', 'role']), l.resume && `Resume: ${l.resume.name}`, l.note && `Note: ${l.note}`].filter(Boolean).join('\n'), [stageLabel(l), l.followUp && `Follow up:\n${dayText(l.followUp + 'T00:00')}`].filter(Boolean).join('\n')])
  const file = `${name}-${!range.from && !range.to ? 'all-dates' : `${range.from || 'start'}_to_${range.to || dayKey(new Date())}`}.pdf`
  return downloadPdf(file, title, `${rangeText(range)}. ${list.length} record${list.length === 1 ? '' : 's'}.`, ['Date', 'Name', 'Contact', 'Type', 'Details', 'Status'], [140, 155, 215, 125, 340, 125], rows)
}
// one person, one field per row
function onePdf(title, l, typeOf) {
  const rows = [['Received', `${dayText(l.date)}, ${timeText(l.date)}`], ['Type', typeOf(l)],
    ...Object.entries(l.fields).filter(([, v]) => v).map(([k, v]) => [SITE_LABELS[k] || k.replaceAll('_', ' '), v]),
    ...(l.resume ? [['Resume file', l.resume.name]] : []), ['Status', stageLabel(l)], ...(l.followUp ? [['Follow-up date', dayText(l.followUp + 'T00:00')]] : []), ...(l.note ? [['Private note', l.note]] : [])]
  const who = (l.fields.name || 'record').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
  return downloadPdf(`${who}-${dayKey(l.date)}.pdf`, title, l.fields.name || '', ['Field', 'Details'], [260, 840], rows)
}

const DATES = ['All dates', 'Today', 'Last 7 days', 'This month']

// a small drop-down menu: closes after a choice or a click elsewhere
function Menu({ label, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const away = e => { if (ref.current && !ref.current.contains(e.target)) ref.current.open = false }
    const esc = e => { if (e.key === 'Escape' && ref.current) ref.current.open = false }
    document.addEventListener('click', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', esc) }
  }, [])
  return (
    <details className="dd" ref={ref} onToggle={e => {
      // open to the left by default; if that would run off the screen, open to the right instead
      const m = e.currentTarget.querySelector('.menu')
      m.style.left = m.style.right = ''
      if (e.currentTarget.open && m.getBoundingClientRect().left < 8) { m.style.left = '0'; m.style.right = 'auto' }
    }}>
      <summary>{label} ▾</summary>
      <div className="menu" onClick={() => { if (ref.current) ref.current.open = false }}>{children}</div>
    </details>
  )
}

// search, filters, date and downloads in one tidy row
function Toolbar({ q, setQ, filters, range, setRange, count, onPdf, onCsv, extra }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [custom, setCustom] = useState(false)
  const make = async () => {
    setBusy(true); setFailed(false)
    try { await onPdf() } catch (e) { console.error(e); setFailed(true) }
    setBusy(false)
  }
  const preName = DATES.find(n => { const p = preset(n); return p.from === range.from && p.to === range.to })
  const dateValue = custom || !preName ? 'Custom dates' : preName
  return (
    <div className="toolbar">
      <input type="search" aria-label="Search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
      {filters}
      <select aria-label="Date" value={dateValue} onChange={e => { if (e.target.value === 'Custom dates') setCustom(true); else { setCustom(false); setRange(preset(e.target.value)) } }}>
        {[...DATES, 'Custom dates'].map(n => <option key={n}>{n}</option>)}
      </select>
      {dateValue === 'Custom dates' && <>
        <label>From <input type="date" value={range.from} max={range.to || undefined} onChange={e => setRange({ ...range, from: e.target.value })} /></label>
        <label>To <input type="date" value={range.to} min={range.from || undefined} onChange={e => setRange({ ...range, to: e.target.value })} /></label>
      </>}
      <Menu label="Download">
        <button disabled={!count || busy} onClick={make}>PDF (shown records, {count})</button>
        {onCsv && <button onClick={onCsv}>CSV (all requests)</button>}
      </Menu>
      {extra}
      {failed && <p className="danger" role="alert">The PDF could not be made. Please try again.</p>}
    </div>
  )
}

// records grouped under the day they arrived, newest first
function DayList({ items, cur, setPick, line }) {
  let last = ''
  return [...items].sort((a, b) => b.date.localeCompare(a.date)).map(l => {
    const day = dayText(l.date), head = day !== last
    last = day
    return <div key={l.id}>
      {head && <h3 className="day">{day}</h3>}
      <button className={l.id === cur?.id ? 'block on' : 'block'} onClick={() => setPick(l.id)}><b>{l.fields.name || 'No name'}</b><br />{line(l)} · {timeText(l.date)}</button>
    </div>
  })
}

/* ---------- progress and follow-up (enquiries and website requests) ---------- */
const STAGES = ['New', 'Contacted', 'In progress', 'Completed']
const FILTERS = ['All', ...STAGES, 'Follow-up due']
const stageOf = r => r.status || (r.done ? 'Completed' : 'New') // older records only have "done"
const isDue = r => stageOf(r) !== 'Completed' && !!r.followUp && r.followUp <= dayKey(Date.now())
const inStage = (r, f) => f === 'All' || (f === 'Follow-up due' ? isDue(r) : stageOf(r) === f)
const followText = r => {
  if (!r.followUp || stageOf(r) === 'Completed') return ''
  const today = dayKey(Date.now())
  return r.followUp < today ? `Overdue: ${dayText(r.followUp + 'T00:00')}` : r.followUp === today ? 'Follow up today' : `Follow up: ${dayText(r.followUp + 'T00:00')}`
}
const stageLine = (r, first) => <>{first} · <span className={`stage s${STAGES.indexOf(stageOf(r))}`}>{stageOf(r)}</span>{followText(r) && <span className={isDue(r) ? 'due' : ''}> · {followText(r)}</span>}</>

// status drop-down with the number of records in each status; job applications only have New / Done
function StageFilter({ items, value, onChange, jobs }) {
  const options = jobs ? ['All', 'New', 'Done'] : FILTERS
  const match = (r, f) => jobs ? f === 'All' || (f === 'Done') === !!r.done : inStage(r, f)
  return <select aria-label="Status" value={value} onChange={e => onChange(e.target.value)}>
    {options.map(f => <option key={f} value={f}>{f === 'All' ? 'All status' : f} ({items.filter(r => match(r, f)).length})</option>)}
  </select>
}

const drafts = new Map() // changes not yet applied, kept while you look at other records or tabs

function Progress({ item, save, onApplied }) {
  const saved = { status: stageOf(item), followUp: item.followUp || '', note: item.note || '' }
  const [, redraw] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const v = { ...saved, ...drafts.get(item.id) }
  const dirty = Object.keys(saved).some(k => v[k] !== saved[k])
  const change = patch => {
    const next = { ...drafts.get(item.id), ...patch }
    Object.keys(next).forEach(k => next[k] === saved[k] && delete next[k])
    Object.keys(next).length ? drafts.set(item.id, next) : drafts.delete(item.id)
    setMessage(''); redraw(n => n + 1)
  }
  const apply = async () => {
    setBusy(true); setMessage('')
    try {
      await save(drafts.get(item.id))
      drafts.delete(item.id); setMessage('Changes saved.'); onApplied()
    } catch (e) { setMessage(`Not saved: ${e.message} Your changes are still here.`) }
    setBusy(false)
  }
  return (
    <fieldset className="followbox" disabled={busy}>
      <label>Progress
        <select value={v.status} onChange={e => change({ status: e.target.value })}>{STAGES.map(st => <option key={st}>{st}</option>)}</select>
      </label>
      <label>Follow-up date <input type="date" value={v.followUp} onChange={e => change({ followUp: e.target.value })} /></label>
      <label>Private note<textarea rows="3" maxLength="3000" value={v.note} onChange={e => change({ note: e.target.value })} /></label>
      <button className="orange" disabled={!dirty} onClick={apply}>{busy ? 'Saving...' : 'Apply changes'}</button>
      <button disabled={!dirty} onClick={() => { drafts.delete(item.id); setMessage(''); redraw(n => n + 1) }}>Cancel</button>
      <span role="status">{dirty && !message ? 'Not saved yet' : message}</span>
    </fieldset>
  )
}

const newest = list => [...list].sort((a, b) => b.date.localeCompare(a.date))

function Leads({ jobs, openings }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [type, setType] = useState('All')
  const [range, setRange] = useState({ from: '', to: '' })
  const [q, setQ] = useState('')
  const [pick, setPick] = useState('')
  const [stage, setStage] = useState('All')
  const load = () => api('admin/leads').then(l => { setList(l); setError(''); window.dispatchEvent(new Event('sgt-counts')) }).catch(e => setError(e.message))
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t) }, [])
  const act = (id, method, body) => api('admin/leads/' + id, method, body).then(load).catch(e => setError(e.message))
  if (!list) return <p role="status">{error || 'Loading...'}</p>
  const mine = list.filter(l => (l.type === 'Job application') === !!jobs)
  const shown = newest(mine.filter(l => (type === 'All' || l.type === type) && (jobs ? stage === 'All' || (stage === 'Done') === !!l.done : inStage(l, stage)) && inRange(l, range) && has(l, q)))
  const cur = shown.find(l => l.id === pick) || shown[0]
  const typeOf = l => jobs ? l.fields.role || l.type : l.type
  const what = jobs ? 'application' : 'enquiry'
  return (
    <>
      {error && <p className="danger" role="alert">{error}</p>}
      <Toolbar q={q} setQ={setQ} range={range} setRange={setRange} count={shown.length}
        filters={<>
          <StageFilter items={mine} value={stage} onChange={setStage} jobs={jobs} />
          {!jobs && <select aria-label="Type" value={type} onChange={e => setType(e.target.value)}>{['All', 'Book a call', 'Get in touch'].map(t => <option key={t} value={t}>{t === 'All' ? 'All types' : t}</option>)}</select>}
        </>}
        onPdf={() => reportPdf(jobs ? 'job-applications' : 'enquiries', jobs ? 'Job applications report' : 'Enquiries report', shown, range, typeOf)}
        extra={jobs && <button onClick={openings}>Job openings</button>} />
      <div className="cols">
        <div className="list">
          <DayList items={shown} cur={cur} setPick={setPick} line={l => jobs ? `${typeOf(l)} · ${l.done ? 'Done' : 'New'}` : stageLine(l, l.type)} />
        </div>
        <section className="grow">
          {!cur ? <p>{mine.length ? 'Nothing matches these filters or this search.' : `No ${what} yet.`}</p> : <div key={cur.id}>
            <div className="head">
              <div><h2>{cur.fields.name}</h2><small>{typeOf(cur)} · received {dayText(cur.date)}, {timeText(cur.date)}</small></div>
              <Menu label="Actions">
                <button onClick={() => onePdf(jobs ? 'Job application' : 'Enquiry', cur, typeOf).catch(() => setError('The PDF could not be made.'))}>Download this as PDF</button>
                {cur.resume && <a href={`/api/admin/leads/${cur.id}/resume`} download>Download resume</a>}
                {cur.fields.email && <a href={'mailto:' + encodeURI(cur.fields.email)}>Reply by email</a>}
                {jobs && <button onClick={() => act(cur.id, 'PATCH', { done: !cur.done })}>{cur.done ? 'Reopen' : 'Mark done'}</button>}
                <button className="danger" onClick={() => confirm(`Delete this ${what}?`) && act(cur.id, 'DELETE')}>Delete</button>
              </Menu>
            </div>
            {Object.entries(cur.fields).map(([k, v]) => v && <p key={k} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>{k.replaceAll('_', ' ')}:</b> {v}</p>)}
            {cur.resume && <div className="resume">
              <span><b>{cur.resume.name}</b><br />{Math.ceil(cur.resume.size / 1024)} KB · uploaded by applicant</span>
            </div>}
            {jobs ? <label>Private note (saves when you click outside)<textarea rows="3" defaultValue={cur.note} onBlur={e => e.target.value !== (cur.note || '') && act(cur.id, 'PATCH', { note: e.target.value })} /></label>
              : <Progress key={cur.id} item={cur} save={c => api('admin/leads/' + cur.id, 'PATCH', c).then(load)} onApplied={() => setStage('All')} />}
          </div>}
        </section>
      </div>
    </>
  )
}

function Careers() {
  const [view, setView] = useState('Candidate applications')
  return view === 'Job openings'
    ? <><button onClick={() => setView('Candidate applications')}>← Back to applications</button><Editor id="JOBS" /></>
    : <Leads jobs openings={() => setView('Job openings')} />
}

// Columns in the CSV download and rows in the detail view
const SITE_LABELS = { name: 'Full name', email: 'Email', phone: 'Contact number', address: 'Address', business_name: 'Business name', business_details: 'Business details', website_details: 'Website details' }
function downloadCsv(list) {
  // a leading = + - @ would run as a formula in Excel, so such text is prefixed (phone numbers are left alone)
  const cell = v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) && !/^\+?[\d\s()-]+$/.test(s) ? "'" + s : s).replaceAll('"', '""')}"` }
  const rows = [['Date', ...Object.values(SITE_LABELS), 'Status', 'Follow-up date', 'Note'], ...list.map(r => [new Date(r.date).toLocaleString(), ...Object.keys(SITE_LABELS).map(k => r.fields[k]), stageOf(r), r.followUp, r.note])]
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: 'free-website-requests.csv' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function WebsiteRequests() {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [pick, setPick] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [stage, setStage] = useState('All')
  const load = () => api('admin/website-requests').then(l => { setList(l); setError(''); window.dispatchEvent(new Event('sgt-counts')) }).catch(e => setError(e.message))
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t) }, [])
  const act = (id, method, body) => api('admin/website-requests/' + id, method, body).then(load).catch(e => setError(e.message))
  if (!list) return <p role="status">{error || 'Loading requests...'}</p>
  const shown = newest(list.filter(r => inStage(r, stage) && inRange(r, range) && has(r.fields, q)))
  const cur = shown.find(r => r.id === pick) || shown[0]
  return (
    <>
      {error && <p className="danger" role="alert">{error}</p>}
      <Toolbar q={q} setQ={setQ} range={range} setRange={setRange} count={shown.length}
        filters={<StageFilter items={list} value={stage} onChange={setStage} />}
        onPdf={() => reportPdf('free-website-requests', 'Free website requests report', shown, range, () => 'Free website')}
        onCsv={list.length ? () => downloadCsv(list) : null} />
      <div className="cols">
        <div className="list">
          <DayList items={shown} cur={cur} setPick={setPick} line={r => stageLine(r, r.fields.business_name)} />
        </div>
        <section className="grow">
          {!cur ? <p>{list.length ? 'Nothing matches these filters or this search.' : 'No free website requests yet.'}</p> : <div key={cur.id}>
            <div className="head">
              <div><h2>{cur.fields.name}</h2><small>received {dayText(cur.date)}, {timeText(cur.date)}</small></div>
              <Menu label="Actions">
                <button onClick={() => onePdf('Free website request', cur, () => 'Free website').catch(() => setError('The PDF could not be made.'))}>Download this as PDF</button>
                <a href={'mailto:' + encodeURI(cur.fields.email)}>Reply by email</a>
                <button className="danger" onClick={() => confirm('Delete this request for good?') && act(cur.id, 'DELETE')}>Delete</button>
              </Menu>
            </div>
            {Object.entries(SITE_LABELS).map(([k, label]) => <p key={k} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>{label}:</b> {cur.fields[k]}</p>)}
            <Progress key={cur.id} item={cur} save={c => api('admin/website-requests/' + cur.id, 'PATCH', c).then(load)} onApplied={() => setStage('All')} />
          </div>}
        </section>
      </div>
    </>
  )
}

function Form({ fields, button, onSubmit, labels }) {
  const [msg, setMsg] = useState('')
  const [show, setShow] = useState(false)
  const submit = async e => {
    e.preventDefault()
    const form = e.target
    try { await onSubmit(Object.fromEntries(new FormData(form))); form.reset(); setMsg('Done.') } catch (x) { setMsg(x.message) }
  }
  return (
    <form onSubmit={submit}>
      {fields.map(f => <label key={f}>{labels && f[0].toUpperCase() + f.slice(1)}<input name={f} placeholder={f} aria-label={f} type={f.includes('password') && !show ? 'password' : 'text'} required /></label>)}
      {fields.some(f => f.includes('password')) && <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>}
      <button className="primary">{button}</button> {msg}
    </form>
  )
}

const EMPTY_ADMIN = { name: '', login: '', password: '', photo: '' }

function Admins({ me }) {
  const [list, setList] = useState([])
  const [f, setF] = useState(EMPTY_ADMIN)
  const [panel, setPanel] = useState(true)
  const [show, setShow] = useState(false)
  const [q, setQ] = useState('')
  const [confirmId, setConfirmId] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const load = () => api('admin/admins').then(setList).catch(e => setNotice(e.message))
  useEffect(() => { load() }, [])
  const input = key => ({ value: f[key], onChange: e => setF({ ...f, [key]: e.target.value }) })
  const n = f.password.length
  const create = async e => {
    e.preventDefault()
    try {
      const login = f.login.trim()
      await api('admin/admins', 'POST', { ...f, login })
      setCreated({ name: f.name, login, password: f.password }); setCopied(false)
      setNotice(''); setF(EMPTY_ADMIN); setError(''); setPanel(false); load()
    } catch (x) { setError(x.message) }
  }
  const signInUrl = location.origin + '/#/admin'
  const copy = async () => {
    const text = `Admin sign in\nAddress: ${signInUrl}\nLogin: ${created.login}\nPassword: ${created.password}`
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setCopied(false) }
  }
  const remove = async a => {
    if (confirmId !== a.login) return setConfirmId(a.login)
    try {
      await api('admin/admins/' + encodeURIComponent(a.login), 'DELETE')
      setNotice(`${a.name} was removed.`); load()
    } catch (x) { setNotice(x.message) }
    setConfirmId('')
  }
  return (
    <div className="cols">
      <div className="grow">
        <div className="bar">
          <h3>{list.length} with access</h3>
          <button className="navy" onClick={() => { setPanel(true); setNotice('') }}>+ Add admin</button>
        </div>
        <input aria-label="Search admins" placeholder="Search by name or login" value={q} onChange={e => setQ(e.target.value)} />
        {notice && <p className="ad-notice" role="status">{notice}</p>}
        {created && <section className="ad-cred" role="status">
          <h3>{created.name} can now sign in</h3>
          <p>Saved in the database. This admin has the same full access and the same dashboard as you. Share these details now: the password is stored scrambled and cannot be shown again.</p>
          <p><b>Address:</b> {signInUrl}<br /><b>Login:</b> {created.login}<br /><b>Password:</b> {created.password}</p>
          <button className="navy" onClick={copy}>{copied ? 'Copied' : 'Copy details'}</button>
          <button onClick={() => setCreated(null)}>Done</button>
        </section>}
        <section>
          {list.filter(a => `${a.name} ${a.login}`.toLowerCase().includes(q.toLowerCase())).map(a => (
            <div className="ad-row" key={a.login}>
              <Avatar me={a} />
              <div><b>{a.name}</b><br /><small>{a.login}</small></div>
              {a.login === me.login ? <span className="chip">You</span>
                : <button className="danger" onClick={() => remove(a)}>{confirmId === a.login ? 'Click again to remove' : 'Remove'}</button>}
            </div>
          ))}
        </section>
      </div>
      {panel && <section className="ad-panel">
        <div className="bar"><h3>New admin</h3><button onClick={() => setPanel(false)}>Close</button></div>
        <form onSubmit={create}>
          <div className="ad-row">
            <Avatar me={{ photo: f.photo, name: f.name || '?' }} />
            <label>Add photo<input type="file" accept="image/*" onChange={async e => e.target.files[0] && setF({ ...f, photo: await shrink(e.target.files[0]) })} /></label>
          </div>
          <label>Full name<input required {...input('name')} /></label>
          <label>Login<input required {...input('login')} /></label>
          <label>Password<input required minLength="8" type={show ? 'text' : 'password'} {...input('password')} /></label>
          <meter min="0" max="12" low="8" high="11" optimum="12" value={Math.min(n, 12)} />
          <small>{n < 8 ? 'Use 8 or more characters' : n < 12 ? 'Good length' : 'Strong length'}</small><br />
          <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>
          <button className="navy">Create admin</button>
          <p className="danger" role="alert">{error}</p>
        </form>
      </section>}
    </div>
  )
}

const shrink = async file => {
  const img = await createImageBitmap(file)
  const c = Object.assign(document.createElement('canvas'), { width: 160, height: 160 })
  const s = Math.min(img.width, img.height)
  c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160)
  return c.toDataURL('image/jpeg', 0.85)
}
// side menu: groups, icons (outline paths) and which tabs show a "new" count
const MENU = [
  ['Requests', [['Enquiries', 'M3 5h18v14H3zM3 7l9 6 9-6'], ['Free Website Requests', 'M3 4h18v16H3zM3 9h18M7 14h6'], ['Careers', 'M3 7h18v13H3zM9 7V4h6v3M3 12h18']]],
  ['Website', [['Pages', 'M6 3h9l4 4v14H6zM9 12h7M9 16h7'], ['View website', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18']]],
  ['Team', [['Admins', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-8 14-8 14 0M17 4a4 4 0 0 1 0 7M18 15c3 0 4 3 4 6']]]
]
// company card at the top of the side menu: greeting, date and a short "waiting for you" summary
const GLANCE = [['Enquiries', 'new enquiries'], ['Free Website Requests', 'free website requests'], ['Careers', 'new applications']]
const greeting = d => { const h = d.getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : h >= 17 && h < 21 ? 'Good evening' : 'Good night' }
const nowText = d => d.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const PROFILE_ICON = 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10M4 22c0-9 16-9 16 0'
const LOGOUT_ICON = 'M10 4H4v16h6M16 8l4 4-4 4M20 12H9'
const Icon = ({ d }) => <span className="tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></span>
const Avatar = ({ me }) => me.photo ? <img className="avatar" src={me.photo} alt={me.name} /> : <span className="avatar">{me.name[0]}</span>

export default function Admin() {
  const [me, setMe] = useState(null)
  const [tab, setTab] = useState('Enquiries')
  const [menu, setMenu] = useState(false)
  const [page, setPage] = useState('Services')
  useEffect(() => { api('admin/me').then(setMe).catch(() => {}) }, [])
  const [small, setSmall] = useState(() => innerWidth < 700)
  const [counts, setCounts] = useState({})
  const [glance, setGlance] = useState(false)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t) }, [])
  // number of new items shown beside Enquiries, Free Website Requests and Careers
  useEffect(() => {
    if (!me) return
    const load = () => Promise.all([api('admin/leads'), api('admin/website-requests')]).then(([leads, sites]) => setCounts({
      Enquiries: leads.filter(l => l.type !== 'Job application' && stageOf(l) === 'New').length,
      Careers: leads.filter(l => l.type === 'Job application' && !l.done).length,
      'Free Website Requests': sites.filter(r => stageOf(r) === 'New').length
    })).catch(() => {})
    load()
    const t = setInterval(load, 15000)
    window.addEventListener('sgt-counts', load) // refresh right after a record changes
    return () => { clearInterval(t); window.removeEventListener('sgt-counts', load) }
  }, [me, tab])
  const website = () => { location.hash = ''; location.reload() }
  if (!me) return (
    <div className="adm login">
      <aside>
        <span className="portal-tag">ADMIN PORTAL</span>
        <div><span className="line" /><p>Welcome to</p><h1><span style={{ color: '#ff3b47' }}>Shree Gajanan</span> Technologies Pvt Ltd</h1></div>
        <div className="foot"><span>Enquiries</span><span>Careers</span><span>Website pages</span><span>Admins</span></div>
      </aside>
      <div className="side">
        <div className="box">
          <header><h2>Sign in</h2><p>Enter your admin details to continue.</p></header>
          <Form labels fields={['login', 'password']} button="Sign in" onSubmit={v => api('login', 'POST', v).then(setMe)} />
          <p className="note">Authorised administrators only.</p>
          <button className="back" onClick={website}>Back to website</button>
        </div>
      </div>
    </div>
  )
  const open = t => { setTab(t); setMenu(false) }
  const item = (t, d, onClick) => <button key={t} title={t} aria-label={counts[t] ? `${t}, ${counts[t]} new` : t} aria-current={t === tab ? 'page' : undefined} className={t === tab ? 'active' : ''} onClick={onClick}>
    <Icon d={d} /><span className="label">{t}</span>{counts[t] > 0 && <span className="count">{counts[t]}</span>}
  </button>
  return (
    <div className={small ? 'adm shell small' : 'adm shell'}>
      <nav aria-label="Admin menu">
        <button className={glance && !small ? 'bc open' : 'bc'} title="Shree Gajanan Technologies Pvt Ltd" aria-expanded={glance && !small}
          aria-label={`Shree Gajanan Technologies Pvt Ltd, ${glance && !small ? 'close' : 'open'} summary`}
          onClick={() => { if (small) { setSmall(false); setGlance(true) } else setGlance(!glance) }}>
          <span className="bc-top">
            <span className="bc-logo">SG</span>
            <span className="bc-name">Shree Gajanan<small>Technologies Pvt Ltd</small></span>
            <svg className="bc-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </span>
          <span className="bc-hello"><b><i className="bc-live" />{greeting(now)}, {me.name}</b><span>{nowText(now)}</span></span>
        </button>
        {!small && <div className={glance ? 'bc-glance open' : 'bc-glance'} aria-hidden={!glance}><div><div className="bc-panel">
          <h3>Waiting for you</h3>
          {GLANCE.map(([t, label]) => <button key={t} tabIndex={glance ? 0 : -1} onClick={() => open(t)}><span className={counts[t] > 0 ? 'bc-n' : 'bc-n z'}>{counts[t] || 0}</span><span>{label}</span><span className="bc-go">›</span></button>)}
        </div></div></div>}
        {MENU.map(([group, list]) => <div key={group} role="group" aria-label={group}>
          <h2>{group}</h2>
          {list.map(([t, d]) => item(t, d, t === 'View website' ? website : () => open(t)))}
        </div>)}
        <div className="foot">
          <div className="me"><Avatar me={me} /><span className="label"><b>{me.name}</b><small>Administrator</small></span></div>
          {item('My profile', PROFILE_ICON, () => open('My profile'))}
          {item('Log out', LOGOUT_ICON, () => api('logout', 'POST').then(() => { drafts.clear(); setMe(null) }))}
          <button title={small ? 'Open menu' : 'Shrink menu'} aria-label={small ? 'Open menu' : 'Shrink menu'} onClick={() => setSmall(!small)}><Icon d={small ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} /><span className="label">{small ? 'Open menu' : 'Shrink menu'}</span></button>
        </div>
      </nav>
      <main>
        <header>
          <h1>{tab}</h1>
          <span>{me.name}</span>
          <button className="profile" aria-label="Open profile menu" onClick={() => setMenu(!menu)}><Avatar me={me} /></button>
        </header>
        {menu && <div className="menu">
          <button onClick={() => open('My profile')}>Photo and password</button>
          <button onClick={() => api('logout', 'POST').then(() => { drafts.clear(); setMe(null) })}>Log out</button>
        </div>}
        {tab === 'Enquiries' && <Leads />}
        {tab === 'Free Website Requests' && <WebsiteRequests />}
        {tab === 'Careers' && <Careers />}
        {tab === 'Pages' && <>
          <div>{Object.keys(PAGES).map(p => <button key={p} className={p === page ? 'chip on' : 'chip'} onClick={() => setPage(p)}>{p}</button>)}</div>
          {PAGES[page].map(id => <Editor key={id} id={id} />)}
        </>}
        {tab === 'Admins' && <Admins me={me} />}
        {tab === 'My profile' && <div className="cols">
          <section className="person list">
            <Avatar me={me} />
            <label>Upload new photo<input type="file" accept="image/*" onChange={async e => e.target.files[0] && api('admin/me', 'PUT', { photo: await shrink(e.target.files[0]) }).then(setMe)} /></label>
          </section>
          <section className="grow"><h3>Change password</h3><Form fields={['current password', 'password']} button="Change password" onSubmit={v => api('admin/me', 'PUT', { password: v.password, current: v['current password'] })} /></section>
        </div>}
      </main>
    </div>
  )
}
