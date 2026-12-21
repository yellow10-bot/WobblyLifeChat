-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

create table invites (
  code text primary key,
  created_at timestamptz not null default now(),
  used_by uuid references profiles(id) on delete set null,
  used_at timestamptz
);
alter table invites enable row level security;  -- no policies: only the server (service role) can touch it

create table chats (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table chat_members (
  chat_id uuid not null references chats(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table join_requests (
  chat_id uuid not null references chats(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references chats(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_chat_created on messages (chat_id, created_at);

-- Helpers (security definer so policies don't recurse)
create function is_member(c uuid) returns boolean
  language sql security definer stable set search_path = public as
  $$ select exists (select 1 from chat_members where chat_id = c and user_id = auth.uid()) $$;

create function is_owner(c uuid) returns boolean
  language sql security definer stable set search_path = public as
  $$ select exists (select 1 from chats where id = c and owner_id = auth.uid()) $$;

-- Row level security
alter table profiles      enable row level security;
alter table chats         enable row level security;
alter table chat_members  enable row level security;
alter table join_requests enable row level security;
alter table messages      enable row level security;

create policy "profiles readable" on profiles for select to authenticated using (true);

create policy "members see chat" on chats for select to authenticated using (is_member(id));
create policy "owner renames chat" on chats for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes chat" on chats for delete to authenticated using (owner_id = auth.uid());

create policy "members see members" on chat_members for select to authenticated using (is_member(chat_id));
create policy "owner removes or self leaves" on chat_members for delete to authenticated
  using ((is_owner(chat_id) and user_id <> auth.uid()) or user_id = auth.uid());

create policy "see requests" on join_requests for select to authenticated using (is_owner(chat_id) or user_id = auth.uid());
create policy "owner denies or self cancels" on join_requests for delete to authenticated using (is_owner(chat_id) or user_id = auth.uid());

create policy "members read messages" on messages for select to authenticated using (is_member(chat_id));
create policy "members post messages" on messages for insert to authenticated
  with check (user_id = auth.uid() and is_member(chat_id));

-- Actions (security definer RPCs)
create function create_chat(p_name text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into chats (name, owner_id) values (trim(p_name), auth.uid()) returning id into cid;
  insert into chat_members (chat_id, user_id) values (cid, auth.uid());
  return cid;
end $$;

create function add_member(p_chat uuid, p_username text) returns void
  language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not is_owner(p_chat) then raise exception 'Only the chat owner can add people'; end if;
  select id into uid from profiles where username = lower(trim(p_username));
  if uid is null then raise exception 'No user with that username'; end if;
  insert into chat_members (chat_id, user_id) values (p_chat, uid) on conflict do nothing;
  delete from join_requests where chat_id = p_chat and user_id = uid;
end $$;

create function request_join(p_chat uuid) returns text
  language plpgsql security definer set search_path = public as $$
declare cname text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select name into cname from chats where id = p_chat;
  if cname is null then raise exception 'Chat not found'; end if;
  if not is_member(p_chat) then
    insert into join_requests (chat_id, user_id) values (p_chat, auth.uid()) on conflict do nothing;
  end if;
  return cname;
end $$;

create function approve_request(p_chat uuid, p_user uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_chat) then raise exception 'Only the chat owner can approve'; end if;
  if not exists (select 1 from join_requests where chat_id = p_chat and user_id = p_user) then
    raise exception 'No such request';
  end if;
  insert into chat_members (chat_id, user_id) values (p_chat, p_user) on conflict do nothing;
  delete from join_requests where chat_id = p_chat and user_id = p_user;
end $$;

-- Only signed-in users may call the actions
revoke execute on function create_chat(text), add_member(uuid, text), request_join(uuid), approve_request(uuid, uuid) from public, anon;
grant  execute on function create_chat(text), add_member(uuid, text), request_join(uuid), approve_request(uuid, uuid) to authenticated;
revoke execute on function is_member(uuid), is_owner(uuid) from public, anon;
grant  execute on function is_member(uuid), is_owner(uuid) to authenticated;

-- Live updates
alter publication supabase_realtime add table messages, chat_members, join_requests;


-- Chat directory (added after first release)
alter table chats add column is_listed boolean not null default true;

create function list_chats() returns table(id uuid, name text, owner_username text, member_count bigint, status text)
  language sql security definer stable set search_path = public as $$
  select c.id, c.name, p.username,
    (select count(*) from chat_members m where m.chat_id = c.id),
    case
      when exists (select 1 from chat_members m where m.chat_id = c.id and m.user_id = auth.uid()) then 'member'
      when exists (select 1 from join_requests r where r.chat_id = c.id and r.user_id = auth.uid()) then 'requested'
      else 'none'
    end
  from chats c join profiles p on p.id = c.owner_id
  where auth.uid() is not null
    and (c.is_listed or exists (select 1 from chat_members m where m.chat_id = c.id and m.user_id = auth.uid()))
  order by c.created_at desc
$$;

create function set_chat_listed(p_chat uuid, p_listed boolean) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_chat) then raise exception 'Only the chat owner can change this'; end if;
  update chats set is_listed = p_listed where id = p_chat;
end $$;

revoke execute on function list_chats(), set_chat_listed(uuid, boolean) from public, anon;
grant execute on function list_chats(), set_chat_listed(uuid, boolean) to authenticated;

-- Admin role (added after first release). To make someone an admin, run in the SQL editor:
--   update profiles set is_admin = true where username = 'their_username';
alter table profiles add column is_admin boolean not null default false;

create function is_admin() returns boolean
  language sql security definer stable set search_path = public as
  $$ select coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false) $$;

create or replace function is_member(c uuid) returns boolean
  language sql security definer stable set search_path = public as
  $$ select is_admin() or exists (select 1 from chat_members where chat_id = c and user_id = auth.uid()) $$;

create or replace function list_chats() returns table(id uuid, name text, owner_username text, member_count bigint, status text)
  language sql security definer stable set search_path = public as $$
  select c.id, c.name, p.username,
    (select count(*) from chat_members m where m.chat_id = c.id),
    case
      when is_admin() then 'member'
      when exists (select 1 from chat_members m where m.chat_id = c.id and m.user_id = auth.uid()) then 'member'
      when exists (select 1 from join_requests r where r.chat_id = c.id and r.user_id = auth.uid()) then 'requested'
      else 'none'
    end
  from chats c join profiles p on p.id = c.owner_id
  where auth.uid() is not null
    and (is_admin() or c.is_listed or exists (select 1 from chat_members m where m.chat_id = c.id and m.user_id = auth.uid()))
  order by c.created_at desc
$$;

revoke execute on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated;

-- Display names + admin delete (added after first release)
alter table profiles add column display_name text;
alter table profiles add constraint display_name_matches_username
  check (display_name is null or (lower(display_name) = username and display_name ~ '^[A-Za-z0-9_]{3,20}$'));
update profiles set display_name = username where display_name is null;
alter policy "owner deletes chat" on chats using (owner_id = auth.uid() or is_admin());
-- (list_chats now returns coalesce(p.display_name, p.username) as owner_username)

-- ---- Pictures in chats (applied as migration "chat_images"; additive, keeps all data) ----
alter table messages add column if not exists image_path text;
alter table messages drop constraint if exists messages_body_check;
alter table messages add constraint messages_body_check
  check (char_length(body) <= 2000 and (char_length(body) >= 1 or image_path is not null));
alter table messages add constraint messages_image_path_check
  check (image_path is null or image_path like chat_id::text || '/%');
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
-- Files live at <chat_id>/<uuid>.<ext>; only members (and admins) can read/upload, owners/admins can delete.
create policy "members read chat images" on storage.objects for select to authenticated
  using (bucket_id = 'chat-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         then public.is_member(((storage.foldername(name))[1])::uuid) else false end);
create policy "members upload chat images" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         then public.is_member(((storage.foldername(name))[1])::uuid) else false end);
create policy "owners and admins delete chat images" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         then (public.is_owner(((storage.foldername(name))[1])::uuid) or public.is_admin()) else false end);

-- ---- Rename chats (migration "rename_chat"): owner or admin ----
create or replace function public.rename_chat(p_chat uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(p_name);
begin
  if not (is_owner(p_chat) or is_admin()) then raise exception 'Only the chat owner or an admin can rename this chat'; end if;
  if char_length(n) < 1 or char_length(n) > 60 then raise exception 'Chat name must be 1-60 characters'; end if;
  update chats set name = n where id = p_chat;
end $$;
revoke all on function public.rename_chat(uuid, text) from public, anon;
grant execute on function public.rename_chat(uuid, text) to authenticated;

-- Emoji reactions (added later; additive)
create table if not exists message_reactions (
  message_id bigint not null references messages(id) on delete cascade,
  chat_id uuid not null references chats(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists message_reactions_chat on message_reactions (chat_id);
alter table message_reactions enable row level security;
create policy "members see reactions" on message_reactions for select to authenticated using (is_member(chat_id));
create policy "members react" on message_reactions for insert to authenticated
  with check (user_id = auth.uid() and is_member(chat_id)
    and exists (select 1 from messages m where m.id = message_id and m.chat_id = message_reactions.chat_id));
create policy "remove own reaction" on message_reactions for delete to authenticated using (user_id = auth.uid());
alter publication supabase_realtime add table message_reactions;

-- Profile editing (added later)
alter table profiles drop constraint if exists display_name_matches_username;
alter table profiles add constraint display_name_length check (display_name is null or char_length(btrim(display_name)) between 1 and 24);
alter table profiles add column if not exists wobbly text
  check (wobbly is null or wobbly in ('yellow','red','green','blue','purple','pink','orange','teal'));
create or replace function update_my_profile(p_display text, p_wobbly text) returns void
  language plpgsql security definer set search_path = public as $$
declare d text := btrim(coalesce(p_display, ''));
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if char_length(d) < 1 or char_length(d) > 24 then raise exception 'Name must be 1 to 24 characters'; end if;
  if p_wobbly is not null and p_wobbly not in ('yellow','red','green','blue','purple','pink','orange','teal') then
    raise exception 'Pick one of the Wobbly colours';
  end if;
  update profiles set display_name = d, wobbly = p_wobbly where id = auth.uid();
end $$;
revoke all on function update_my_profile(text, text) from public, anon;
grant execute on function update_my_profile(text, text) to authenticated;


-- ---- Secret chat (migration "secret_chat") ----
-- One hidden chat, owned by the admin, reached by typing Santa's code. At most secret_cap() (10) people can get in that way.
alter table public.chats add column if not exists is_secret boolean not null default false;
create unique index if not exists one_secret_chat on public.chats ((true)) where is_secret;
create table if not exists public.secret_claims (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.secret_claims enable row level security;   -- no policies: only the server (service role) can touch it
revoke all on public.secret_claims from anon, authenticated;
-- nobody but the server may flip the flag on a chat
create or replace function public.guard_secret_flag() returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_secret is distinct from old.is_secret and current_user in ('anon', 'authenticated') then raise exception 'Not allowed'; end if;
  return new;
end $$;
create trigger guard_secret_flag before update of is_secret on public.chats for each row execute function public.guard_secret_flag();
-- (the migration also inserted the chat "🤫 Secret Chat", is_listed = false, is_secret = true, owner = the admin, with the admin as its member)
create or replace function public.secret_cap() returns int language sql immutable set search_path = public as $$ select 10 $$;
-- Called by the server (service role) after it has checked the code. Returns {status: joined | already | used | full, chat_id}.
create or replace function public.redeem_secret_code(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid; n int;
begin
  select id into cid from chats where is_secret limit 1;
  if cid is null then raise exception 'The secret chat is missing'; end if;
  perform pg_advisory_xact_lock(7731001);
  if exists (select 1 from chat_members where chat_id = cid and user_id = p_user) then return jsonb_build_object('status', 'already', 'chat_id', cid); end if;
  if exists (select 1 from secret_claims where user_id = p_user) then return jsonb_build_object('status', 'used'); end if;
  select count(*) into n from secret_claims;
  if n >= secret_cap() then return jsonb_build_object('status', 'full'); end if;
  insert into secret_claims (user_id) values (p_user);
  insert into chat_members (chat_id, user_id) values (cid, p_user) on conflict do nothing;
  return jsonb_build_object('status', 'joined', 'chat_id', cid);
end $$;
revoke all on function public.redeem_secret_code(uuid) from public, anon, authenticated;
grant execute on function public.redeem_secret_code(uuid) to service_role;
-- How many spots are taken (admins only)
create or replace function public.secret_spots() returns jsonb
language sql security definer stable set search_path = public as $$
  select case when is_admin() then jsonb_build_object('used', (select count(*) from secret_claims), 'max', secret_cap()) else null end
$$;
revoke all on function public.secret_spots() from public, anon;
grant execute on function public.secret_spots() to authenticated;
-- request_join ignores the secret chat ("Chat not found"); set_chat_listed refuses to list it ("The secret chat always stays hidden")
