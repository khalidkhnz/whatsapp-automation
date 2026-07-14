import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";

import { db } from "~/server/db";
import { wabaConnections, webhookEvents } from "~/server/db/schema";
import {
  processInboundMessage,
  processStatusUpdate,
} from "~/server/whatsapp/inbound";

export const runtime = "nodejs";

/** Meta webhook verification handshake. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  if (mode === "subscribe" && token) {
    const [match] = await db
      .select({ id: wabaConnections.id })
      .from(wabaConnections)
      .where(eq(wabaConnections.webhookVerifyToken, token))
      .limit(1);
    if (match) {
      return new NextResponse(challenge ?? "", { status: 200 });
    }
  }
  return new NextResponse("Forbidden", { status: 403 });
}

interface WebhookMessage {
  from: string;
  id: string;
  type: string;
  text?: { body: string };
}
interface WebhookStatus {
  id: string;
  status: string;
}
interface WebhookValue {
  metadata?: { phone_number_id?: string };
  messages?: WebhookMessage[];
  statuses?: WebhookStatus[];
}
interface WebhookBody {
  entry?: { changes?: { value?: WebhookValue }[] }[];
}

const STATUS_MAP: Record<string, "sent" | "delivered" | "read" | "failed"> = {
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
};

export async function POST(req: NextRequest) {
  let body: WebhookBody;
  try {
    body = (await req.json()) as WebhookBody;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Always log the raw event first for debuggability.
  await db.insert(webhookEvents).values({ payload: body });

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;
      const phoneNumberId = value.metadata?.phone_number_id;

      for (const msg of value.messages ?? []) {
        if (msg.type === "text" && phoneNumberId) {
          await processInboundMessage({
            phoneNumberId,
            fromPhone: msg.from,
            text: msg.text?.body ?? "",
            waMessageId: msg.id,
          });
        }
      }

      for (const status of value.statuses ?? []) {
        const mapped = STATUS_MAP[status.status];
        if (mapped) {
          await processStatusUpdate({
            waMessageId: status.id,
            status: mapped,
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
