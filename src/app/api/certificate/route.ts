import { NextResponse } from "next/server";
import { findCertificate, normalizeCode } from "@/lib/certificates";
import { rateLimited } from "@/lib/rate-limit";

// Looks up one certificate by its code. Rate-limited per IP so codes cannot be guessed in bulk.
export const runtime = "nodejs";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;

export async function GET(request: Request) {
  if (await rateLimited("cert", request, MAX_PER_WINDOW, WINDOW_MS)) return NextResponse.json({ ok: false, error: "too_many_requests" }, { status: 429 });

  const code = normalizeCode(new URL(request.url).searchParams.get("code") || "");
  if (!code || code.length > 40 || !/^[A-Z0-9._/-]+$/.test(code)) {
    return NextResponse.json({ ok: false, error: "invalid_code" }, { status: 400 });
  }
  try {
    const cert = await findCertificate(code);
    if (!cert) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    const { imageId, ...data } = cert as typeof cert & { updatedAt?: string };
    return NextResponse.json(
      {
        ok: true,
        certificate: {
          ...data,
          image: imageId === "demo" ? "/images/demo-certificate.webp" : imageId === "blobs" ? `/api/certificate/image?code=${encodeURIComponent(data.code)}&v=${encodeURIComponent(data.updatedAt || "")}` : imageId ? `/api/certificate/image?id=${imageId}` : null,
        },
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    console.error("certificate lookup failed", err);
    // only a short failure kind, never the message (it can echo env values)
    const msg = err instanceof Error ? err.message : "";
    const detail = /^(apps_script_\w+|google_\w+)/.exec(msg)?.[1] || (/parse URL/i.test(msg) ? "bad_script_url" : "fetch_failed");
    return NextResponse.json({ ok: false, error: "unavailable", detail }, { status: 503 });
  }
}
