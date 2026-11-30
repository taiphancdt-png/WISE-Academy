import { NextResponse } from "next/server";
import { isAdmin, isAdminWrite } from "@/lib/admin-auth";
import { getSettings, setSettings } from "@/lib/cert-store";
import { isConfigured } from "@/lib/certificates";

// Admin: the Google fallback switch for certificate lookup.
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, settings: await getSettings(), googleConnected: isConfigured() }, { headers: { "cache-control": "no-store" } });
}

export async function PUT(request: Request) {
  if (!isAdminWrite(request)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { googleFallback?: unknown };
  if (typeof body.googleFallback !== "boolean") return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  return NextResponse.json({ ok: true, settings: await setSettings({ googleFallback: body.googleFallback }) });
}
