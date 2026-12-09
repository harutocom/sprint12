import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db";

export function dbNotConfiguredResponse() {
  return NextResponse.json(
    { error: "DATABASE_URL is not configured" },
    { status: 503 },
  );
}

export function ensureDbConfigured(): NextResponse | null {
  if (!isDatabaseConfigured()) {
    return dbNotConfiguredResponse();
  }
  return null;
}

export function parseIntId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}
