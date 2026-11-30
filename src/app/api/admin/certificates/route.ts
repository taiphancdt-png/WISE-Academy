import { NextResponse } from "next/server";
import { isAdmin, isAdminWrite } from "@/lib/admin-auth";
import { normalizeCode, validCode, type CertificateRecord } from "@/lib/cert-fields";
import { deleteCertificate, listCertificates, upsertCertificates } from "@/lib/cert-store";

// Admin: list, add / edit (one or an import batch) and delete certificates.
export const runtime = "nodejs";

const deny = () => NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
const MAX_BATCH = 1000;
const LIMITS: Record<keyof CertificateRecord, number> = { code: 40, name: 120, program: 160, issued: 40, duration: 60, method: 60, facilitator: 200, imageRef: 200 };

function clean(raw: unknown): CertificateRecord | null {
  const r = (raw || {}) as Record<string, unknown>;
  const out = {} as CertificateRecord;
  for (const k of Object.keys(LIMITS) as (keyof CertificateRecord)[]) out[k] = String(r[k] ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, LIMITS[k]);
  out.code = normalizeCode(out.code);
  return validCode(out.code) && out.name ? out : null;
}

export async function GET(request: Request) {
  if (!isAdmin(request)) return deny();
  return NextResponse.json({ ok: true, ...(await listCertificates()) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isAdminWrite(request)) return deny();
  const body = (await request.json().catch(() => ({}))) as { items?: unknown[] };
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > MAX_BATCH) return NextResponse.json({ ok: false, error: "invalid_batch" }, { status: 400 });
  const good: CertificateRecord[] = [], bad: number[] = [];
  items.forEach((x, i) => { const c = clean(x); c ? good.push(c) : bad.push(i); });
  const res = good.length ? await upsertCertificates(good) : { added: 0, updated: 0 };
  return NextResponse.json({ ok: true, ...res, rejected: bad });
}

export async function DELETE(request: Request) {
  if (!isAdminWrite(request)) return deny();
  const code = normalizeCode(new URL(request.url).searchParams.get("code") || "");
  if (!validCode(code)) return NextResponse.json({ ok: false, error: "invalid_code" }, { status: 400 });
  return NextResponse.json({ ok: true, deleted: await deleteCertificate(code) });
}
