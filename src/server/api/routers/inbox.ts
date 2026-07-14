import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { orderedParams, renderBody } from "~/lib/template";
import { isWindowOpen } from "~/lib/window";
import { getRateMap, rateFor } from "~/server/pricing";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { clientFor, getPrimaryConnection } from "~/server/whatsapp/connection";
import { WhatsAppClient } from "~/server/whatsapp/provider";
import { contacts, messages, templates } from "~/server/db/schema";

export const inboxRouter = createTRPCRouter({
  /** Conversation list: latest message per contact. */
  conversations: protectedProcedure.query(async ({ ctx }) => {
    const recent = await ctx.db
      .select()
      .from(messages)
      .where(eq(messages.userId, ctx.user.id))
      .orderBy(desc(messages.createdAt))
      .limit(500);

    const latestByContact = new Map<string, (typeof recent)[number]>();
    for (const m of recent) {
      if (!latestByContact.has(m.contactId)) latestByContact.set(m.contactId, m);
    }
    const contactIds = [...latestByContact.keys()];
    if (contactIds.length === 0) return [];

    const contactRows = await ctx.db
      .select()
      .from(contacts)
      .where(inArray(contacts.id, contactIds));
    const contactMap = new Map(contactRows.map((c) => [c.id, c]));

    return contactIds
      .map((id) => {
        const contact = contactMap.get(id)!;
        const last = latestByContact.get(id)!;
        return {
          contact,
          lastMessage: last,
          windowOpen: isWindowOpen(contact.windowExpiresAt),
        };
      })
      .filter((c) => c.contact)
      .sort(
        (a, b) =>
          b.lastMessage.createdAt.getTime() - a.lastMessage.createdAt.getTime(),
      );
  }),

  thread: protectedProcedure
    .input(z.object({ contactId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const [contact] = await ctx.db
        .select()
        .from(contacts)
        .where(
          and(
            eq(contacts.id, input.contactId),
            eq(contacts.userId, ctx.user.id),
          ),
        );
      if (!contact) return null;
      const thread = await ctx.db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.userId, ctx.user.id),
            eq(messages.contactId, input.contactId),
          ),
        )
        .orderBy(asc(messages.createdAt));
      return {
        contact,
        windowOpen: isWindowOpen(contact.windowExpiresAt),
        messages: thread,
      };
    }),

  send: protectedProcedure
    .input(
      z.object({
        contactId: z.string().uuid(),
        mode: z.enum(["text", "template"]),
        body: z.string().optional(),
        templateId: z.string().uuid().optional(),
        variableValues: z.record(z.string(), z.string()).default({}),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [contact] = await ctx.db
        .select()
        .from(contacts)
        .where(
          and(
            eq(contacts.id, input.contactId),
            eq(contacts.userId, ctx.user.id),
          ),
        );
      if (!contact) throw new Error("Contact not found");

      const windowOpen = isWindowOpen(contact.windowExpiresAt);
      const conn = await getPrimaryConnection(ctx.user.id);
      const client =
        conn != null
          ? clientFor(conn)
          : new WhatsAppClient({
              phoneNumberId: "demo",
              accessToken: "demo",
              simulate: true,
            });

      if (input.mode === "text") {
        if (!windowOpen) {
          throw new Error(
            "The 24h free window is closed for this contact — send an approved template instead.",
          );
        }
        if (!input.body?.trim()) throw new Error("Message body is required");
        const result = await client.sendText({
          to: contact.phoneE164,
          body: input.body,
        });
        const [row] = await ctx.db
          .insert(messages)
          .values({
            userId: ctx.user.id,
            contactId: contact.id,
            direction: "out",
            waMessageId: result.waMessageId,
            type: "text",
            body: input.body,
            status: "sent",
            cost: "0",
          })
          .returning();
        return row;
      }

      // Template send.
      if (!input.templateId) throw new Error("templateId is required");
      const [template] = await ctx.db
        .select()
        .from(templates)
        .where(
          and(
            eq(templates.id, input.templateId),
            eq(templates.userId, ctx.user.id),
          ),
        );
      if (!template) throw new Error("Template not found");
      if (template.status !== "approved") {
        throw new Error("Template must be approved before sending");
      }

      const params = orderedParams(input.variableValues, template.variableCount);
      const result = await client.sendTemplate({
        to: contact.phoneE164,
        templateName: template.name,
        language: template.language,
        bodyParams: params,
      });

      const rateMap = await getRateMap(template.category, ctx.db);
      const cost = rateFor(rateMap, contact.countryCode);
      const rendered = renderBody(template.components.body, input.variableValues);

      const [row] = await ctx.db
        .insert(messages)
        .values({
          userId: ctx.user.id,
          contactId: contact.id,
          direction: "out",
          waMessageId: result.waMessageId,
          type: "template",
          body: rendered,
          templateId: template.id,
          status: "sent",
          cost: cost.toFixed(4),
        })
        .returning();
      return row;
    }),
});
