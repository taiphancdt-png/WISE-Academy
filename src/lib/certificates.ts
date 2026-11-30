import { createSign } from "node:crypto";
import { mapRows, normalizeCode } from "./cert-fields";
import { getCertificate, getSettings, putImage, upsertCertificates } from "./cert-store";

export { normalizeCode };

// Certificates live in Netlify Blobs of this site (src/lib/cert-store.ts) and are managed on the admin page /quan-tri
// (add / edit, Excel or CSV import, certificate images).
//
// The old source, a Google Sheet + Drive folder, is still asked while the admin page's "Google fallback" is on:
// a code not yet stored here is looked up there and, when found, copied here with its image. Once everything is
// imported the fallback is switched off and Google is no longer used.
//
// Old source environment (only needed while the fallback is on):
//   GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, CERT_SHEET_ID, CERT_SHEET_RANGE, CERT_DRIVE_FOLDER_ID
//   or CERT_APPS_SCRIPT_URL + CERT_APPS_SCRIPT_KEY (docs/certificate-apps-script.gs)

export interface Certificate {
  code: string;
  name: string;
  program: string;
  issued: string;
  duration: string;
  method: string;
  facilitator: string;
  imageId: string | null;
}

const SCOPES = "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.readonly";


// Drive links come in several shapes: /file/d/<id>/view, open?id=<id>, uc?id=<id>, or the bare id.
export function driveId(link: string): string | null {
  const s = link.trim();
  if (!s) return null;
  const m = s.match(/\/d\/([\w-]{20,})/) || s.match(/[?&]id=([\w-]{20,})/);
  if (m) return m[1];
  return /^[\w-]{20,}$/.test(s) ? s : null;
}

const useScript = () => Boolean(process.env.CERT_APPS_SCRIPT_URL && process.env.CERT_APPS_SCRIPT_KEY);

export function isConfigured() {
  return useScript() || Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY && process.env.CERT_SHEET_ID);
}

// env values pasted into a hosting dashboard often carry spaces or quotes
const envClean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "").trim();

async function callScript<T>(params: Record<string, string>): Promise<T> {
  const base = envClean(process.env.CERT_APPS_SCRIPT_URL);
  const url = `${base}?${new URLSearchParams({ ...params, key: envClean(process.env.CERT_APPS_SCRIPT_KEY) })}`;
  const res = await fetch(url, { cache: "no-store", redirect: "follow" });
  const text = await res.text();
  if (!res.ok) throw new Error(`apps_script_${res.status}: ${text.slice(0, 120)}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`apps_script_not_json: ${text.slice(0, 120)}`);
  }
}

let token: { value: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!;
  const key = process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: email,
    scope: SCOPES,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!res.ok) throw new Error(`google_token_${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return token.value;
}

// The sheet is cached briefly so a burst of lookups does not hit the Google API each time.
let cache: { rows: Certificate[]; at: number } | null = null;
const CACHE_MS = 60_000;

async function loadRows(): Promise<Certificate[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  const range = encodeURIComponent(process.env.CERT_SHEET_RANGE || "Certificates!A:Z");
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${process.env.CERT_SHEET_ID}/values/${range}`, {
    headers: { authorization: `Bearer ${await accessToken()}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`google_sheet_${res.status}`);
  const { values = [] } = (await res.json()) as { values?: string[][] };
  const rows = mapRows(values[0] || [], values.slice(1));
  const files = await listFolder();
  const resolved: Certificate[] = rows.map(({ imageRef, ...c }) => ({ ...c, imageId: resolveImage(imageRef, c.code, files) }));
  cache = { rows: resolved, at: Date.now() };
  return resolved;
}

// Image files in the certificate folder, by lower-case name and by name without extension.
async function listFolder(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const folder = process.env.CERT_DRIVE_FOLDER_ID;
  if (!folder) return map;
  let pageToken = "";
  do {
    const q = encodeURIComponent(`'${folder}' in parents and trashed = false and mimeType contains 'image/'`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? `&pageToken=${pageToken}` : ""}`,
      { headers: { authorization: `Bearer ${await accessToken()}` }, cache: "no-store" },
    );
    if (!res.ok) throw new Error(`google_drive_${res.status}`);
    const json = (await res.json()) as { files?: { id: string; name: string }[]; nextPageToken?: string };
    for (const f of json.files || []) {
      const name = f.name.trim().toLowerCase();
      map.set(name, f.id);
      map.set(name.replace(/\.[a-z0-9]+$/, ""), f.id);
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);
  return map;
}

function resolveImage(ref: string, code: string, files: Map<string, string>): string | null {
  if (ref) {
    const byName = files.get(ref.toLowerCase()) || files.get(ref.toLowerCase().replace(/\.[a-z0-9]+$/, ""));
    if (byName) return byName;
    return driveId(ref);
  }
  return files.get(code.toLowerCase()) || null;
}

// Demo record so the page can be tried before Google is connected (only when the env is not set).
const DEMO: Certificate = {
  code: "WISE-DEMO-0001",
  name: "Nguyễn Văn A",
  program: "Lean Six Sigma Yellow Belt",
  issued: "01/10/2026",
  duration: "108 hours",
  method: "Face-to-Face",
  facilitator: "WISE Academy",
  imageId: "demo",
};

// The old Google source: one certificate by code (or null).
async function findInGoogle(c: string): Promise<Certificate | null> {
  if (useScript()) {
    const r = await callScript<{ ok: boolean; headers?: string[]; row?: string[]; imageId?: string | null }>({ code: c });
    if (!r.ok || !r.headers || !r.row) return null;
    const [found] = mapRows(r.headers, [r.row]);
    if (!found || found.code !== c) return null;
    const { imageRef: _ref, ...cert } = found;
    return { ...cert, imageId: r.imageId || null };
  }
  return (await loadRows()).find((r) => r.code === c) || null;
}

/** imageId: "blobs" = stored here (served by code), a Drive id = old source, "demo", or null. */
export async function findCertificate(code: string): Promise<Certificate | null> {
  const c = normalizeCode(code);
  const stored = await getCertificate(c);
  if (stored) {
    const { imageRef: _r, hasImage, ...cert } = stored; // updatedAt stays: it versions the image URL
    return { ...cert, imageId: hasImage ? "blobs" : null };
  }
  if (!isConfigured()) return c === DEMO.code ? DEMO : null;
  if (!(await getSettings()).googleFallback) return null;
  const found = await findInGoogle(c);
  if (found) await copyHere(found).catch((e) => console.error("[certificate] copy from Google failed", e));
  return found;
}

// a certificate found in the old source is kept here from now on, with its image
async function copyHere(cert: Certificate) {
  const { imageId, ...rest } = cert;
  await upsertCertificates([{ ...rest, imageRef: "" }]);
  if (!imageId) return;
  const res = await fetchImage(imageId);
  if (!res) return;
  const mime = res.headers.get("content-type") || "image/jpeg";
  await putImage(cert.code, await res.arrayBuffer(), mime, `${cert.code}`);
}

// Streams a certificate image from Drive; only ids that belong to a certificate row are served.
export async function fetchImage(id: string): Promise<Response | null> {
  if (!isConfigured()) return null;
  if (useScript()) {
    const r = await callScript<{ ok: boolean; mime?: string; data?: string }>({ image: id });
    if (!r.ok || !r.data) return null;
    return new Response(Buffer.from(r.data, "base64"), { headers: { "content-type": r.mime || "image/jpeg" } });
  }
  const rows = await loadRows();
  if (!rows.some((r) => r.imageId === id)) return null;
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, {
    headers: { authorization: `Bearer ${await accessToken()}` },
  });
  return res.ok ? res : null;
}
