import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import { isPushConfigured, sendPushPayload } from "@/lib/push";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "VAPID environment variables are not configured" },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    endpoint?: string;
  };
  const endpoint = body.endpoint?.trim();

  const db = getDb();
  const subs = endpoint
    ? await db
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.endpoint, endpoint))
    : await db.select().from(pushSubscriptions);

  if (subs.length === 0) {
    return NextResponse.json(
      { error: "No matching push subscription found" },
      { status: 404 },
    );
  }

  const result = await sendPushPayload(subs, {
    title: "Sprint12 テスト通知",
    body: "通知の設定が正常に動作しています！",
    url: "/",
  });

  return NextResponse.json(result);
}
