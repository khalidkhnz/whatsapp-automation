import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";

import { normalizePhone } from "~/lib/phone";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
  contactListMembers,
  contacts,
  type ConsentStatus,
} from "~/server/db/schema";

const consentEnum = z.enum(["opted_in", "opted_out", "unknown"]);

export const contactRouter = createTRPCRouter({
  list: protectedProcedure
    .input(
      z.object({
        search: z.string().optional(),
        listId: z.string().uuid().optional(),
        limit: z.number().min(1).max(200).default(50),
        offset: z.number().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      const filters = [eq(contacts.userId, ctx.user.id)];
      if (input.search) {
        const term = `%${input.search}%`;
        filters.push(
          or(
            ilike(contacts.phoneE164, term),
            ilike(contacts.name, term),
            ilike(contacts.email, term),
          )!,
        );
      }
      if (input.listId) {
        const memberIds = await ctx.db
          .select({ id: contactListMembers.contactId })
          .from(contactListMembers)
          .where(eq(contactListMembers.listId, input.listId));
        const ids = memberIds.map((m) => m.id);
        if (ids.length === 0) return { items: [], total: 0 };
        filters.push(inArray(contacts.id, ids));
      }

      const where = and(...filters);
      const [items, totalRow] = await Promise.all([
        ctx.db
          .select()
          .from(contacts)
          .where(where)
          .orderBy(desc(contacts.createdAt))
          .limit(input.limit)
          .offset(input.offset),
        ctx.db.select({ c: count() }).from(contacts).where(where),
      ]);
      return { items, total: totalRow[0]?.c ?? 0 };
    }),

  stats: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({ consentStatus: contacts.consentStatus, c: count() })
      .from(contacts)
      .where(eq(contacts.userId, ctx.user.id))
      .groupBy(contacts.consentStatus);
    const stat = { total: 0, opted_in: 0, opted_out: 0, unknown: 0 };
    for (const r of rows) {
      stat.total += r.c;
      stat[r.consentStatus as ConsentStatus] = r.c;
    }
    return stat;
  }),

  create: protectedProcedure
    .input(
      z.object({
        phone: z.string().min(3),
        defaultCountry: z.string().length(2).optional(),
        name: z.string().optional(),
        email: z.string().email().optional().or(z.literal("")),
        consentStatus: consentEnum.default("unknown"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const normalized = normalizePhone(input.phone, input.defaultCountry);
      if (!normalized) {
        throw new Error(
          "Invalid phone number. Include the country code (e.g. +14155552671).",
        );
      }
      const [row] = await ctx.db
        .insert(contacts)
        .values({
          userId: ctx.user.id,
          phoneE164: normalized.e164,
          countryCode: normalized.country,
          name: input.name || null,
          email: input.email || null,
          consentStatus: input.consentStatus,
        })
        .onConflictDoUpdate({
          target: [contacts.userId, contacts.phoneE164],
          set: {
            name: input.name || null,
            email: input.email || null,
            consentStatus: input.consentStatus,
          },
        })
        .returning();
      return row;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().optional(),
        email: z.string().email().optional().or(z.literal("")),
        consentStatus: consentEnum.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .update(contacts)
        .set({
          name: input.name ?? undefined,
          email: input.email === "" ? null : input.email,
          consentStatus: input.consentStatus,
          optedOutAt:
            input.consentStatus === "opted_out" ? new Date() : undefined,
        })
        .where(
          and(eq(contacts.id, input.id), eq(contacts.userId, ctx.user.id)),
        )
        .returning();
      return row;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(contacts)
        .where(
          and(eq(contacts.id, input.id), eq(contacts.userId, ctx.user.id)),
        );
      return { ok: true };
    }),

  /** Bulk import from parsed CSV rows. Upserts on (user, phone). */
  import: protectedProcedure
    .input(
      z.object({
        defaultCountry: z.string().length(2).optional(),
        rows: z
          .array(
            z.object({
              phone: z.string(),
              name: z.string().optional(),
              email: z.string().optional(),
            }),
          )
          .max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let imported = 0;
      let skipped = 0;
      for (const r of input.rows) {
        const normalized = normalizePhone(r.phone, input.defaultCountry);
        if (!normalized) {
          skipped++;
          continue;
        }
        await ctx.db
          .insert(contacts)
          .values({
            userId: ctx.user.id,
            phoneE164: normalized.e164,
            countryCode: normalized.country,
            name: r.name || null,
            email: r.email || null,
            source: "import",
            consentStatus: "opted_in",
          })
          .onConflictDoUpdate({
            target: [contacts.userId, contacts.phoneE164],
            set: { name: r.name || null },
          });
        imported++;
      }
      return { imported, skipped };
    }),
});
