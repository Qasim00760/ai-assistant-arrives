-- AI Automation Agent: Supabase (Postgres) schema
-- Already applied to the Supabase project "ai-automation-agent".
-- Kept here as reference. Do NOT re-run on the live database.

-- One person = one row. Web and WhatsApp both map to the same user,
-- so conversation history follows the user, not the channel.
create table users (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  whatsapp_phone text unique,     -- digits only, e.g. 923001234567
  web_user_id uuid unique,        -- Supabase auth.users.id of the web login
  timezone text default 'Asia/Karachi'
);

-- People the user refers to by name ("schedule a meeting with Ahmed")
create table contacts (
  id serial primary key,
  user_id uuid references users(id),
  name text,
  email text,
  slack_user text
);

create table todos (
  id serial primary key,
  user_id uuid references users(id),
  title text,
  due_at timestamptz,
  status text default 'pending',  -- pending | done
  created_at timestamptz default now()
);

create table reminders (
  id serial primary key,
  user_id uuid references users(id),
  message text,
  next_run_at timestamptz,
  recurrence text,                -- null (one-time) | daily | weekly | weekdays
  channel text,                   -- web | whatsapp
  status text default 'active'    -- active | sent | cancelled
);

-- Mirror of Google Calendar events created by the agent (used for alerts and follow-ups)
create table meetings (
  id serial primary key,
  user_id uuid references users(id),
  google_event_id text,
  title text,
  start_at timestamptz,
  meet_link text,
  alert_sent boolean default false,
  status text default 'scheduled' -- scheduled | cancelled
);
alter table meetings add constraint meetings_event_unique unique (google_event_id);

-- Emails / Slack messages to be sent later ("email Ahmed tomorrow at 10 AM")
create table scheduled_actions (
  id serial primary key,
  user_id uuid references users(id),
  action_type text,               -- email | slack
  payload jsonb,                  -- {to, subject, body} or {channel, text}
  run_at timestamptz,
  status text default 'pending'   -- pending | done
);

-- Everything shown in the web chat: user messages, agent replies, reminders/alerts
create table messages (
  id serial primary key,
  user_id uuid references users(id),
  role text,                      -- user | assistant | reminder
  content text,
  channel text,                   -- web | whatsapp | test
  created_at timestamptz default now()
);

-- n8n's Postgres Chat Memory creates n8n_chat_histories automatically.
alter table n8n_chat_histories enable row level security;

-- RLS is enabled on all tables. n8n connects as the table owner and bypasses RLS.

-- Links the logged-in web user to their users row (matched by WhatsApp number),
-- or creates a new row. Called by the web app after sign-up.
create or replace function public.link_my_account(p_name text, p_phone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from users where web_user_id = auth.uid();
  if uid is not null then return uid; end if;

  update users set web_user_id = auth.uid(), name = coalesce(nullif(p_name, ''), name)
  where whatsapp_phone = p_phone and web_user_id is null
  returning id into uid;

  if uid is null then
    insert into users (name, whatsapp_phone, web_user_id, email)
    values (p_name, p_phone, auth.uid(), (select email from auth.users where id = auth.uid()))
    returning id into uid;
  end if;
  return uid;
end $$;
grant execute on function public.link_my_account(text, text) to authenticated;

-- Web users can read only their own data
create policy "own user row" on users for select to authenticated
  using (web_user_id = auth.uid());
create policy "own messages" on messages for select to authenticated
  using (user_id in (select id from users where web_user_id = auth.uid()));

-- Live updates in the web chat (new replies, reminders, meeting alerts)
alter publication supabase_realtime add table messages;
