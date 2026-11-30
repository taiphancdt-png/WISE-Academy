import { fetchImage } from "@/lib/certificates";
import { normalizeCode, validCode } from "@/lib/cert-fields";
import { getImage } from "@/lib/cert-store";
import { rateLimited } from "@/lib/rate-limit";

// Serves a certificate image: ?code= from Netlify Blobs, or ?id= from the old Google Drive folder (only images listed in the sheet).
export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") || "";
  const code = normalizeCode(params.get("code") || "");
  if (!validCode(code) && !/^[\w-]{20,80}$/.test(id)) return new Response("Bad request", { status: 400 });
  if (await rateLimited("cert-img", request, 60, 10 * 60 * 1000)) return new Response("Too many requests", { status: 429 });
  if (validCode(code)) {
    try {
      const img = await getImage(code);
      if (!img) return new Response("Not found", { status: 404 });
      return new Response(img.data, { headers: { "content-type": img.mime, "cache-control": "private, max-age=600", "x-content-type-options": "nosniff" } });
    } catch {
      return new Response("Unavailable", { status: 503 });
    }
  }
  try {
    const res = await fetchImage(id);
    if (!res) return new Response("Not found", { status: 404 });
    return new Response(res.body, {
      headers: {
        "content-type": res.headers.get("content-type") || "image/jpeg",
        "cache-control": "private, max-age=600",
      },
    });
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
}
