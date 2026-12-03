import { useCallback, useEffect, useState } from 'react'
import { FaGithub } from 'react-icons/fa6'
import { Eye, Moon, PanelLeftClose, PanelLeftOpen, Send, Settings as SettingsIcon, Sun } from 'lucide-react'
import { Logo } from './components.jsx'
import SendPage from './pages/SendPage.jsx'
import TrackingPage from './pages/TrackingPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import { load, store } from './lib.js'
import { getSettings, resetSettings, saveSettings } from './settings.js'

const GITHUB = 'https://github.com/karthikprabhu10'
const DESKTOP = '(min-width: 901px)'

const PAGES = [
  { id: 'send', label: 'Send', icon: Send },
  { id: 'tracking', label: 'Tracking', icon: Eye },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]
const pageFromHash = () => {
  const h = window.location.hash.replace(/^#\/?/, '')
  return PAGES.some((p) => p.id === h) ? h : 'send'
}

export default function App() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'dark')
  const [page, setPage] = useState(pageFromHash)
  const [settings, setSettings] = useState(getSettings)
  const [conn, setConn] = useState({ state: 'checking', error: null })
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  // On desktop the choice is remembered. On a phone the menu starts closed.
  const [open, setOpen] = useState(() => (window.matchMedia(DESKTOP).matches ? load('e11.sidebar', true) !== false : false))

  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const onChange = (e) => {
      setDesktop(e.matches)
      setOpen(e.matches ? load('e11.sidebar', true) !== false : false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (desktop || !open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [desktop, open])

  const toggleSidebar = () => {
    const next = !open
    setOpen(next)
    if (desktop) store('e11.sidebar', next)
  }

  const navigate = useCallback((id) => {
    window.location.hash = `/${id}`
    setPage(id)
    if (!window.matchMedia(DESKTOP).matches) setOpen(false)
  }, [])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem('e11.theme', next) } catch {}
  }

  const onSave = (next) => {
    saveSettings(next)
    setSettings(getSettings())
  }
  const onReset = () => {
    resetSettings()
    setSettings(getSettings())
  }

  const current = PAGES.find((p) => p.id === page)
  const drawer = !desktop

  return (
    <div className={`app ${open ? 'side-open' : 'side-closed'}`}>
      <aside id="sidebar" className="side" aria-label="Sidebar" inert={!open}>
        <div className="side-top">
          <Logo />
          <button className="btn icon" onClick={toggleSidebar} aria-label="Close menu">
            <PanelLeftClose size={16} />
          </button>
        </div>
        <nav className="nav" aria-label="Main">
          {PAGES.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#/${id}`}
              className={`nav-item ${page === id ? 'active' : ''}`}
              aria-current={page === id ? 'page' : undefined}
              onClick={(e) => { e.preventDefault(); navigate(id) }}
            >
              <Icon size={16} aria-hidden="true" /> {label}
            </a>
          ))}
        </nav>
        <div className="side-foot">
          <a href={GITHUB} target="_blank" rel="noopener noreferrer" aria-label="Karthik Prabhu on GitHub">
            <FaGithub size={16} /> Karthik Prabhu
          </a>
        </div>
      </aside>
      {drawer && open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div className="content">
        <header className="topbar">
          <div className="topbar-in">
            <div className="row" style={{ gap: 12 }}>
              {!open && (
                <button className="btn icon" onClick={toggleSidebar} aria-label="Open menu" aria-expanded="false" aria-controls="sidebar">
                  <PanelLeftOpen size={16} />
                </button>
              )}
              <h1 className="page-t">{current.label}</h1>
            </div>
            <div className="header-actions">
              <span className="pill" role="status">
                <i className={`dot ${conn.state === 'ok' ? 'on' : ''} ${conn.state === 'checking' ? 'pulse' : ''}`} />
                <span className="txt">{conn.state === 'ok' ? 'n8n connected' : conn.state === 'checking' ? 'Connecting' : 'n8n offline'}</span>
              </span>
              <button className="btn icon" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>
        </header>

        <main className="wrap main">
          {conn.state === 'error' && page !== 'send' && (
            <div className="notice" role="alert">
              <span aria-hidden="true">!</span>
              <div><b>n8n is not reachable.</b> {conn.error?.message}</div>
            </div>
          )}
          <div className="view stack" hidden={page !== 'send'}>
            <SendPage settings={settings} onConn={setConn} onNavigate={navigate} />
          </div>
          <div className="view stack" hidden={page !== 'tracking'}>
            <TrackingPage visible={page === 'tracking'} settings={settings} onConn={setConn} onNavigate={navigate} />
          </div>
          <div className="view stack" hidden={page !== 'settings'}>
            <SettingsPage settings={settings} onSave={onSave} onReset={onReset} />
          </div>
        </main>
      </div>
    </div>
  )
}
