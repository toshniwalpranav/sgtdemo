import { css, siteHtml } from '../public/builder/render.js'
import express from 'express'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const here = p => fileURLToPath(new URL(p, import.meta.url))
import { neon } from '@neondatabase/serverless'
import { ADMIN_HASH } from './admin.js'

// Local: data is kept in server/db.json. On Vercel: in Postgres (DATABASE_URL).
const FILE = here('./db.json')
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null
const empty = () => ({ admins: [], leads: [], content: {} })

async function load() {
  let data, version
  if (sql) {
    await sql`create table if not exists store (id int primary key, version int not null, data jsonb not null)`
    await sql`insert into store values (1, 0, ${JSON.stringify(empty())}) on conflict (id) do nothing`
    ;[{ data, version }] = await sql`select data, version from store where id = 1`
  } else {
    if (process.env.VERCEL) throw new Error('DATABASE_URL is missing')
    data = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : empty()
  }
  // contact details saved from the admin before the change would otherwise hide the new ones
  const company = data.content?.COMPANY
  if (company?.email === 'shreegajanantechnologies@gmail.com') company.email = 'contact@shreegajanantechnologies.com'
  if (company?.founder === 'R Mantri') company.founder = 'Radhika Mantri'
  data.sessions ||= {}
  for (const [k, v] of Object.entries(data.sessions)) if (!(v.until > Date.now())) delete data.sessions[k] // drop expired logins
  const main = data.admins.find(a => a.login === 'admin')
  if (main) main.hash = ADMIN_HASH
  else data.admins.unshift({ login: 'admin', name: 'Admin', photo: '', hash: ADMIN_HASH })
  return { data, version }
}
async function save({ data, version }) {
  if (!sql) return fs.writeFileSync(FILE, JSON.stringify(data, null, 2))
  const rows = await sql`update store set data = ${JSON.stringify(data)}, version = version + 1 where id = 1 and version = ${version} returning id`
  if (!rows.length) throw new Error('conflict')
}
// Resumes are kept apart from the main data so the website stays fast
const resumeFile = id => here(`./resumes/${id}.json`)
const table = () => sql`create table if not exists resumes (id text primary key, data text not null)`
async function putResume(id, data) {
  if (sql) { await table(); return sql`insert into resumes values (${id}, ${data})` }
  fs.mkdirSync(here('./resumes'), { recursive: true }); fs.writeFileSync(resumeFile(id), JSON.stringify(data))
}
async function getResume(id) {
  if (sql) { await table(); return (await sql`select data from resumes where id = ${id}`)[0]?.data }
  return fs.existsSync(resumeFile(id)) ? JSON.parse(fs.readFileSync(resumeFile(id))) : null
}
async function dropResume(id) {
  if (sql) { await table(); return sql`delete from resumes where id = ${id}` }
  fs.rmSync(resumeFile(id), { force: true })
}
// Free website requests get their own table, one row each, so two people sending at
// the same moment can never overwrite each other. Local: one file per request.
const requestDir = here('./website-requests')
const requestFile = id => here(`./website-requests/${id}.json`)
const requestTable = () => sql`create table if not exists website_requests (id text primary key, data jsonb not null)`
const needDatabase = () => { if (!sql && process.env.VERCEL) throw new Error('DATABASE_URL is missing') }
async function getRequest(id) {
  needDatabase()
  if (sql) { await requestTable(); return (await sql`select data from website_requests where id = ${id}`)[0]?.data }
  return fs.existsSync(requestFile(id)) ? JSON.parse(fs.readFileSync(requestFile(id))) : null
}
async function putRequest(r) {
  needDatabase()
  if (sql) {
    await requestTable()
    return sql`insert into website_requests values (${r.id}, ${JSON.stringify(r)}) on conflict (id) do update set data = excluded.data`
  }
  fs.mkdirSync(requestDir, { recursive: true })
  fs.writeFileSync(requestFile(r.id) + '.tmp', JSON.stringify(r, null, 2))
  fs.renameSync(requestFile(r.id) + '.tmp', requestFile(r.id))
}
async function listRequests() {
  needDatabase()
  let list
  if (sql) { await requestTable(); list = (await sql`select data from website_requests`).map(r => r.data) }
  else list = fs.existsSync(requestDir) ? fs.readdirSync(requestDir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(`${requestDir}/${f}`))) : []
  return list.sort((a, b) => b.date.localeCompare(a.date))
}
async function dropRequest(id) {
  if (sql) { await requestTable(); return sql`delete from website_requests where id = ${id}` }
  fs.rmSync(requestFile(id), { force: true })
}
const validId = id => /^[a-zA-Z0-9-]{10,60}$/.test(id)

// Websites made in the builder. Online: database. Local: one file per site.
const siteFile = id => here(`./websites/${id}.html`)
const siteTable = () => sql`create table if not exists websites (id text primary key, html text not null)`
async function putSite(id, html) {
  needDatabase()
  if (sql) { await siteTable(); return sql`insert into websites values (${id}, ${html})` }
  fs.mkdirSync(here('./websites'), { recursive: true }); fs.writeFileSync(siteFile(id), html)
}
async function getSite(id) {
  needDatabase()
  if (sql) { await siteTable(); return (await sql`select html from websites where id = ${id}`)[0]?.html }
  return fs.existsSync(siteFile(id)) ? fs.readFileSync(siteFile(id), 'utf8') : null
}
async function dropSite(id) {
  if (sql) { await siteTable(); return sql`delete from websites where id = ${id}` }
  fs.rmSync(siteFile(id), { force: true })
}

const TYPES = { pdf: ['25504446', 'application/pdf'], doc: ['d0cf11e0', 'application/msword'], docx: ['504b0304', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] }
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`
const check = (pw, h) => crypto.timingSafeEqual(Buffer.from(hash(pw, h.split(':')[0])), Buffer.from(h))
const text = (v, n = 3000) => String(v ?? '').slice(0, n)

const app = express()
app.use('/api/leads', express.json({ limit: '3mb' })) // room for a 2 MB resume
app.use('/api/sites', express.json({ limit: '4mb' })) // room for logo and photos
app.use(express.json({ limit: '1mb' }))
app.set('trust proxy', 1)
app.set('etag', false)
const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex')
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store, max-age=0'); next() })
const hits = new Map()
const limit = (name, max) => (req, res, next) => {
  const k = name + req.ip, now = Date.now()
  const list = (hits.get(k) || []).filter(t => now - t < 600000)
  if (list.length >= max) return res.status(429).json({ error: 'Too many tries. Wait 10 minutes.' })
  hits.set(k, [...list, now]); next()
}
// Registered before the shared data is loaded: saving a request does not depend on it.
const REQUEST_FIELDS = { name: 100, email: 150, phone: 20, business_name: 150, address: 500, business_details: 2000, website_details: 3000 }
app.post('/api/website-requests', limit('website', 10), async (req, res) => {
  const { id, fields } = req.body || {}
  const clean = Object.fromEntries(Object.entries(REQUEST_FIELDS).map(([k, n]) => [k, text(fields?.[k], n).trim()]))
  if (!validId(String(id)) || Object.values(clean).some(v => !v) || !/^\S+@\S+\.\S+$/.test(clean.email) || !/^\+?\d{7,15}$/.test(clean.phone.replace(/[\s()-]/g, '')))
    return res.status(400).json({ error: 'Please fill in every field correctly.' })
  try {
    const old = await getRequest(id) // the same request sent again keeps its status and note
    await putRequest({ done: false, note: '', ...old, id, date: old?.date || new Date().toISOString(), fields: clean })
    res.json({ ok: true })
  } catch (e) { console.error(e); res.status(500).json({ error: 'We could not save it just now.' }) }
})

const SITE_TYPES = ['business', 'shop', 'portfolio', 'restaurant', 'clinic', 'school']
app.post('/api/sites', limit('site', 10), async (req, res) => {
  const { info, type, data } = req.body || {}
  const clean = Object.fromEntries(Object.entries(REQUEST_FIELDS).map(([k, n]) => [k, text(info?.[k], n).trim()]))
  if (Object.values(clean).some(v => !v) || !/^\S+@\S+\.\S+$/.test(clean.email) || !/^\+?\d{7,15}$/.test(clean.phone.replace(/[\s()-]/g, '')))
    return res.status(400).json({ error: 'Please fill in every field correctly.' })
  if (!SITE_TYPES.includes(type) || !Array.isArray(data?.photos)) return res.status(400).json({ error: 'Website data is not valid.' })
  try {
    const base = text(data.name, 100).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'site'
    const id = `${base}-${crypto.randomBytes(4).toString('hex')}`
    const path = `/api/s/${id}`
    const title = text(data.name, 100).replace(/[<>&]/g, '') || 'Website'
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;700&family=Sora:wght@700&display=swap"><style>*{box-sizing:border-box}body{margin:0}${css}</style></head><body>${siteHtml(data, type)}</body></html>`
    await putSite(id, html)
    // listed in the admin panel under Free Website Requests
    const link = `${req.protocol}://${req.get('host')}${path}`
    await putRequest({ done: false, note: '', id, date: new Date().toISOString(), fields: { ...clean, website_details: `${clean.website_details}\n\nWebsite: ${link}` } })
    res.json({ path })
  } catch (e) { console.error(e); res.status(500).json({ error: 'We could not publish it just now.' }) }
})
app.get('/api/s/:id', async (req, res) => {
  try {
    const html = validId(req.params.id) && await getSite(req.params.id)
    if (!html) return res.status(404).send('Website not found')
    res.set('X-Content-Type-Options', 'nosniff').type('html').send(html)
  } catch (e) { console.error(e); res.status(500).send('Could not open the website') }
})

app.use('/api', (req, res, next) => load().then(s => { req.store = s; req.db = s.data; next() })
  .catch(e => { console.error(e); res.status(500).json({ error: 'Database is not connected.' }) }))
// progress, follow-up date and note sent from the admin panel; only the fields sent are changed
const STAGES = ['New', 'Contacted', 'In progress', 'Completed']
const validProgress = b => (!('status' in b) || STAGES.includes(b.status)) && (!('followUp' in b) || /^(\d{4}-\d{2}-\d{2})?$/.test(b.followUp))
function applyProgress(item, b) {
  if ('done' in b) item.done = !!b.done
  if ('status' in b) { item.status = b.status; item.done = b.status === 'Completed' }
  if ('followUp' in b) item.followUp = String(b.followUp)
  if ('note' in b) item.note = text(b.note)
}
const done = (req, res, body = {}) => save(req.store).then(() => res.json(body))
  .catch(e => e.message === 'conflict'
    ? res.status(409).json({ error: 'Someone else saved at the same moment. Please try again.' })
    : res.status(500).json({ error: 'Could not save. Please try again.' }))
const sid = req => /sid=(\w+)/.exec(req.headers.cookie || '')?.[1]
const session = req => { const s = req.db.sessions[sha(sid(req))]; return s?.until > Date.now() ? s.login : null }
const auth = (req, res, next) => {
  req.admin = req.db.admins.find(a => a.login === session(req))
  req.admin ? next() : res.status(401).json({ error: 'Please log in.' })
}
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase()
const pub = a => ({ login: a.login, name: a.name, photo: a.photo })
const bad = (res, error) => res.status(400).json({ error })

app.get('/api/content', (req, res) => { res.removeHeader('ETag'); res.json(req.db.content) })
app.post('/api/leads', limit('lead', 10), async (req, res) => {
  const { _subject, resume, ...rest } = req.body
  const fields = Object.fromEntries(Object.entries(rest).slice(0, 10).map(([k, v]) => [text(k, 40), text(v)]))
  const type = /^Call/.test(_subject) ? 'Book a call' : /^Job/.test(_subject) ? 'Job application' : 'Get in touch'
  const lead = { id: crypto.randomUUID(), type, date: new Date().toISOString(), done: false, fields }
  if (resume) {
    const name = text(resume.name, 100), t = TYPES[name.split('.').pop().toLowerCase()]
    const file = Buffer.from(String(resume.data || ''), 'base64')
    if (!t || file.length > 2 * 1024 * 1024 || file.subarray(0, 4).toString('hex') !== t[0]) return bad(res, 'Upload a PDF or Word file up to 2 MB.')
    try { await putResume(lead.id, file.toString('base64')) } catch (e) { console.error(e); return res.status(500).json({ error: 'Could not save the resume.' }) }
    lead.resume = { name, size: file.length }
  }
  req.db.leads.unshift(lead)
  done(req, res, { ok: true })
})
app.post('/api/login', limit('login', 10), (req, res) => {
  const a = req.db.admins.find(x => same(x.login, req.body.login ?? ''))
  if (!a || !check(text(req.body.password, 200), a.hash)) return res.status(401).json({ error: 'Wrong login or password.' })
  const token = crypto.randomBytes(32).toString('hex')
  req.db.sessions[sha(token)] = { login: a.login, until: Date.now() + 8 * 3600000 }
  res.cookie('sid', token, { httpOnly: true, sameSite: 'strict', secure: req.secure })
  done(req, res, pub(a))
})
app.post('/api/logout', (req, res) => { delete req.db.sessions[sha(sid(req))]; res.clearCookie('sid'); done(req, res) })

app.use('/api/admin', auth)
app.get('/api/admin/me', (req, res) => res.json(pub(req.admin)))
app.put('/api/admin/me', (req, res) => {
  const { photo, password, current } = req.body
  if (password) {
    if (req.admin.login === 'admin') return bad(res, 'The main admin password is fixed.')
    if (!check(text(current, 200), req.admin.hash)) return bad(res, 'Current password is wrong.')
    if (password.length < 8) return bad(res, 'Password needs 8 or more characters.')
    req.admin.hash = hash(password)
  }
  if (photo?.startsWith('data:image/jpeg;base64,')) req.admin.photo = photo
  done(req, res, pub(req.admin))
})
app.get('/api/admin/admins', (req, res) => res.json(req.db.admins.map(pub)))
app.post('/api/admin/admins', (req, res) => {
  const login = text(req.body.login, 60).trim(), password = text(req.body.password, 200)
  if (!login || password.length < 8) return bad(res, 'Enter a login and a password of 8+ characters.')
  if (/\s/.test(login)) return bad(res, 'The login cannot contain spaces.')
  if (req.db.admins.some(a => same(a.login, login))) return bad(res, 'This login already exists.')
  req.db.admins.push({ login, name: text(req.body.name, 60) || login, photo: String(req.body.photo).startsWith('data:image/jpeg;base64,') ? req.body.photo : '', hash: hash(password) })
  done(req, res, { login, name: text(req.body.name, 60) || login })
})
app.delete('/api/admin/admins/:login', (req, res) => {
  if (req.params.login === req.admin.login) return bad(res, 'You cannot remove yourself.')
  if (req.params.login === 'admin') return bad(res, 'The main admin cannot be removed.')
  req.db.admins = req.db.admins.filter(a => a.login !== req.params.login)
  for (const [k, v] of Object.entries(req.db.sessions)) if (v.login === req.params.login) delete req.db.sessions[k] // sign them out at once
  done(req, res, {})
})
app.get('/api/admin/website-requests', async (req, res) => {
  try { res.json(await listRequests()) } catch (e) { console.error(e); res.status(500).json({ error: 'Could not read the requests.' }) }
})
app.patch('/api/admin/website-requests/:id', async (req, res) => {
  if (!validProgress(req.body)) return bad(res, 'Invalid status or date.')
  try {
    const r = validId(req.params.id) && await getRequest(req.params.id)
    if (!r) return res.status(404).json({ error: 'Request not found.' })
    applyProgress(r, req.body)
    await putRequest(r); res.json({})
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not save. Please try again.' }) }
})
app.delete('/api/admin/website-requests/:id', async (req, res) => {
  if (!validId(req.params.id)) return bad(res, 'Invalid request.')
  try { await dropSite(req.params.id); await dropRequest(req.params.id); res.json({}) } catch (e) { console.error(e); res.status(500).json({ error: 'Could not delete. Please try again.' }) }
})

app.get('/api/admin/leads', (req, res) => res.json(req.db.leads))
app.patch('/api/admin/leads/:id', (req, res) => {
  const l = req.db.leads.find(x => x.id === req.params.id)
  if (!l) return res.status(404).json({ error: 'Enquiry not found.' })
  if (!validProgress(req.body)) return bad(res, 'Invalid status or date.')
  applyProgress(l, req.body)
  done(req, res, {})
})
app.get('/api/admin/leads/:id/resume', async (req, res) => {
  const l = req.db.leads.find(x => x.id === req.params.id)
  try {
    const data = l?.resume && await getResume(l.id)
    if (!data) return res.status(404).json({ error: 'No resume found.' })
    res.attachment(l.resume.name)
    res.type(TYPES[l.resume.name.split('.').pop().toLowerCase()][1]).send(Buffer.from(data, 'base64'))
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not read the resume.' }) }
})
app.delete('/api/admin/leads/:id', async (req, res) => { await dropResume(req.params.id).catch(console.error); req.db.leads = req.db.leads.filter(l => l.id !== req.params.id); done(req, res, {}) })
app.put('/api/admin/content/:key', (req, res) => {
  if (!/^[A-Z_]+$/.test(req.params.key) || req.body.value === undefined) return bad(res, 'Invalid content.')
  req.db.content[req.params.key] = req.body.value; done(req, res, {})
})

export default app
