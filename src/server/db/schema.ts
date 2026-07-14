import { sql } from "drizzle-orm";
import { index, pgTableCreator, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * Multi-project schema: every table is physically prefixed with `wavora_`.
 * @see https://orm.drizzle.team/docs/goodies#multi-project-schema
 */
export const createTable = pgTableCreator((name) => `wavora_${name}`);

/* -------------------------------------------------------------------------- */
/*  better-auth tables                                                        */
/*  Field/column names must match better-auth's expected schema.             */
/* -------------------------------------------------------------------------- */

export const user = createTable("user", (d) => ({
  id: d.text().primaryKey(),
  name: d.text().notNull(),
  email: d.text().notNull().unique(),
  emailVerified: d.boolean().notNull().default(false),
  image: d.text(),
  createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

export const session = createTable(
  "session",
  (d) => ({
    id: d.text().primaryKey(),
    expiresAt: d.timestamp({ withTimezone: true }).notNull(),
    token: d.text().notNull().unique(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    ipAddress: d.text(),
    userAgent: d.text(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  }),
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = createTable(
  "account",
  (d) => ({
    id: d.text().primaryKey(),
    accountId: d.text().notNull(),
    providerId: d.text().notNull(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: d.text(),
    refreshToken: d.text(),
    idToken: d.text(),
    accessTokenExpiresAt: d.timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: d.timestamp({ withTimezone: true }),
    scope: d.text(),
    password: d.text(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = createTable(
  "verification",
  (d) => ({
    id: d.text().primaryKey(),
    identifier: d.text().notNull(),
    value: d.text().notNull(),
    expiresAt: d.timestamp({ withTimezone: true }).notNull(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/* -------------------------------------------------------------------------- */
/*  WhatsApp Business Account connection                                       */
/* -------------------------------------------------------------------------- */

export type WabaStatus = "connected" | "disconnected";

export const wabaConnections = createTable(
  "waba_connection",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: d.text().notNull().default("Default"),
    wabaId: d.text(),
    phoneNumberId: d.text().notNull(),
    displayPhone: d.text(),
    defaultCountry: d.text().notNull().default("US"),
    /** Encrypted permanent access token (never returned to the client raw). */
    accessTokenEnc: d.text().notNull(),
    /** Token used to verify the Meta webhook subscription handshake. */
    webhookVerifyToken: d.text().notNull(),
    /** App secret (encrypted) for validating webhook signatures. */
    appSecretEnc: d.text(),
    status: d.text().$type<WabaStatus>().notNull().default("connected"),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [index("waba_user_idx").on(t.userId)],
);

/* -------------------------------------------------------------------------- */
/*  Contacts + lists                                                          */
/* -------------------------------------------------------------------------- */

export type ConsentStatus = "opted_in" | "opted_out" | "unknown";

export const contacts = createTable(
  "contact",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** E.164 phone with country code, e.g. +14155552671. Required. */
    phoneE164: d.text().notNull(),
    countryCode: d.text(),
    name: d.text(),
    email: d.text(),
    attributes: d.jsonb().$type<Record<string, string>>().default({}),
    consentStatus: d
      .text()
      .$type<ConsentStatus>()
      .notNull()
      .default("unknown"),
    optedOutAt: d.timestamp({ withTimezone: true }),
    /** Last time this contact sent us an inbound message. */
    lastInboundAt: d.timestamp({ withTimezone: true }),
    /** When the free-form 24h service window closes (null = closed). */
    windowExpiresAt: d.timestamp({ withTimezone: true }),
    source: d.text().notNull().default("manual"),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [
    uniqueIndex("contact_user_phone_uq").on(t.userId, t.phoneE164),
    index("contact_user_idx").on(t.userId),
  ],
);

export const contactLists = createTable(
  "contact_list",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: d.text().notNull(),
    description: d.text(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [index("list_user_idx").on(t.userId)],
);

export const contactListMembers = createTable(
  "contact_list_member",
  (d) => ({
    listId: d
      .uuid()
      .notNull()
      .references(() => contactLists.id, { onDelete: "cascade" }),
    contactId: d
      .uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    addedAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [
    uniqueIndex("list_member_uq").on(t.listId, t.contactId),
    index("list_member_contact_idx").on(t.contactId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Templates                                                                 */
/* -------------------------------------------------------------------------- */

export type TemplateCategory = "MARKETING" | "UTILITY" | "AUTHENTICATION";
export type TemplateStatus =
  | "draft"
  | "pending"
  | "approved"
  | "rejected"
  | "paused";

export interface TemplateComponents {
  headerType?: "none" | "text" | "image" | "video" | "document";
  headerText?: string;
  body: string;
  footer?: string;
  buttons?: {
    type: "url" | "quick_reply" | "phone";
    text: string;
    value?: string;
  }[];
}

export const templates = createTable(
  "template",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: d.text().notNull(),
    category: d.text().$type<TemplateCategory>().notNull().default("MARKETING"),
    language: d.text().notNull().default("en_US"),
    status: d.text().$type<TemplateStatus>().notNull().default("draft"),
    components: d.jsonb().$type<TemplateComponents>().notNull(),
    /** Number of {{n}} variables in the body. */
    variableCount: d.integer().notNull().default(0),
    metaTemplateId: d.text(),
    rejectionReason: d.text(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [
    index("template_user_idx").on(t.userId),
    uniqueIndex("template_user_name_lang_uq").on(t.userId, t.name, t.language),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Campaigns + recipients                                                    */
/* -------------------------------------------------------------------------- */

export type CampaignStatus =
  | "draft"
  | "scheduled"
  | "sending"
  | "completed"
  | "failed"
  | "canceled";

export const campaigns = createTable(
  "campaign",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: d.text().notNull(),
    templateId: d
      .uuid()
      .notNull()
      .references(() => templates.id, { onDelete: "restrict" }),
    listId: d.uuid().references(() => contactLists.id, { onDelete: "set null" }),
    status: d.text().$type<CampaignStatus>().notNull().default("draft"),
    scheduledAt: d.timestamp({ withTimezone: true }),
    timezone: d.text().notNull().default("UTC"),
    /** Default variable values applied to every recipient, indexed 1..n. */
    variableValues: d.jsonb().$type<Record<string, string>>().default({}),
    estimatedCost: d.numeric({ precision: 12, scale: 4 }).notNull().default("0"),
    actualCost: d.numeric({ precision: 12, scale: 4 }).notNull().default("0"),
    currency: d.text().notNull().default("USD"),
    totalRecipients: d.integer().notNull().default(0),
    sentCount: d.integer().notNull().default(0),
    deliveredCount: d.integer().notNull().default(0),
    readCount: d.integer().notNull().default(0),
    failedCount: d.integer().notNull().default(0),
    repliedCount: d.integer().notNull().default(0),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [index("campaign_user_idx").on(t.userId)],
);

export type RecipientStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "skipped";

export const campaignRecipients = createTable(
  "campaign_recipient",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    campaignId: d
      .uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    contactId: d
      .uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    status: d.text().$type<RecipientStatus>().notNull().default("queued"),
    waMessageId: d.text(),
    cost: d.numeric({ precision: 12, scale: 4 }).notNull().default("0"),
    error: d.text(),
    sentAt: d.timestamp({ withTimezone: true }),
    deliveredAt: d.timestamp({ withTimezone: true }),
    readAt: d.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("recipient_campaign_idx").on(t.campaignId),
    index("recipient_contact_idx").on(t.contactId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Conversation log (inbox)                                                  */
/* -------------------------------------------------------------------------- */

export type MessageDirection = "in" | "out";
export type MessageStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "received";

export const messages = createTable(
  "message",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contactId: d
      .uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    direction: d.text().$type<MessageDirection>().notNull(),
    waMessageId: d.text(),
    type: d.text().notNull().default("text"),
    body: d.text(),
    templateId: d
      .uuid()
      .references(() => templates.id, { onDelete: "set null" }),
    campaignId: d
      .uuid()
      .references(() => campaigns.id, { onDelete: "set null" }),
    status: d.text().$type<MessageStatus>().notNull().default("sent"),
    cost: d.numeric({ precision: 12, scale: 4 }).notNull().default("0"),
    /** True when this was an automated auto-reply. */
    isAutomated: d.boolean().notNull().default(false),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [
    index("message_user_idx").on(t.userId),
    index("message_contact_idx").on(t.contactId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Automated replies                                                         */
/* -------------------------------------------------------------------------- */

export type AutoReplyTrigger = "welcome" | "keyword" | "away" | "default";
export type AutoReplyResponseType = "text" | "template";

export const autoReplyRules = createTable(
  "auto_reply_rule",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: d.text().notNull(),
    trigger: d.text().$type<AutoReplyTrigger>().notNull(),
    /** For keyword triggers: comma-separated keywords to match. */
    matchValue: d.text(),
    responseType: d
      .text()
      .$type<AutoReplyResponseType>()
      .notNull()
      .default("text"),
    responseText: d.text(),
    responseTemplateId: d
      .uuid()
      .references(() => templates.id, { onDelete: "set null" }),
    /** Only fire inside the free 24h window (free-form messages). */
    requiresWindow: d.boolean().notNull().default(true),
    isActive: d.boolean().notNull().default(true),
    priority: d.integer().notNull().default(0),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [index("auto_reply_user_idx").on(t.userId)],
);

/* -------------------------------------------------------------------------- */
/*  Pricing rates (per country + category)                                    */
/* -------------------------------------------------------------------------- */

export const pricingRates = createTable(
  "pricing_rate",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    /** ISO-3166 alpha-2 country code, or "DEFAULT" as the fallback. */
    country: d.text().notNull(),
    category: d.text().$type<TemplateCategory>().notNull(),
    currency: d.text().notNull().default("USD"),
    rate: d.numeric({ precision: 12, scale: 4 }).notNull(),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [uniqueIndex("pricing_country_category_uq").on(t.country, t.category)],
);

/* -------------------------------------------------------------------------- */
/*  Jobs queue (drained by the cron worker)                                   */
/* -------------------------------------------------------------------------- */

export type JobStatus = "pending" | "processing" | "done" | "failed";
export type JobType = "send_campaign_recipient";

export const jobs = createTable(
  "job",
  (d) => ({
    id: d.uuid().primaryKey().defaultRandom(),
    userId: d
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: d.text().$type<JobType>().notNull(),
    payload: d.jsonb().$type<Record<string, unknown>>().notNull(),
    status: d.text().$type<JobStatus>().notNull().default("pending"),
    runAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
    attempts: d.integer().notNull().default(0),
    lastError: d.text(),
    lockedAt: d.timestamp({ withTimezone: true }),
    createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (t) => [index("job_status_runat_idx").on(t.status, t.runAt)],
);

/* -------------------------------------------------------------------------- */
/*  Raw webhook event log                                                     */
/* -------------------------------------------------------------------------- */

export const webhookEvents = createTable("webhook_event", (d) => ({
  id: d.uuid().primaryKey().defaultRandom(),
  payload: d.jsonb().notNull(),
  processed: d.boolean().notNull().default(false),
  createdAt: d.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

// Kept for reference by the scaffolded example; safe to remove later.
export const posts = createTable(
  "post",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    name: d.varchar({ length: 256 }),
    createdAt: d
      .timestamp({ withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: d.timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  }),
  (t) => [index("name_idx").on(t.name)],
);
