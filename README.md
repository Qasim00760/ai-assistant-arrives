# AI Automation Agent

A personal assistant you talk to in plain language. It manages todos, sets reminders, books Google Calendar meetings with Google Meet links, and sends emails and Slack messages, all from one web chat backed by n8n workflows.

## Live Demo

https://kindly-ai-start.lovable.app/

## Tech Stack

| Part | Tool | Why |
|---|---|---|
| Automation and AI agent | n8n (self hosted on Hostinger) | All logic lives in visual workflows. Self hosting removes the monthly run limit, so the scheduler can check every minute. |
| AI model | Google Gemini | Understands mixed English and Urdu messages and decides which tool to call. |
| Database | Supabase (PostgreSQL) | Stores users, contacts, todos, reminders, meetings, scheduled messages and chat history. Also handles login and live updates. |
| Web chat | React, TanStack Start, Tailwind CSS | Login, onboarding and chat screen. Built in Lovable and synced to this repository. |
| Calendar and Meet | Google Calendar API | Creates, moves and cancels events with Meet links and sends invitations. |
| Email | Gmail API | Sends emails from the connected Gmail account. |
| Slack | Slack app (bot) | Posts to channels. |

## Getting Started

```sh
git clone https://github.com/Qasim00760/ai-assistant-arrives.git
cd ai-assistant-arrives
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

The chat needs the n8n side too:

1. Run the SQL in `docs/schema.sql` in your Supabase project.
2. In n8n, import `docs/n8n/Main Agent.json` and `docs/n8n/Scheduler.json`.
3. Connect the n8n credentials: Supabase (Postgres), Google Gemini, Google Calendar, Gmail and Slack.
4. Set the header auth key on the Main Agent webhook and put the same value in `N8N_API_KEY`.
5. Set the webhook URL in `src/config.ts` to your n8n Main Agent webhook.

## Environment Variables

| Name | Where it is used | Value |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser | Supabase publishable (anon) key |
| `VITE_SUPABASE_PROJECT_ID` | Browser | Supabase project id |
| `SUPABASE_URL` | Server functions | Same as `VITE_SUPABASE_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | Server functions | Same as `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `SUPABASE_PROJECT_ID` | Server functions | Same as `VITE_SUPABASE_PROJECT_ID` |
| `N8N_API_KEY` | Server functions only | Key that the n8n webhook checks in the `x-api-key` header |

See `.env.example`. The n8n key is a server secret and is never sent to the browser.

## Screenshots

Chat: the assistant books a Google Calendar meeting with a Meet link, emails the attendee, then cancels the meeting on a follow up message. Email addresses and the Meet link are blurred.

![Chat](docs/screenshots/chat.png)

Sign in page:

![Sign in](docs/screenshots/sign-in.png)

## Features

| Area | Example message | What happens |
|---|---|---|
| **Todos** | "Add todo: submit report by Friday 5 PM" | Saves the todo with its due time. It can also list, update and mark todos done. |
| **Reminders** | "Remind me to call the client every Monday at 9 AM" | Creates a recurring reminder. At 9 AM each Monday it appears in the chat. One time reminders work the same way. |
| **Meetings** | "Schedule a meeting with Ahmed tomorrow at 3 PM" | Creates the event on Google Calendar with a Google Meet link and sends Ahmed the invitation. |
| **Follow ups** | "Move it to 4 PM instead" | Understands "it" from the conversation and moves the same meeting. Attendees get an update email. |
| **Meeting alerts** | (automatic) | 15 minutes before a meeting, an alert with the Meet link appears in the chat, on top of Google Calendar's own notifications. |
| **Email** | "Send Ahmed an email tomorrow at 10 AM saying the report is ready" | Writes the email and sends it at 10 AM the next day through Gmail. |
| **Slack** | "Send this to the development channel: deployment done" | Posts the message to #development. Can also be scheduled for later. |

Every action is confirmed back in the chat.

### It asks instead of guessing
If something needed is missing, the assistant asks for it in the same conversation:

> **User:** Schedule a meeting with Ahmed
> **Assistant:** What date and time should I schedule it for, and what is the meeting about?

It also looks up people by name. "Ahmed" is matched to his email from the user's contact list, so the user never has to type email addresses.

---

## How it works

```
                      ┌──────────────────────────────────────────────┐
  User types in   ──► │  n8n "Main Agent" workflow                    │
  the web chat        │                                               │
                      │  1. Identify the user                         │
                      │  2. AI agent reads the message + past chat    │
                      │  3. Missing detail?  → ask the user           │
                      │  4. Otherwise choose and run the right tool:  │
                      │     todo · reminder · calendar · email · slack│
                      │  5. Save the conversation, reply to the user  │
                      └──────────────────────────────────────────────┘

                      ┌──────────────────────────────────────────────┐
  Every minute    ──► │  n8n "Scheduler" workflow                     │
                      │  • sends reminders that are due               │
                      │  • sends meeting alerts (15 min before)       │
                      │  • sends emails / Slack messages scheduled    │
                      │    for this time, then confirms in the chat   │
                      └──────────────────────────────────────────────┘
```

1. The user sends a message from the web chat.
2. The message reaches one n8n workflow.
3. An AI agent (Google Gemini) works out what the user wants: a todo, reminder, meeting, email or Slack message, and pulls out the time, task and people involved.
4. If something is missing, it asks.
5. It runs the action through the right tool.
6. It confirms what it did, in the same chat.
7. It remembers the conversation, so follow ups like "move it to 4 PM" work.
8. A separate scheduled workflow delivers reminders, meeting alerts and scheduled messages when they fall due. New items appear in the chat instantly, without refreshing.

---

## Design decisions

**Conversation history belongs to the user, not the screen.** Every message is stored against the user's account. This is what lets "move it to 4 PM" work, and it is also what will let a user start a request on the web and finish it on WhatsApp once WhatsApp is added.

**Nothing is sent "now" when the user asked for "later".** Future emails and Slack messages are queued and sent by the scheduler at the requested time, then confirmed in the chat.

**Secrets stay on the server.** The key that protects the n8n workflow is stored as a server side secret. The browser never sees it, and it is not in this repository. The server also checks that the user is logged in and uses the logged in identity, so one user cannot read or act as another.

**Each user sees only their own data.** Database row level security restricts every web user to their own messages.

**Recurring reminders reschedule themselves.** After a daily, weekly or weekday reminder fires, its next time is calculated automatically.

---

## Brief vs delivered

| Requirement from the project brief | Status |
|---|---|
| Natural language control from a web chat | Done |
| Todos: create, update, complete, list | Done |
| One time and recurring reminders, delivered when due | Done |
| Google Calendar events: create, reschedule, cancel | Done |
| Automatic Google Meet link in every meeting | Done |
| Invitations to every participant | Done |
| Reminder to the user before a meeting | Done |
| Send email on instruction (now or at a set time) | Done |
| Post to Slack channels on instruction | Done |
| Ask for missing details instead of guessing | Done |
| Understand follow ups from conversation context | Done |
| Confirmation for every action | Done |
| History tied to the user, not the channel | Done |
| WhatsApp channel (Meta Cloud API) | On hold, see below |

---

## Not done yet, and why

**WhatsApp.** Meta requires business verification (company documents) before a WhatsApp Business number can be used. The decision was to launch on web chat first. The system is already built for it: users have a WhatsApp number on their account, history is shared across channels, and the message pipeline has a single entry point. Adding WhatsApp means connecting the verified number to the existing workflow; nothing else changes.

**Known limits**
- Google shows an "unverified app" warning when connecting a Google account. This is normal for internal tools and only matters if more than 100 people sign in with Google; Google's app verification removes it.
- One timezone (Asia/Karachi) is used for all users.
- Contacts (for name to email lookup) are currently added in the database directly.

---

## Demo script (5 minutes)

1. Log in to the web chat.
2. `Remind me to call the client every Monday at 9 AM`
3. `Schedule a meeting with Ahmed`, the assistant asks for the time, then `Tomorrow at 3 PM`
4. Open Google Calendar: the event is there with a Meet link, and Ahmed has the invitation.
5. `Move it to 4 PM instead`: the same event moves.
6. `Send Ahmed an email in 2 minutes saying the report is ready`: two minutes later the email arrives and a confirmation appears in the chat.
7. `Send this to the development channel: deployment done`: the message appears in Slack.
8. `Show my todos`

---

## Repository contents

| Path | What it is |
|---|---|
| `src/` | Web chat app (login, onboarding, chat screen, server function that calls n8n) |
| `docs/PROJECT.md` | Technical reference: architecture, webhook format, tool list |
| `docs/schema.sql` | Database tables, access rules and helper function |
| `docs/n8n/` | Exports of the two n8n workflows (no secrets inside) |
| `.env.example` | Environment variable names, no values |
