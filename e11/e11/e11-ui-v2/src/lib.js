import { useEffect, useState } from 'react'
import Papa from 'papaparse'

export const EMAIL_RE = /^[^@\s*]+@[^@\s*]+\.[a-z]{2,}$/i

// Same rule as the n8n workflow: text between @ and the first dot.
const GENERIC = new Set(['gmail', 'yahoo', 'outlook', 'hotmail', 'rediffmail', 'icloud', 'proton', 'protonmail'])
export function companyFromEmail(email) {
  const label = String(email).split('@')[1]?.split('.')[0] || ''
  if (!label || GENERIC.has(label.toLowerCase())) return 'your company'
  return label.charAt(0).toUpperCase() + label.slice(1)
}

// refLink is only used for the preview. The real link is made by n8n.
export function renderTemplate(tpl, c, refLink = 'https://your-portfolio.com/?ref=a1b2c3') {
  const map = {
    first_name: c.first_name || 'there',
    last_name: c.last_name || '',
    email: c.email,
    company: companyFromEmail(c.email),
    ref_link: refLink,
  }
  return tpl.replace(/\{\s*(first_name|last_name|email|company|ref_link)\s*\}/g, (_, k) => map[k])
}

const HEADER_ALIASES = {
  first_name: ['first_name', 'firstname', 'first', 'given_name'],
  last_name: ['last_name', 'lastname', 'last', 'surname', 'family_name'],
  email: ['email', 'email_address', 'e_mail', 'mail'],
}
const norm = (h) => String(h).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

function titleCase(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim()
  return s && (s === s.toUpperCase() || s === s.toLowerCase())
    ? s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())
    : s
}

// Returns { rows, error }. rows: { first_name, last_name, email, issue: null|'invalid'|'duplicate' }
export function parseContacts(text) {
  const parsed = Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: norm })
  const fields = parsed.meta.fields || []
  const pick = (key) => HEADER_ALIASES[key].find((a) => fields.includes(a))
  const col = { first_name: pick('first_name'), last_name: pick('last_name'), email: pick('email') }
  if (!col.email) return { rows: [], error: 'No email column found. The CSV needs a header row with: first_name, last_name, email.' }

  const seen = new Set()
  const rows = parsed.data.map((r) => {
    const email = String(r[col.email] || '').trim().toLowerCase()
    let issue = null
    if (!EMAIL_RE.test(email)) issue = 'invalid'
    else if (seen.has(email)) issue = 'duplicate'
    else seen.add(email)
    return {
      first_name: titleCase(col.first_name ? r[col.first_name] : ''),
      last_name: titleCase(col.last_name ? r[col.last_name] : '').replace(/^\.+$/, ''),
      email,
      issue,
    }
  })
  return { rows, error: null }
}

export function toCsv(rows, cols) {
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  return [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n')
}

export function download(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
export function load(key, fallback) {
  try {
    const v = localStorage.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch {
    return fallback
  }
}

export function fmtTime(iso) {
  const d = new Date(iso)
  if (isNaN(d)) return ''
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// "just now", "5 min ago", "3 h ago", "2 d ago"
export function fmtAgo(iso, now = Date.now()) {
  const t = Date.parse(iso)
  if (isNaN(t)) return ''
  const s = Math.max(0, (now - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

export function fmtDuration(sec) {
  if (sec < 60) return `${Math.round(sec)}s`
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`
}


/* ---------- status response normaliser ---------- */
// n8n can answer the status call in several shapes depending on how the
// "Respond to Webhook" node is set up. Accept all of them:
//   { sent: [...] }            { body: { sent: [...] } }      { data: { sent: [...] } }
//   [ { sent: [...] } ]        [ {email,...}, {email,...} ]   [ { json: {...} } ]
//   { sent: "email,first_name,...\n..." }  (raw CSV text)
const cleanKey = (k) => String(k).replace(/^\uFEFF/, '').trim().replace(/^"|"$/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')

function normRow(row) {
  if (!row || typeof row !== 'object') return null
  const out = {}
  for (const [k, v] of Object.entries(row)) out[cleanKey(k)] = typeof v === 'string' ? v.trim() : v
  const email = String(out.email ?? out.email_address ?? '').trim().toLowerCase()
  return email ? { ...out, email } : null
}

export function normalizeSentRows(res) {
  const found = []
  let recognised = false

  const visit = (node, depth = 0) => {
    if (node == null || depth > 4) return
    if (typeof node === 'string') {
      if (/email/i.test(node.split(/\r?\n/)[0] || '') && node.includes('\n')) {
        recognised = true
        const parsed = Papa.parse(node.replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy' })
        parsed.data.forEach((r) => found.push(r))
      }
      return
    }
    if (Array.isArray(node)) {
      recognised = true
      node.forEach((n) => {
        if (n && typeof n === 'object' && !Array.isArray(n)) {
          const keys = Object.keys(n).map(cleanKey)
          if (keys.includes('email') || keys.includes('email_address')) found.push(n)
          else visit(n.json ?? n, depth + 1)
        }
      })
      return
    }
    if (typeof node === 'object') {
      const ks = Object.keys(node).map(cleanKey)
      if (ks.includes('email') || ks.includes('email_address')) {
        found.push(node) // a single row returned as a bare object
        return
      }
      for (const key of ['sent', 'rows', 'log', 'items', 'sent_log', 'body', 'data', 'json', 'result']) {
        if (key in node) {
          if (key === 'sent' || key === 'rows' || key === 'log' || key === 'sent_log' || key === 'items') recognised = true
          visit(node[key], depth + 1)
        }
      }
    }
  }
  visit(res)
  if (!recognised) return null
  const seen = new Set()
  return found
    .map(normRow)
    .filter(Boolean)
    .filter((r) => (seen.has(r.email) ? false : seen.add(r.email)))
}

export function useNow(ms) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}
