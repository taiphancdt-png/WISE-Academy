import { NextResponse } from "next/server";
import { adminConfigured, checkPassword, isAdmin, sessionCookie } from "@/lib/admin-auth";
import { rateLimited } from "@/lib/rate-limit";

// Admin sign-in for /quan-tri. 8 attempts per 15 minutes per IP.
export const runtime = "nodejs";

export async function GET(request: Request) {
  return NextResponse.json({ ok: true, signedIn: isAdmin(request), configured: adminConfigured() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (await rateLimited("admin-login", request, 8, 15 * 60 * 1000)) return NextResponse.json({ ok: false, error: "too_many_requests" }, { status: 429 });
  if (!adminConfigured()) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { password?: string };
  if (!checkPassword(String(body.password || ""))) return NextResponse.json({ ok: false, error: "wrong_password" }, { status: 401 });
  return NextResponse.json({ ok: true }, { headers: { "set-cookie": sessionCookie(), "cache-control": "no-store" } });
}
