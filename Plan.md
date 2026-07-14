# WhatsApp Marketing Automation — Plan

## 1. Product summary

A multi-user web app for running **WhatsApp marketing campaigns** on top of the
**official Meta WhatsApp Business Platform (Cloud API)**. Users manage an audience
of WhatsApp numbers, create Meta-approved message templates, and run scheduled bulk
campaigns with **live cost estimates**, **inbound reply handling**, and
**rule-based auto-replies** — all while respecting WhatsApp's 24-hour free-reply
window, opt-in/opt-out compliance, and messaging-tier rate limits.

No billing/subscription for now — a logged-in user gets full access.

## 2. Key domain facts that shape the design

These are properties of the WhatsApp Business Platform, not choices:

- **Templates need Meta approval.** Marketing messages must use a pre-registered
  template (header/body/footer/buttons + `{{n}}` variables), in a category
  (Marketing / Utility / Authentication), with an approval status we sync from Meta.
- **The "free reply window" is the 24-hour customer service window.** When a contact
  messages the business, a 24h window opens in which free-form replies are **free**.
  Outside the window, only paid templates can be sent. We track `windowExpiresAt`
  per contact and surface a live status badge wherever a message is composed.
- **Cost depends on country + category.** We keep a `pricing_rates` table and estimate
  campaign cost = recipients grouped by country × per-message rate, then reconcile
  actual cost from delivery webhooks.
- **Inbound messages and delivery statuses arrive via webhooks** (sent/delivered/
  read/failed + replies). A public, signature-verified webhook endpoint is required.
- **Consent is mandatory.** Opt-in before marketing, STOP/opt-out handling — modeled
  as first-class fields, not an afterthought.
- **Messaging tiers rate-limit sends** (250 → 1k → 10k → 100k → unlimited / 24h by
  quality tier). Bulk sends must be queued and throttled.

## 3. Tech stack

- **Next.js (App Router) + TypeScript + tRPC** — scaffolded via `create-t3-app`.
- **Drizzle ORM + PostgreSQL.**
- **better-auth** (email/password to start) — wired in manually, since create-t3-app
  ships NextAuth. Org/multi-tenant deferred to a later phase.
- **shadcn/ui + Tailwind** for the dashboard.
- **Deployment: Vercel (serverless).** Scheduled/throttled sends run via **Vercel Cron**
  hitting a worker route that drains a **`jobs` table** in throttled batches (keeps us
  within tier limits without a long-running process). The queue sits behind an
  interface so it can move to a dedicated worker later.
- **Provider layer:** a `WhatsAppProvider` interface with a **Cloud API** implementation
  as the only adapter for now.
- **Secrets:** WABA access tokens encrypted at rest (app-level encryption key).

## 4. Data model (Drizzle)

- `users`, `sessions`, `accounts`, `verifications` — better-auth.
- `waba_connections` — userId, wabaId, phoneNumberId, displayPhone, defaultCountry,
  accessToken (encrypted), webhookVerifyToken, appSecret, status.
- `contacts` — userId, phoneE164 (**required, with country code**), countryCode, name?,
  email?, attributes (jsonb), consentStatus (opted_in/opted_out/unknown), optedOutAt?,
  lastInboundAt?, windowExpiresAt?, source, timestamps. Unique (userId, phoneE164).
- `contact_lists` / `contact_list_members` — segment contacts for targeting.
- `templates` — userId, name, category, language, status (draft/pending/approved/
  rejected), components (jsonb), metaTemplateId, variableSchema.
- `campaigns` — userId, name, templateId, status (draft/scheduled/sending/completed/
  failed), scheduledAt, timezone, listId/segment filter, estimatedCost, actualCost,
  counts (queued/sent/delivered/read/failed/replied).
- `campaign_recipients` — campaignId, contactId, status, waMessageId, cost, error,
  sentAt/deliveredAt/readAt.
- `messages` — userId, contactId, direction (in/out), waMessageId, type, content (jsonb),
  templateId?, campaignId?, status, cost, createdAt. (Conversation log.)
- `auto_reply_rules` — userId, trigger (welcome/keyword/away/default), matchValue,
  responseType (text/template), responseContent, requiresWindow, isActive, priority.
- `pricing_rates` — country, category, currency, rate, effectiveFrom.
- `jobs` — type (send/campaign_batch), payload (jsonb), runAt, status, attempts, lockedAt.
- `webhook_events` — raw payload log for debugging/replay.

## 5. Cost & free-window UX

- Every compose/campaign screen shows an **estimated cost** and a per-contact
  **🟢 free window / 🔴 template-only** badge.
- Campaign builder: pick template → pick list/segment → preview recipients grouped by
  country with a cost breakdown and total, before confirming.
- After send, actuals reconcile from webhooks into `actualCost` and the dashboard.

## 6. Build phases — ✅ all shipped

- [x] **0. Scaffold** — create-t3-app (tRPC + Drizzle + Tailwind, App Router) +
  better-auth + shadcn/ui + Postgres schema + env setup.
- [x] **1. Contacts** — CRUD, CSV import, phone validation (E.164),
  lists/segments, opt-out + STOP handling.
- [x] **2. Templates** — builder + submit-for-review flow + status
  (auto-approved in simulate mode).
- [x] **3. WABA connection + messaging core** — connect account (encrypted
  token), send messages, webhook endpoint (verify + inbound + status),
  conversation log, 24h window tracking.
- [x] **4. Campaigns** — builder, scheduling (timezone), live cost estimation,
  throttled batch sending via `jobs` table + Vercel Cron, delivery tracking.
- [x] **5. Auto-replies + inbox** — rule engine (welcome/keyword/away/default),
  window-aware fallback to templates, unified inbox for replies.
- [x] **6. Analytics** — dashboard: sent/received, open windows, cost spent,
  recent campaigns.

### Verification status

- [x] `pnpm typecheck` — clean
- [x] `pnpm build` — all 16 routes compile
- [x] Production server boots; `/login` serves 200
- [x] `pnpm db:generate` — migration written (`drizzle/0000_*.sql`, 17 tables)
- [ ] Live DB E2E — pending a Postgres (`pnpm db:push` + `pnpm dev`); not run
  here because Docker/Postgres weren't available on this machine.

## 7. Compliance & safety

- Opt-in required before marketing; STOP keyword auto-opt-out.
- Respect messaging tier limits via throttled queue.
- Encrypt WABA tokens at rest; verify webhook signatures.

## 8. Open items / later

- Multi-tenant orgs & team roles (better-auth organization plugin).
- Media templates (image/video/document headers) upload handling.
- Billing/subscriptions.
- Dedicated long-running worker if serverless cron throughput becomes a limit.
