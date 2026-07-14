import { and, desc, eq } from "drizzle-orm";

import { db } from "~/server/db";
import { wabaConnections } from "~/server/db/schema";
import { decrypt } from "~/server/crypto";
import { WhatsAppClient } from "./provider";

export type WabaConnection = typeof wabaConnections.$inferSelect;

/** The user's active WhatsApp connection, or null if none configured. */
export async function getPrimaryConnection(
  userId: string,
): Promise<WabaConnection | null> {
  const [conn] = await db
    .select()
    .from(wabaConnections)
    .where(
      and(
        eq(wabaConnections.userId, userId),
        eq(wabaConnections.status, "connected"),
      ),
    )
    .orderBy(desc(wabaConnections.createdAt))
    .limit(1);
  return conn ?? null;
}

/** Build a Cloud API client from a stored connection (decrypts the token). */
export function clientFor(conn: WabaConnection): WhatsAppClient {
  return new WhatsAppClient({
    phoneNumberId: conn.phoneNumberId,
    accessToken: decrypt(conn.accessTokenEnc),
  });
}
