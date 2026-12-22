import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { searchParams } = new URL(request.url);
  const endpoint = searchParams.get("endpoint")?.trim();
  if (!endpoint) {
    return NextResponse.json({ subscribed: false });
  }

  const db = getDb();
  const [sub] = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint))
    .limit(1);

  if (!sub) {
    return NextResponse.json({ subscribed: false });
  }

  return NextResponse.json({
    subscribed: true,
    morningEnabled: sub.morningEnabled,
    eveningEnabled: sub.eveningEnabled,
    wamEnabled: sub.wamEnabled,
  });
}

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
    morningEnabled?: boolean;
    eveningEnabled?: boolean;
    wamEnabled?: boolean;
  };

  const endpoint = body.endpoint?.trim();
  const p256dh = body.keys?.p256dh?.trim();
  const auth = body.keys?.auth?.trim();

  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json(
      { error: "endpoint and keys (p256dh, auth) are required" },
      { status: 400 },
    );
  }

  const morningEnabled =
    typeof body.morningEnabled === "boolean" ? body.morningEnabled : true;
  const eveningEnabled =
    typeof body.eveningEnabled === "boolean" ? body.eveningEnabled : true;
  const wamEnabled =
    typeof body.wamEnabled === "boolean" ? body.wamEnabled : true;

  const db = getDb();
  const [saved] = await db
    .insert(pushSubscriptions)
    .values({
      endpoint,
      p256dh,
      auth,
      morningEnabled,
      eveningEnabled,
      wamEnabled,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        p256dh,
        auth,
        morningEnabled,
        eveningEnabled,
        wamEnabled,
        updatedAt: new Date(),
      },
    })
    .returning();

  return NextResponse.json({
    subscribed: true,
    morningEnabled: saved.morningEnabled,
    eveningEnabled: saved.eveningEnabled,
    wamEnabled: saved.wamEnabled,
  });
}

export async function PATCH(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    endpoint?: string;
    morningEnabled?: boolean;
    eveningEnabled?: boolean;
    wamEnabled?: boolean;
  };

  const endpoint = body.endpoint?.trim();
  if (!endpoint) {
    return NextResponse.json(
      { error: "endpoint is required" },
      { status: 400 },
    );
  }

  const updates: Partial<typeof pushSubscriptions.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (typeof body.morningEnabled === "boolean") {
    updates.morningEnabled = body.morningEnabled;
  }
  if (typeof body.eveningEnabled === "boolean") {
    updates.eveningEnabled = body.eveningEnabled;
  }
  if (typeof body.wamEnabled === "boolean") {
    updates.wamEnabled = body.wamEnabled;
  }

  const db = getDb();
  const [updated] = await db
    .update(pushSubscriptions)
    .set(updates)
    .where(eq(pushSubscriptions.endpoint, endpoint))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Subscription not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    subscribed: true,
    morningEnabled: updated.morningEnabled,
    eveningEnabled: updated.eveningEnabled,
    wamEnabled: updated.wamEnabled,
  });
}

export async function DELETE(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json().catch(() => ({}))) as {
    endpoint?: string;
  };
  const endpoint = body.endpoint?.trim();
  if (!endpoint) {
    return NextResponse.json(
      { error: "endpoint is required" },
      { status: 400 },
    );
  }

  const db = getDb();
  await db
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint));

  return NextResponse.json({ subscribed: false });
}
