# AI Automation Agent

A personal assistant that users control in plain language from a **web chat** (this Lovable app) or **WhatsApp**. It manages todos, one-time and recurring reminders, Google Calendar meetings with Google Meet links, emails, and Slack messages. All automation runs in **n8n**; data lives in **Supabase**.

## Architecture

```
Web chat (Lovable) ──POST──┐
                           ├──► n8n "Main Agent" workflow ──► AI agent + tools ──► reply
WhatsApp (Meta Cloud API) ─┘                    │
                                                └── saves user + assistant rows in "messages"

n8n "Scheduler" workflow (every minute)
  ├── due reminders        ──► inserts a "reminder" row in "messages"
  ├── meeting alerts (15 min before) ──► inserts a "reminder" row in "messages"
  └── scheduled email/slack ──► sends it, then inserts a confirmation row in "messages"
```

- Supabase schema: [schema.sql](schema.sql) (already applied, do not re-run)
- n8n workflow exports: [n8n/Main Agent.json](n8n/Main%20Agent.json), [n8n/Scheduler.json](n8n/Scheduler.json)

**Key rule:** history belongs to the **user**, not the channel. A user who links their WhatsApp number on the web sees one shared history.

## What the web app must do

The web app is only the chat UI. It never talks to Google, Gmail or Slack directly; n8n does all of that.

### 1. Auth
Supabase email + password auth, using the existing Supabase project. Do not create new tables.

### 2. Onboarding (first login only)
Ask for full name and WhatsApp number (digits only, e.g. `923001234567`, no `+` or leading `0`), then call:

```ts
await supabase.rpc('link_my_account', { p_name: name, p_phone: phone })
```

Skip onboarding if `users` already has a row where `web_user_id = auth.uid()`.

### 3. Chat page
- My user row: `select id from users where web_user_id = auth.uid()`
- History: `select * from messages where user_id = <my id> order by created_at asc`
- Live updates: Supabase Realtime `INSERT` on `messages`, filter `user_id=eq.<my id>`
- Roles and styling:
  - `user`: right-aligned bubble
  - `assistant`: left-aligned bubble, render markdown (bold, lists, clickable links such as Google Meet links)
  - `reminder`: highlighted card with a bell icon (reminders, meeting alerts, "scheduled email sent" confirmations)

### 4. Sending a message
Show the text immediately as a pending bubble plus a typing indicator, then call the server function `sendToAgent` (src/lib/agent.functions.ts). It checks the login, reads the key from the N8N_API_KEY secret, and calls the n8n webhook:

```
POST https://n8n.srv1037863.hstgr.cloud/webhook/agent
Headers:
  Content-Type: application/json
  x-api-key: <N8N_API_KEY>        (value is given separately, never commit it)
Body:
  { "web_user_id": "<supabase auth user id>", "message": "<text>" }
Response:
  { "output": "<agent reply>", "reply": "<agent reply>" }
```

n8n saves both the user message and the reply into `messages`, so they also arrive through Realtime. Remove the pending bubble when the real rows arrive, so nothing shows twice. On a failed request, show an error toast.

The agent can take 5–20 seconds when it calls several tools; keep the typing indicator until the reply arrives.

## n8n Main Agent: tools the agent can call

| Tool | Does |
|---|---|
| create_todo, list_todos, update_todo | Todos in Supabase |
| create_reminder, list_reminders, cancel_reminder | One-time / recurring reminders |
| lookup_contact | Name → email from `contacts` |
| create_meeting, reschedule_meeting, cancel_meeting | Google Calendar API (Meet link, invites with sendUpdates=all) |
| list_meetings, save_meeting | Mirror of meetings in Supabase |
| send_email | Gmail, sends now |
| send_slack | Slack chat.postMessage, posts now |
| schedule_action | Email / Slack at a future time |

Model: Google Gemini. Memory: Postgres Chat Memory keyed by `users.id`. Timezone: Asia/Karachi.

## Status

| Part | Status |
|---|---|
| Supabase schema | Done |
| Agent, memory, todos, reminders | Done |
| Meetings (Calendar + Meet + alerts) | Done |
| Email + Slack (now and scheduled) | Done |
| n8n webhook for web chat | Done |
| Web chat UI (Lovable) | Done |
| WhatsApp (Meta Cloud API) | On hold: needs Meta business verification |
