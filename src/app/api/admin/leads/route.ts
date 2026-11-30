import { NextResponse } from "next/server";
import { isAdmin, isAdminWrite } from "@/lib/admin-auth";
import { deleteLead, listLeads } from "@/lib/cert-store";

// Admin: the website's form submissions (newest first), and deleting one.
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, leads: await listLeads() }, { headers: { "cache-control": "no-store" } });
}

export async function DELETE(request: Request) {
  if (!isAdminWrite(request)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  await deleteLead(new URL(request.url).searchParams.get("id") || "");
  return NextResponse.json({ ok: true });
}
