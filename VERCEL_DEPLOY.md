# Deploying LankaLife Vault Backend on Vercel (Neon Postgres)

This setup stores **only client-side AES-256-GCM encrypted vault envelopes** in PostgreSQL. Your master passphrase, recovery key, 2FA secret, diary, finances, and stocks are never sent in plaintext to the server.

## 1. Install the Database Driver

```bash
npm install @neondatabase/serverless
```

> `@vercel/postgres` is deprecated — this backend uses `@neondatabase/serverless`.

## 2. Create & Connect Neon Postgres on Vercel

1. Push your repo to GitHub and import it in **Vercel Dashboard** → **Add New Project**.
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
2. Go to your Vercel Project → **Storage** → **Browse Marketplace** → select **Neon Postgres** (Serverless Postgres).
   - Or via CLI:
     ```bash
     npm i -g vercel
     vercel login
     vercel link
     vercel integration add neon
     ```
3. Neon automatically adds `DATABASE_URL` to your Vercel project environment variables.

## 3. Apply the Database Schema (`db/schema.sql`)

1. Open your **Neon Dashboard** → **SQL Editor** (or use `psql "$DATABASE_URL"`).
2. Paste and run the entire contents of [`db/schema.sql`](./db/schema.sql).
3. This creates:
   - `vaults` — encrypted AES-256-GCM vault envelopes (`CHECK` constraints enforce `PBKDF2-SHA256`, `>= 600,000` iterations, max 5 MB).
   - `vault_backups` — append-only encrypted snapshots.
   - `vault_audit_events` — security audit log (stores salted/hashed IPs only).
   - `api_rate_limits` — durable rate limiting for `/api/vault`.
   - Row Level Security (`RLS`) enabled on all tables.

## 4. Set Required Environment Variables in Vercel

Generate a strong secret token locally:

```bash
openssl rand -hex 32
```

In **Vercel Dashboard** → **Settings** → **Environment Variables**, add:

| Name | Value | Required |
| --- | --- | --- |
| `DATABASE_URL` | Auto-provisioned by Neon | Yes |
| `VAULT_API_TOKEN` | Output of `openssl rand -hex 32` | Yes |
| `AUDIT_IP_SALT` | Another random string (`openssl rand -hex 16`) | Optional |

*(Do **not** prefix `VAULT_API_TOKEN` or `DATABASE_URL` with `VITE_` — that would expose them to the browser!)*

## 5. Deploy to Production

```bash
vercel --prod
```

*(Or push to `main` if connected to GitHub.)*

## 6. Verify the Backend

Visit:
```
https://<your-vercel-domain>/api/health
```

Expected response:
```json
{
  "status": "ok",
  "service": "lankalife-vault-api",
  "zeroKnowledge": true,
  "databaseConfigured": true,
  "authConfigured": true
}
```

## 7. Extra Layer (Recommended for Highest Security)

In **Vercel Dashboard** → **Settings** → **Deployment Protection**, enable **Vercel Authentication** so even the static login page and JS bundle cannot be viewed by unauthorized visitors.
