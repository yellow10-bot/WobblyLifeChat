# Chat — accounts, invite-only sign-up, your own chats, voice calls

- **Invite-only accounts.** The owner (you) creates sign-up links; each works once.
- **Anyone with an account can create chats.** The chat owner adds people by username or approves join requests (people open the chat's share link and click *Request to join*).
- **Saved text chat** with live updates, plus a **voice call** per chat (members only).

Stack: Next.js on Vercel · Supabase (accounts, database, realtime) · LiveKit (audio).

## Setup

### 1. Supabase (free)
1. Create a project at https://supabase.com.
2. **SQL Editor → New query →** paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Sign In / Providers → Email:** turn **OFF "Allow new users to sign up"**. (Required — otherwise anyone could bypass the invite codes. The app creates accounts on the server instead.) Leave "Confirm email" as you like; invited accounts are auto-confirmed.
4. **Project Settings → API:** copy the Project URL, the `anon`/publishable key, and the `service_role` key (keep this one secret).

### 2. LiveKit (free)
https://cloud.livekit.io → create project → Settings → Keys → copy URL, API key, API secret.

### 3. Run locally
```bash
cp .env.example .env.local   # fill in everything; NEXT_PUBLIC_ADMIN_EMAIL = your email
npm install
npm run dev
```
Sign up with your admin email (no code needed). Then on **Your chats** use **Create sign-up link** and send it to a friend.

### 4. Publish
```bash
git init && git add . && git commit -m "init"
gh repo create my-chat --private --source=. --push
```
Import the repo at https://vercel.com/new and add the same variables from `.env.example` (including `SUPABASE_SERVICE_ROLE_KEY` — never prefix it with `NEXT_PUBLIC_`). Deploy.

## Security model
- Row Level Security: only chat members can read or post messages; only the owner can add/remove members or approve requests.
- Invite codes live in a table no browser can read; the server checks and burns them.
- Voice tokens are only issued to members of that chat (`/api/livekit-token`).

## Known limits
- Removing someone from a chat stops text immediately, but if they're already in the voice call they can stay until their 1-hour voice token expires.
- No password reset / email flows yet (accounts are created without email confirmation). Change a password from the Supabase dashboard if needed.
- Free-tier limits apply on both Supabase and LiveKit.
