import { NextResponse } from "next/server";
import { isAdminWrite } from "@/lib/admin-auth";
import { normalizeCode, validCode } from "@/lib/cert-fields";
import { putImage } from "@/lib/cert-store";

// Admin: upload the image of one certificate (body = the file). JPG, PNG or WEBP, up to 5 MB.
export const runtime = "nodejs";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 5 * 1024 * 1024;

export async function PUT(request: Request) {
  if (!isAdminWrite(request)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const code = normalizeCode(url.searchParams.get("code") || "");
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!validCode(code)) return NextResponse.json({ ok: false, error: "invalid_code" }, { status: 400 });
  if (!TYPES.includes(mime)) return NextResponse.json({ ok: false, error: "bad_type" }, { status: 415 });
  const data = await request.arrayBuffer();
  if (!data.byteLength || data.byteLength > MAX) return NextResponse.json({ ok: false, error: "too_big" }, { status: 413 });
  // the bytes must really be that kind of image
  const b = new Uint8Array(data.slice(0, 12));
  const real = (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) || (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45);
  if (!real) return NextResponse.json({ ok: false, error: "bad_type" }, { status: 415 });
  const name = (url.searchParams.get("name") || code).slice(0, 200);
  if (!(await putImage(code, data, mime, name))) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
