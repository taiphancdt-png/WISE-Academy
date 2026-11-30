import { NextResponse } from "next/server";
import { clearCookie } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({ ok: true }, { headers: { "set-cookie": clearCookie() } });
}
