# E11 - Email Automation

A local web UI (React + Vite, Geist font, black and white) for your n8n resume-email workflow.

```
Browser (localhost:5173)  ->  Vite proxy  ->  n8n webhook /webhook/e11  ->  SMTP (Gmail)
                                                        |-> sent_log.csv, stop.flag, resume/resume.pdf
```

The UI sends one request to n8n: `{ action: "send" | "stop" | "status" | "tracking" }`. n8n does the sending, the pauses and the logging. Closing the browser tab does not stop a run.

## Pages

A menu on the left (closable with the panel button; it remembers your choice) switches between:

- **Send**: upload contacts, write the message, run.
- **Tracking**: who opened your portfolio link and how many times (read from Supabase through n8n).
- **Settings**: n8n URL and token, portfolio URL, Supabase details, and a generated `.env` you can download.

## Link tracking

Put `{ref_link}` in the message. For every recipient, n8n creates a row in Supabase (`outreach_recipients`) with a random 6-character code, and swaps `{ref_link}` for `https://your-portfolio/?ref=<code>`. Your portfolio counts each visit (once per browser session) and the Tracking page shows it.

```
UI Settings --(portfolio URL, Supabase URL + service key)--> n8n  (only on send / tracking calls)
n8n  --service key-->  Supabase table outreach_recipients  <--track_view(code)--  portfolio (anon key)
```

Setup:
1. Run the portfolio migration in Supabase (the `outreach_tracking.sql` from OUTREACH_TRACKING.md).
2. Open **Settings**, fill Portfolio URL, Supabase URL and Supabase service key, press **Save settings**, then **Test tracking**.
   (Alternative: put the same three values in the n8n **Config** node as `portfolio_url`, `supabase_url`, `supabase_service_key`. Values from Settings win over the Config node.)
3. Re-import `e11-workflow.json` in n8n and Publish it.
4. In the Send page add `{ref_link}` to the body (use the chip) and send.

Notes:
- The service key stays in this browser and in n8n. Never put it in the portfolio repo or in a `VITE_` variable.
- Tracking is only used when the message contains `{ref_link}`. Without it, emails go out exactly as before.
- If Supabase fails for a contact, the run stops before that email is sent. Check n8n -> Executions.
- Someone who is emailed twice at the same address keeps the same code.

## Setup (Windows, Command Prompt)

### 1. Check Node
```
node -v
```
Needs 20.19 or newer (or 22.12+). n8n 2.x already needs this.

### 2. Put the project in a folder
Unzip `e11.zip` to `C:\Users\lenovo\e11`. You should have `C:\Users\lenovo\e11\e11-ui\package.json`.

### 3. Configure the local environment
From the project folder, create your local environment file:
```
copy .env.example .env
```
Edit `.env` if needed. It is ignored by Git; commit `.env.example` only. Variables prefixed with `VITE_` are included in browser code and are visible to users, so `VITE_E11_TOKEN` is not a production secret. Keep this UI local/private when using real credentials. Never put the Supabase service key in a `VITE_` variable or commit it.

### 4. Files n8n needs (in `C:\Users\lenovo\.n8n-files`)
```
C:\Users\lenovo\.n8n-files\resume\resume.pdf
C:\Users\lenovo\.n8n-files\sent_log.csv
```
`sent_log.csv` must start with this header line (keep your existing one):
```
email,first_name,company,sent_at
```
Create it if missing:
```
if not exist C:\Users\lenovo\.n8n-files\sent_log.csv echo email,first_name,company,sent_at> C:\Users\lenovo\.n8n-files\sent_log.csv
```

### 5. Start n8n (bound to this PC only)
```
set N8N_LISTEN_ADDRESS=127.0.0.1
npx n8n
```
Leave this window open.

### 6. Import the workflow
1. Open http://localhost:5678 and sign in if prompted.
2. Workflows -> menu (top right) -> **Import from file** -> pick `e11-workflow.json`
3. Open the **Config** node. Check `base_dir` = `C:/Users/lenovo/.n8n-files` and `sender_email`. Leave `api_token` alone.
4. Open the **Send Email** node. The credential should already say "SMTP account". If it shows empty, select it from the dropdown.
5. Save the workflow, then click **Publish** (older n8n versions: switch the **Active** toggle on). Confirm the workflow shows as published/active before testing. The production webhook only exists while the workflow is published.

### 7. Start the UI
Open a second Command Prompt:
```
cd C:\Users\lenovo\e11\e11-ui
npm install
npm run dev
```
Open http://localhost:5173. The pill at the top right should say **n8n connected**.

### 8. Use it
1. Upload a CSV (`first_name,last_name,email`). Invalid and duplicate emails are marked Skipped.
2. Edit subject and body. `{first_name}`, `{last_name}`, `{company}` are filled per contact. Click Preview to check.
3. Set "Emails this run" (default 40) and the pause range (default 20 to 45 s, max 60).
4. **First time: test with 2 or 3 of your own addresses.** Then send the real list.
5. Press **Send**, confirm, watch the progress bar. **Stop** ends the run after the current pause.
6. Anyone in the sent log is never emailed again. Export the log from the Sent log card.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Pill says "n8n offline", message mentions localhost:5678 | n8n not running | Start n8n (step 4) |
| "Webhook not found" or "webhook is not registered" | Workflow not published, or the workflow was changed after publishing | Open the E11 workflow, click Publish (or activate it), then reload the UI |
| "Token mismatch" | UI token and Config node disagree | Make the API token in **Settings** (or `VITE_E11_TOKEN` in `.env`) equal `api_token` in the n8n Config node |
| Tracking page: "Tracking is not set up yet" | Supabase URL, service key or portfolio URL empty | Fill them in Settings or in the n8n Config node |
| Tracking page: "Tracking table not found" | Migration not run | Run `outreach_tracking.sql` in the Supabase SQL editor |
| Send says "message contains {ref_link} but ... not set" | Same as above | Fill the missing items in Settings |
| Views stay 0 | Portfolio not deployed with tracking, or you opened the link in the same tab twice | Open the link in a new private window and check the Tracking page |
| Progress stuck, "No progress for a while" | An n8n node failed | n8n -> Executions -> open the red run. SMTP login (App Password) is the usual cause |
| "The file is not accessible" in n8n | Folder not allowed | Keep `base_dir` at `C:/Users/lenovo/.n8n-files`, or set `N8N_RESTRICT_FILE_ACCESS_TO` to your folder before starting n8n |
| Contacts list empty after reload | Browser storage cleared | Upload the CSV again. The sent log lives in n8n, not the browser |

## Notes
- Change the token: set the same new value in Settings (or `VITE_E11_TOKEN` in `.env`) and in `api_token` in the Config node.
- Settings are stored in this browser (localStorage). A browser cannot write your `.env`, so Settings has a **Download .env** button. The Supabase service key is never written to it.
- Changing the n8n URL in Settings applies immediately. Changing `N8N_URL` in `.env` needs a restart of `npm run dev`.
- `.env` is now in `.gitignore`. If you already committed it, rotate the token.
- Production build: `npm run build` then `npm run preview` (same port, same proxy).
- n8n has to stay running and the PC awake for the whole run.
- Your old "Send Resume Emails" workflow is untouched and can stay as it is.
