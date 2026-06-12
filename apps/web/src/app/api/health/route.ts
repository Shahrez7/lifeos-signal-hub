import { NextResponse } from "next/server";

/** Lightweight liveness check — no database. Use to verify dev server is responding. */
export async function GET() {
  return NextResponse.json({ ok: true, ts: Date.now() });
}
