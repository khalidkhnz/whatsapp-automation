import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { autoReplyRules } from "~/server/db/schema";

const baseInput = z.object({
  name: z.string().min(1),
  trigger: z.enum(["welcome", "keyword", "away", "default"]),
  matchValue: z.string().optional(),
  responseType: z.enum(["text", "template"]).default("text"),
  responseText: z.string().optional(),
  responseTemplateId: z.string().uuid().optional(),
  requiresWindow: z.boolean().default(true),
  isActive: z.boolean().default(true),
  priority: z.number().int().default(0),
});

export const autoReplyRouter = createTRPCRouter({
  all: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select()
      .from(autoReplyRules)
      .where(eq(autoReplyRules.userId, ctx.user.id))
      .orderBy(desc(autoReplyRules.priority), desc(autoReplyRules.createdAt));
  }),

  create: protectedProcedure
    .input(baseInput)
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(autoReplyRules)
        .values({
          userId: ctx.user.id,
          name: input.name,
          trigger: input.trigger,
          matchValue: input.matchValue || null,
          responseType: input.responseType,
          responseText: input.responseText || null,
          responseTemplateId: input.responseTemplateId || null,
          requiresWindow: input.requiresWindow,
          isActive: input.isActive,
          priority: input.priority,
        })
        .returning();
      return row;
    }),

  update: protectedProcedure
    .input(baseInput.partial().extend({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...rest } = input;
      const [row] = await ctx.db
        .update(autoReplyRules)
        .set({
          name: rest.name,
          trigger: rest.trigger,
          matchValue: rest.matchValue,
          responseType: rest.responseType,
          responseText: rest.responseText,
          responseTemplateId: rest.responseTemplateId,
          requiresWindow: rest.requiresWindow,
          isActive: rest.isActive,
          priority: rest.priority,
        })
        .where(
          and(
            eq(autoReplyRules.id, id),
            eq(autoReplyRules.userId, ctx.user.id),
          ),
        )
        .returning();
      return row;
    }),

  toggle: protectedProcedure
    .input(z.object({ id: z.string().uuid(), isActive: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .update(autoReplyRules)
        .set({ isActive: input.isActive })
        .where(
          and(
            eq(autoReplyRules.id, input.id),
            eq(autoReplyRules.userId, ctx.user.id),
          ),
        )
        .returning();
      return row;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(autoReplyRules)
        .where(
          and(
            eq(autoReplyRules.id, input.id),
            eq(autoReplyRules.userId, ctx.user.id),
          ),
        );
      return { ok: true };
    }),
});
