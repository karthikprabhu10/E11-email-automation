import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy, Download, RefreshCw } from 'lucide-react'
import { Badge, Notice, Stat } from '../components.jsx'
import { getTracking } from '../api.js'
import { download, fmtAgo, fmtTime, toCsv, useNow } from '../lib.js'

const COLS = ['first_name', 'company', 'email', 'ref_code', 'view_count', 'first_viewed_at', 'last_viewed_at', 'created_at']
const dash = <span style={{ color: 'var(--faint)' }}>-</span>

export default function TrackingPage({ visible, settings, onConn, onNavigate }) {
  const [data, setData] = useState({ loaded: false, configured: true, rows: [], truncated: false })
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [shown, setShown] = useState(50)
  const [copied, setCopied] = useState('')
  const now = useNow(30000)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getTracking()
      setData({ loaded: true, configured: res.configured, rows: res.recipients, truncated: res.truncated, at: new Date().toISOString() })
      setError(null)
      onConn?.({ state: 'ok', error: null })
    } catch (e) {
      setError(e)
      // 'app' means n8n answered but Supabase had a problem. n8n itself is fine.
      if (e.kind !== 'app') onConn?.({ state: 'error', error: e })
    } finally {
      setLoading(false)
    }
  }, [onConn])

  // Fetch when the page is opened, then every 20s while it stays open.
  useEffect(() => {
    if (!visible) return
    load()
    const t = setInterval(load, 20000)
    const onVis = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [visible, load, settings])

  const stats = useMemo(() => {
    const total = data.rows.length
    const viewed = data.rows.filter((r) => r.view_count > 0).length
    const views = data.rows.reduce((n, r) => n + (Number(r.view_count) || 0), 0)
    return { total, viewed, views, rate: total ? Math.round((viewed / total) * 100) : 0 }
  }, [data.rows])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const t = (v) => (v ? Date.parse(v) || 0 : 0)
    return data.rows
      .filter((r) => {
        if (q && !`${r.first_name} ${r.company} ${r.email} ${r.ref_code}`.toLowerCase().includes(q)) return false
        if (filter === 'viewed') return r.view_count > 0
        if (filter === 'unviewed') return !(r.view_count > 0)
        return true
      })
      .sort((a, b) => {
        if (sort === 'views') return (b.view_count || 0) - (a.view_count || 0) || t(b.last_viewed_at) - t(a.last_viewed_at)
        if (sort === 'sent') return t(b.created_at) - t(a.created_at)
        return t(b.last_viewed_at) - t(a.last_viewed_at) || t(b.created_at) - t(a.created_at)
      })
  }, [data.rows, search, filter, sort])

  const linkFor = (code) => (settings.portfolioUrl ? `${settings.portfolioUrl}/?ref=${code}` : '')
  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(linkFor(code))
      setCopied(code)
      setTimeout(() => setCopied((c) => (c === code ? '' : c)), 1400)
    } catch {}
  }

  const missingTable = error && /outreach_recipients|PGRST205|schema cache|does not exist/i.test(error.message)

  return (
    <>
      {error && (
        <Notice title={missingTable ? 'Tracking table not found.' : 'Could not load tracking.'}>
          {error.message}
          {missingTable && ' Run the outreach_tracking.sql migration in the Supabase SQL editor.'}
        </Notice>
      )}

      {data.loaded && !data.configured && (
        <Notice title="Tracking is not set up yet.">
          Add your Supabase URL, Supabase service key and portfolio URL in{' '}
          <button type="button" className="link" onClick={() => onNavigate?.('settings')}>Settings</button>, or in the n8n Config node.
        </Notice>
      )}

      <section className="stats" aria-label="Tracking summary">
        <Stat k="Recipients" v={stats.total} />
        <Stat k="Viewed" v={stats.viewed} />
        <Stat k="Total views" v={stats.views} />
        <Stat k="View rate" v={`${stats.rate}%`} />
      </section>

      <section className="card">
        <div className="card-h">
          <div>
            <h2 className="card-t">Portfolio views</h2>
            <div className="card-s">
              {data.loaded ? `Updated ${fmtAgo(data.at, now)}. Refreshes every 20 seconds.` : 'Loading'}
            </div>
          </div>
          <div className="row">
            <button className="btn sm" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
            </button>
            <button className="btn sm" disabled={!data.rows.length} onClick={() => download('portfolio_views.csv', toCsv(data.rows, COLS))}>
              <Download size={14} /> Export
            </button>
          </div>
        </div>

        {data.rows.length === 0 ? (
          <div className="empty">
            {data.loaded && data.configured
              ? 'No tracked recipients yet. Send an email that contains {ref_link} and they will appear here.'
              : data.loaded
                ? 'Nothing to show until tracking is set up.'
                : 'Loading'}
          </div>
        ) : (
          <>
            <div className="toolbar">
              <input className="input grow" placeholder="Search name, company, email or code" aria-label="Search recipients" value={search} onChange={(e) => { setSearch(e.target.value); setShown(50) }} />
              <select className="select" style={{ width: 140 }} aria-label="Filter" value={filter} onChange={(e) => { setFilter(e.target.value); setShown(50) }}>
                <option value="all">All</option>
                <option value="viewed">Viewed</option>
                <option value="unviewed">Not viewed</option>
              </select>
              <select className="select" style={{ width: 160 }} aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">Last viewed</option>
                <option value="views">Most views</option>
                <option value="sent">Newest sent</option>
              </select>
            </div>
            <div className="tbl-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Company</th><th>Email</th><th>Code</th><th>Views</th><th>First viewed</th><th>Last viewed</th></tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map((r) => (
                    <tr key={r.ref_code}>
                      <td>{r.first_name || dash}</td>
                      <td>{r.company || dash}</td>
                      <td className="email mono" title={r.email}>{r.email}</td>
                      <td>
                        <span className="code mono">
                          {r.ref_code}
                          {settings.portfolioUrl && (
                            <button className="btn icon sm ghost" onClick={() => copy(r.ref_code)} aria-label={`Copy link for ${r.email}`} title="Copy tracking link">
                              {copied === r.ref_code ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                          )}
                        </span>
                      </td>
                      <td><Badge kind={r.view_count > 0 ? 'sent' : ''}>{r.view_count || 0}</Badge></td>
                      <td className="mono" style={{ color: 'var(--muted)' }} title={r.first_viewed_at || ''}>{r.first_viewed_at ? fmtTime(r.first_viewed_at) : dash}</td>
                      <td className="mono" style={{ color: 'var(--muted)' }} title={r.last_viewed_at ? fmtTime(r.last_viewed_at) : ''}>{r.last_viewed_at ? fmtAgo(r.last_viewed_at, now) : dash}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <div className="empty">No recipients match.</div>}
            </div>
            {rows.length > shown && (
              <div className="more">
                <button className="btn sm" onClick={() => setShown(shown + 100)}>Show more ({rows.length - shown})</button>
              </div>
            )}
          </>
        )}
        <div className="card-b">
          <div className="hint">
            A view is counted once per browser session. Some mail apps open links automatically to scan them, so a view seconds after sending may not be a person.
            {data.truncated && ' Showing the 1000 most recent recipients.'}
          </div>
        </div>
      </section>
    </>
  )
}
