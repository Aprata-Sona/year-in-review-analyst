# Connecting Supabase to Your Backend

All database files are set up strictly on the **server side** (nothing about Supabase is shown on the frontend).

## Files Created
- `supabase/schema.sql` — Complete PostgreSQL schema (`profiles`, `entries`, `analyses`, `chat_messages`, `plans`, `stories`, `user_preferences`) with Row Level Security (`auth.uid() = user_id`) and triggers.
- `server/supabase.ts` — Lazy server-only Supabase client helper and `requireSupabaseUser` JWT verification middleware.
- `server/dbRoutes.ts` — Protected Express routes mounted at `/api/db`:
  - Auth: `POST /api/db/auth/signup`, `POST /api/db/auth/login`, `GET /api/db/auth/me`
  - Workspace: `GET /api/db/workspace`
  - Entries: `GET /api/db/entries`, `POST /api/db/entries`, `PATCH /api/db/entries/:entryCode`, `POST /api/db/entries/mark-private`, `DELETE /api/db/entries/:entryCode`, `DELETE /api/db/entries`
  - Data: `PUT /api/db/analysis`, `POST /api/db/chat`, `PUT /api/db/plan`, `PUT /api/db/story`, `PUT /api/db/preferences`
- `server.ts` — Mounts `dbRouter` at `/api/db`.
- `.env.example` — Lists the required environment variables.

## Step-by-Step Setup

### 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and sign in.
2. Click **New Project**, choose your organization, name the project, set a strong database password, pick the closest region, and click **Create new project**.

### 2. Run the Database Schema
1. Inside your Supabase project, open **SQL Editor** from the left menu.
2. Click **New query**.
3. Open `supabase/schema.sql` from this project, copy its full contents, paste into the editor, and click **Run**.
4. Open **Table Editor** to confirm these tables were created:
   `profiles`, `entries`, `analyses`, `chat_messages`, `plans`, `stories`, `user_preferences`.

### 3. Copy Your Supabase Keys
1. Go to **Project Settings** (gear icon) -> **API** (or **Data API** / **API Keys**).
2. Copy these three values:
   - **Project URL** -> `SUPABASE_URL`
   - **anon / public** key -> `SUPABASE_ANON_KEY`
   - **service_role / secret** key -> `SUPABASE_SERVICE_ROLE_KEY`

> Keep `SUPABASE_SERVICE_ROLE_KEY` strictly on the server. Never put it in frontend code or prefix any Supabase key with `VITE_`.

### 4. Add the Secrets to AI Studio
1. Open **Settings > Secrets** in AI Studio.
2. Add each secret with the exact name:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. If running locally outside AI Studio, copy `.env.example` to `.env` and fill in those three values.

### 5. Restart / Verify the Server
Restart the app so the server picks up the new secrets. Every `/api/db/*` endpoint connects lazily on the first request and verifies the caller's `Authorization: Bearer <accessToken>` JWT before reading or writing data.

### 6. Authentication Notes
- In **Supabase Dashboard -> Authentication -> Providers -> Email**, confirm **Email** is enabled.
- During testing, if you want immediate login right after signup without waiting for email confirmation, temporarily disable **Confirm email** under **Authentication -> Sign In / Providers -> Email** (turn it back on for production).
