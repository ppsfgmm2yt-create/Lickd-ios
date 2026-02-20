# MusicInvestor Setup

## Quick Start (Local Only)

```bash
npm install
npx expo start
```

The app works without a backend using local storage. Search requires either:
- **Supabase + Spotify proxy** (recommended), or
- **Spotify credentials** in `app.config.js` (client secret exposed — dev only)

## Full Setup (Supabase + Spotify Proxy)

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a project.
2. In **Settings → API**, copy:
   - Project URL → `EXPO_PUBLIC_SUPABASE_URL`
   - anon public key → `EXPO_PUBLIC_SUPABASE_ANON_KEY`

### 2. Run Schema & Migrations

In Supabase **SQL Editor**, run in order:
1. `supabase/migrations/001_schema.sql`
2. `supabase/migrations/002_market_engine.sql` (buy/sell, scarcity pricing)
3. `supabase/migrations/003_daily_drop_lifecycle.sql` (place call, resolve)
4. `supabase/migrations/004_price_model.sql` (performance + momentum, snapshots)
5. `supabase/migrations/005_price_ticker_cron.sql` (auto price snapshots every minute)

### 3. Deploy Edge Functions

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase secrets set SPOTIFY_CLIENT_ID=your_id SPOTIFY_CLIENT_SECRET=your_secret
npx supabase functions deploy spotify-proxy --no-verify-jwt
npx supabase functions deploy daily-drop
npx supabase functions deploy resolve-daily-drop
```

**Note:** `spotify-proxy` must be deployed with `--no-verify-jwt` (or use `config.toml` which sets this) so the app can call it. Otherwise search returns 401.

**Optional:** If you see "WARNING: Docker is not running" (harmless for cloud deploys), use the script to hide it:

```powershell
.\scripts\deploy-functions.ps1
```

### 4. Configure App (required for search)

1. Go to [Supabase API Settings](https://supabase.com/dashboard/project/jrgjdsolvoqcedzllwkg/settings/api)
2. Copy the **anon public** key
3. Create `.env` in the project root with:

```
EXPO_PUBLIC_SUPABASE_ANON_KEY=paste_your_key_here
```

4. Restart the app (`npm start`)

The project URL is already in app.config. Search uses the Spotify proxy when the anon key is set.

### 5. Daily Drop & Resolve Cron (optional)

Use external cron to:
1. **Create daily drop** (e.g. midnight):
   ```
   POST https://YOUR_PROJECT.supabase.co/functions/v1/daily-drop
   Authorization: Bearer YOUR_SERVICE_ROLE_KEY
   ```
2. **Resolve daily drop** (e.g. after reveal time):
   ```
   POST https://YOUR_PROJECT.supabase.co/functions/v1/resolve-daily-drop
   Authorization: Bearer YOUR_SERVICE_ROLE_KEY
   ```
3. **Price ticker** (every 60 seconds, snapshots asset prices for charts):
   - **Option A:** Enable `pg_cron` in Dashboard → Database → Extensions. Migration 005 schedules it automatically.
   - **Option B:** External cron:
     ```
     POST https://YOUR_PROJECT.supabase.co/functions/v1/price-ticker
     Authorization: Bearer YOUR_SERVICE_ROLE_KEY
     ```

### 6. Server-Side Buy/Sell (optional)

For transactional buy/sell with scarcity pricing, users must sign in with Supabase Auth. The app uses **local mode** (AsyncStorage) when no session exists. To enable server mode:
- Implement sign-in (email or anonymous auth)
- Assets from search are synced to Supabase when added

## Expo Go

The app runs in Expo Go. No custom native code required.
