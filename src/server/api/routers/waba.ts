import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";

import { encrypt } from "~/server/crypto";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { wabaConnections } from "~/server/db/schema";

/** Strip secrets before returning a connection to the client. */
function sanitize(conn: typeof wabaConnections.$inferSelect) {
  return {
    id: conn.id,
    label: conn.label,
    wabaId: conn.wabaId,
    phoneNumberId: conn.phoneNumberId,
    displayPhone: conn.displayPhone,
    defaultCountry: conn.defaultCountry,
    status: conn.status,
    webhookVerifyToken: conn.webhookVerifyToken,
    hasAppSecret: !!conn.appSecretEnc,
    createdAt: conn.createdAt,
  };
}

export const wabaRouter = createTRPCRouter({
  get: protectedProcedure.query(async ({ ctx }) => {
    const [conn] = await ctx.db
      .select()
      .from(wabaConnections)
      .where(eq(wabaConnections.userId, ctx.user.id))
      .orderBy(desc(wabaConnections.createdAt))
      .limit(1);
    return conn ? sanitize(conn) : null;
  }),

  connect: protectedProcedure
    .input(
      z.object({
        label: z.string().default("Default"),
        phoneNumberId: z.string().min(1),
        wabaId: z.string().optional(),
        displayPhone: z.string().optional(),
        defaultCountry: z.string().length(2).default("US"),
        accessToken: z.string().min(1),
        appSecret: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.db
        .select({ id: wabaConnections.id })
        .from(wabaConnections)
        .where(eq(wabaConnections.userId, ctx.user.id))
        .limit(1);

      const values = {
        label: input.label,
        phoneNumberId: input.phoneNumberId,
        wabaId: input.wabaId || null,
        displayPhone: input.displayPhone || null,
        defaultCountry: input.defaultCountry,
        accessTokenEnc: encrypt(input.accessToken),
        appSecretEnc: input.appSecret ? encrypt(input.appSecret) : null,
        status: "connected" as const,
      };

      if (existing) {
        const [row] = await ctx.db
          .update(wabaConnections)
          .set(values)
          .where(eq(wabaConnections.id, existing.id))
          .returning();
        return sanitize(row!);
      }
      const [row] = await ctx.db
        .insert(wabaConnections)
        .values({
          ...values,
          userId: ctx.user.id,
          webhookVerifyToken: nanoid(24),
        })
        .returning();
      return sanitize(row!);
    }),

  disconnect: protectedProcedure.mutation(async ({ ctx }) => {
    await ctx.db
      .delete(wabaConnections)
      .where(eq(wabaConnections.userId, ctx.user.id));
    return { ok: true };
  }),
});
