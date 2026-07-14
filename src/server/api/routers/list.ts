import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { contactListMembers, contactLists } from "~/server/db/schema";

export const listRouter = createTRPCRouter({
  all: protectedProcedure.query(async ({ ctx }) => {
    const lists = await ctx.db
      .select()
      .from(contactLists)
      .where(eq(contactLists.userId, ctx.user.id))
      .orderBy(desc(contactLists.createdAt));

    const counts = await ctx.db
      .select({
        listId: contactListMembers.listId,
        c: count(),
      })
      .from(contactListMembers)
      .where(
        inArray(
          contactListMembers.listId,
          lists.length ? lists.map((l) => l.id) : ["00000000-0000-0000-0000-000000000000"],
        ),
      )
      .groupBy(contactListMembers.listId);
    const countMap = new Map(counts.map((c) => [c.listId, c.c]));
    return lists.map((l) => ({ ...l, memberCount: countMap.get(l.id) ?? 0 }));
  }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(contactLists)
        .values({
          userId: ctx.user.id,
          name: input.name,
          description: input.description || null,
        })
        .returning();
      return row;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(contactLists)
        .where(
          and(
            eq(contactLists.id, input.id),
            eq(contactLists.userId, ctx.user.id),
          ),
        );
      return { ok: true };
    }),

  addContacts: protectedProcedure
    .input(
      z.object({
        listId: z.string().uuid(),
        contactIds: z.array(z.string().uuid()).min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Verify list ownership.
      const [list] = await ctx.db
        .select({ id: contactLists.id })
        .from(contactLists)
        .where(
          and(
            eq(contactLists.id, input.listId),
            eq(contactLists.userId, ctx.user.id),
          ),
        );
      if (!list) throw new Error("List not found");

      await ctx.db
        .insert(contactListMembers)
        .values(
          input.contactIds.map((contactId) => ({
            listId: input.listId,
            contactId,
          })),
        )
        .onConflictDoNothing();
      return { added: input.contactIds.length };
    }),

  removeContact: protectedProcedure
    .input(
      z.object({
        listId: z.string().uuid(),
        contactId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(contactListMembers)
        .where(
          and(
            eq(contactListMembers.listId, input.listId),
            eq(contactListMembers.contactId, input.contactId),
          ),
        );
      return { ok: true };
    }),
});
