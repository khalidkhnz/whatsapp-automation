# Wavora — WhatsApp Marketing Automation

Run WhatsApp marketing campaigns on the official **Meta WhatsApp Business Platform
(Cloud API)** with live cost estimates, the 24-hour free-reply window, consent
handling, scheduled bulk sends, an inbox, and rule-based automated replies.

Built with the **T3 stack**: Next.js (App Router) · tRPC · Drizzle ORM ·
PostgreSQL · **better-auth** · Tailwind + shadcn/ui.

## Features

- **Auth** — email/password via better-auth.
- **Contacts** — CRUD, CSV import, E.164 validation, lists/segments, consent
  (opt-in / opt-out) with automatic STOP handling.
- **Templates** — build header/body/footer templates with `{{n}}` variables;
  submit for Meta approval (auto-approved in simulate mode).
- **Campaigns** — pick a template + audience, see a **live cost estimate**
  broken down by country, then send now, schedule, or save as a draft.
- **Cost & window** — per country/category pricing table; every contact shows a
  🟢 free-window / 🔴 template-only badge.
- **Inbox** — conversation threads with window-aware composing (free-form text
  inside the 24h window, approved templates outside it).
- **Automations** — welcome / keyword / away / default auto-reply rules.
- **Sending** — throttled queue drained by a Vercel Cron worker (`jobs` table).
- **Webhooks** — Meta verification, inbound messages, and delivery statuses.

## Getting started

```bash
pnpm install
cp .env.example .env    # then fill in the values (see below)
pnpm db:push            # push the Drizzle schema to Postgres
pnpm dev
```

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `BETTER_AUTH_SECRET` | Session signing secret (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | App base URL (e.g. `http://localhost:3000`) |
| `ENCRYPTION_KEY` | Key to encrypt WABA tokens at rest |
| `CRON_SECRET` | Bearer secret required by the cron worker |
| `WHATSAPP_API_VERSION` | Meta Graph API version (e.g. `v21.0`) |
| `WHATSAPP_SIMULATE` | `true` to simulate sends without a live WABA |

> **Simulate mode** (`WHATSAPP_SIMULATE=true`) lets you run the entire app end
> to end without a Meta account — messages get fake IDs and costs are still
> estimated. Set it to `false` and connect a WABA in **Settings** to send for
> real.

## Deploy (Vercel)

1. Create a Postgres database (Neon, Supabase, Vercel Postgres, …).
2. Set the environment variables above in the Vercel project.
3. Deploy. `vercel.json` registers a per-minute cron that drains the send queue
   at `/api/cron/send-jobs`.
4. Run `pnpm db:push` (or apply `drizzle/` migrations) against the database.

## WhatsApp webhook

Point your Meta app's webhook at `https://<your-domain>/api/webhook/whatsapp`
and use the verify token shown on the **Settings** page. Subscribe to the
`messages` field for inbound replies and delivery statuses.

## Project layout

- `src/server/db/schema.ts` — Drizzle schema (all tables, prefixed `wavora_`).
- `src/server/api/routers/*` — tRPC routers (contacts, templates, campaigns, …).
- `src/server/whatsapp/*` — Cloud API provider, inbound processing, send worker.
- `src/server/pricing.ts` — cost estimation + default rate table.
- `src/app/(app)/*` — authenticated dashboard UI.
- `Plan.md` — full product scope and build phases.
