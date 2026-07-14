import { type NextRequest, NextResponse } from "next/server";

import { env } from "~/env";
import { drainJobs } from "~/server/whatsapp/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  if (!env.CRON_SECRET) return true; // no secret configured => allow (dev)
  const header = req.headers.get("authorization");
  return header === `Bearer ${env.CRON_SECRET}`;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await drainJobs({ batch: 50 });
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
