import { useMemo, useState } from 'react'
import { Check, Copy, Download, Eye, EyeOff } from 'lucide-react'
import { Badge, Notice } from '../components.jsx'
import { getStatus, getTracking } from '../api.js'
import { download } from '../lib.js'
import { ENV_DEFAULTS, buildEnv, getSavedSettings, resetSettings, saveSettings } from '../settings.js'

function Field({ id, label, hint, secret, value, onChange, placeholder, mono = true }) {
  const [reveal, setReveal] = useState(false)
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          id={id}
          className={`input ${mono ? 'mono' : ''}`}
          type={secret && !reveal ? 'password' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
        />
        {secret && (
          <button type="button" className="btn icon sm ghost reveal" onClick={() => setReveal(!reveal)} aria-label={reveal ? `Hide ${label}` : `Show ${label}`}>
            {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
      </div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

export default function SettingsPage({ settings, onSave, onReset }) {
  // The form edits what is saved in this browser. Empty fields fall back to .env.
  const [form, setForm] = useState(() => getSavedSettings())
  const [saved, setSaved] = useState(false)
  const [n8nTest, setN8nTest] = useState(null)
  const [dbTest, setDbTest] = useState(null)
  const [copied, setCopied] = useState(false)

  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setSaved(false)
  }

  const effective = useMemo(() => {
    const out = {}
    for (const k of Object.keys(ENV_DEFAULTS)) out[k] = (form[k] || '').trim() || ENV_DEFAULTS[k]
    return out
  }, [form])
  const envText = useMemo(() => buildEnv(effective), [effective])

  const save = () => {
    onSave(form)
    setForm(getSavedSettings())
    setSaved(true)
    setN8nTest(null)
    setDbTest(null)
  }

  // Test with what is typed, not only what was saved.
  const withDraft = async (fn) => {
    const previous = getSavedSettings()
    saveSettings(form)
    try {
      return await fn()
    } finally {
      saveSettings(previous)
    }
  }

  const testN8n = async () => {
    setN8nTest({ state: 'busy' })
    try {
      await withDraft(getStatus)
      setN8nTest({ state: 'ok', text: 'Connected. The token is accepted.' })
    } catch (e) {
      setN8nTest({ state: 'bad', text: e.message })
    }
  }

  const testDb = async () => {
    setDbTest({ state: 'busy' })
    try {
      const res = await withDraft(getTracking)
      setDbTest(
        res.configured
          ? { state: 'ok', text: `Connected to Supabase. ${res.recipients.length} recipient${res.recipients.length === 1 ? '' : 's'} found.` }
          : { state: 'bad', text: 'n8n is reachable, but Supabase URL, service key or portfolio URL is still empty.' },
      )
    } catch (e) {
      setDbTest({ state: 'bad', text: e.message })
    }
  }

  const copyEnv = async () => {
    try {
      await navigator.clipboard.writeText(envText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {}
  }

  const reset = () => {
    resetSettings()
    onReset()
    setForm(getSavedSettings())
    setSaved(false)
    setN8nTest(null)
    setDbTest(null)
  }

  const Result = ({ r }) =>
    r && (
      <span className="result" role="status">
        <Badge kind={r.state === 'ok' ? 'sent' : r.state === 'bad' ? 'bad' : ''}>
          {r.state === 'busy' ? 'Testing' : r.state === 'ok' ? 'OK' : 'Failed'}
        </Badge>
        {r.text && <span className="hint">{r.text}</span>}
      </span>
    )

  return (
    <>
      <Notice title="Stored in this browser.">
        Settings are saved in this browser only. The browser cannot write a .env file into your project, so use Download .env below if you also want them as project defaults.
      </Notice>

      <section className="card">
        <div className="card-h">
          <div>
            <h2 className="card-t">n8n connection</h2>
            <div className="card-s">Where your workflow runs and the shared secret that protects it</div>
          </div>
        </div>
        <div className="card-b">
          <Field id="s-n8n" label="n8n URL" value={form.n8nUrl} onChange={set('n8nUrl')} placeholder="http://127.0.0.1:5678" hint="Leave empty to use N8N_URL from .env. A change here applies immediately." />
          <Field id="s-token" label="API token" secret value={form.token} onChange={set('token')} placeholder={ENV_DEFAULTS.token ? 'Using VITE_E11_TOKEN from .env' : 'e11_xxxxxxxx'} hint="Must equal api_token in the n8n Config node." />
          <div className="row">
            <button className="btn sm" onClick={testN8n} disabled={n8nTest?.state === 'busy'}>Test connection</button>
            <Result r={n8nTest} />
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-h">
          <div>
            <h2 className="card-t">Link tracking</h2>
            <div className="card-s">Used when a message contains {'{ref_link}'}</div>
          </div>
        </div>
        <div className="card-b">
          <Field id="s-portfolio" label="Portfolio URL" value={form.portfolioUrl} onChange={set('portfolioUrl')} placeholder="https://your-portfolio.com" hint="The link in your emails becomes this URL plus ?ref=code." />
          <Field id="s-sburl" label="Supabase project URL" value={form.supabaseUrl} onChange={set('supabaseUrl')} placeholder="https://xxxx.supabase.co" />
          <Field
            id="s-sbkey"
            label="Supabase service key"
            secret
            value={form.supabaseKey}
            onChange={set('supabaseKey')}
            placeholder="Paste the service_role or secret key"
            hint="Used by n8n to save recipients and read view counts. It stays in this browser and goes only to your n8n, never to the portfolio. Leave empty if you set supabase_service_key in the n8n Config node."
          />
          <div className="row">
            <button className="btn sm" onClick={testDb} disabled={dbTest?.state === 'busy'}>Test tracking</button>
            <Result r={dbTest} />
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-h">
          <div>
            <h2 className="card-t">.env file</h2>
            <div className="card-s">Generated from the values above. The Supabase service key is left out on purpose.</div>
          </div>
          <div className="row">
            <button className="btn sm" onClick={copyEnv}>{copied ? <Check size={14} /> : <Copy size={14} />} Copy</button>
            <button className="btn sm" onClick={() => download('.env', envText, 'text/plain')}><Download size={14} /> Download .env</button>
          </div>
        </div>
        <div className="card-b">
          <pre className="codeblock mono" aria-label=".env preview">{envText}</pre>
          <div className="hint">
            Put this file in the project root (next to package.json). If your browser renames it to env, rename it back to .env. Restart npm run dev after replacing it.
          </div>
        </div>
      </section>

      <div className="row">
        <button className="btn primary" onClick={save}>Save settings</button>
        <button className="btn" onClick={reset}>Reset to .env defaults</button>
        {saved && <span className="hint" role="status">Saved.</span>}
      </div>
    </>
  )
}
