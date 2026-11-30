// Certificates, their images and the website's leads, kept in Netlify Blobs (store "certificates") of this site.
// Managed on the admin page /quan-tri. Off Netlify (local `npm run dev`) the same data lives in memory.
//
//   cert/<CODE>         one certificate (JSON) — one key each, so saving one never overwrites another
//   img/<CODE>          its image (metadata: mime, name)
//   settings.json       { googleFallback }
//   leads/<time>-<id>   one form submission each
//
// Stays on @netlify/blobs 8: version 11 hangs inside Next.js when a key does not exist yet (checked locally).
import type { CertificateRecord } from "./cert-fields";

export interface StoredCertificate extends CertificateRecord {
  hasImage: boolean;
  updatedAt: string;
}
export interface CertSettings {
  /** while true, a code that is not stored here is still looked up in the old Google Sheet (and then copied here) */
  googleFallback: boolean;
}
export interface Lead {
  id: string;
  at: string;
  form: string;
  rows: { label: string; value: string }[];
  delivered: boolean;
}

type BlobStore = {
  get(key: string, o?: { type: "arrayBuffer" | "json" | "text" }): Promise<any>;
  getWithMetadata(key: string, o?: { type: "arrayBuffer" | "json" }): Promise<{ data: any; metadata: Record<string, unknown> } | null>;
  set(key: string, v: ArrayBuffer | string, o?: { metadata?: Record<string, unknown> }): Promise<unknown>;
  setJSON(key: string, v: unknown): Promise<unknown>;
  delete(key: string): Promise<void>;
  list(o?: { prefix?: string }): Promise<{ blobs: { key: string }[] }>;
};

const ON_NETLIFY = Boolean(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);
let storeP: Promise<BlobStore | null> | null = null;
function store(): Promise<BlobStore | null> {
  if (!ON_NETLIFY) return Promise.resolve(null);
  storeP ??= import("@netlify/blobs").then(({ getStore }) => getStore({ name: "certificates", consistency: "strong" }) as unknown as BlobStore);
  return storeP;
}

// local development: an in-memory stand-in (lost on restart)
const mem = {
  certs: new Map<string, StoredCertificate>(),
  imgs: new Map<string, { data: ArrayBuffer; mime: string; name: string }>(),
  leads: new Map<string, Lead>(),
  settings: null as CertSettings | null,
};
const DEFAULT_SETTINGS: CertSettings = { googleFallback: true };

/** Runs `fn` over `items`, `n` at a time. */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

export async function getCertificate(code: string): Promise<StoredCertificate | null> {
  const s = await store();
  if (!s) return mem.certs.get(code) || null;
  return ((await s.get(`cert/${code}`, { type: "json" })) as StoredCertificate | null) || null;
}

export async function listCertificates(): Promise<{ items: StoredCertificate[]; settings: CertSettings }> {
  const s = await store();
  const settings = await getSettings();
  if (!s) return { items: [...mem.certs.values()].sort((a, b) => a.code.localeCompare(b.code)), settings };
  const { blobs } = await s.list({ prefix: "cert/" });
  const items = (await pool(blobs.map((b) => b.key), 25, (k) => s.get(k, { type: "json" }) as Promise<StoredCertificate | null>)).filter((x): x is StoredCertificate => !!x);
  return { items: items.sort((a, b) => a.code.localeCompare(b.code)), settings };
}

export async function getSettings(): Promise<CertSettings> {
  const s = await store();
  if (!s) return mem.settings || DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(((await s.get("settings.json", { type: "json" })) as Partial<CertSettings> | null) || {}) };
}
export async function setSettings(patch: Partial<CertSettings>): Promise<CertSettings> {
  const next = { ...(await getSettings()), ...patch };
  const s = await store();
  if (s) await s.setJSON("settings.json", next); else mem.settings = next;
  return next;
}

async function saveOne(c: StoredCertificate) {
  const s = await store();
  if (s) await s.setJSON(`cert/${c.code}`, c); else mem.certs.set(c.code, c);
}

/** Adds or replaces certificates (an import or one edit). Returns how many were new and how many replaced. */
export async function upsertCertificates(list: CertificateRecord[]): Promise<{ added: number; updated: number }> {
  const now = new Date().toISOString();
  let added = 0, updated = 0;
  await pool(list, 20, async (c) => {
    const prev = await getCertificate(c.code);
    prev ? updated++ : added++;
    await saveOne({ ...c, hasImage: prev?.hasImage || false, updatedAt: now });
  });
  return { added, updated };
}

export async function deleteCertificate(code: string): Promise<boolean> {
  const existed = !!(await getCertificate(code));
  const s = await store();
  if (s) { await s.delete(`cert/${code}`); await s.delete(`img/${code}`); }
  else { mem.certs.delete(code); mem.imgs.delete(code); }
  return existed;
}

export async function putImage(code: string, data: ArrayBuffer, mime: string, name: string): Promise<boolean> {
  const c = await getCertificate(code);
  if (!c) return false;
  const s = await store();
  if (s) await s.set(`img/${code}`, data, { metadata: { mime, name } });
  else mem.imgs.set(code, { data, mime, name });
  await saveOne({ ...c, hasImage: true, updatedAt: new Date().toISOString() });
  return true;
}

export async function getImage(code: string): Promise<{ data: ArrayBuffer; mime: string } | null> {
  const s = await store();
  if (!s) { const m = mem.imgs.get(code); return m ? { data: m.data, mime: m.mime } : null; }
  const r = await s.getWithMetadata(`img/${code}`, { type: "arrayBuffer" });
  return r ? { data: r.data as ArrayBuffer, mime: String(r.metadata?.mime || "image/jpeg") } : null;
}

// ---------- leads (website form submissions) ----------
export async function saveLead(form: string, rows: Lead["rows"]): Promise<Lead> {
  const at = new Date().toISOString();
  const lead: Lead = { id: `${at.replace(/[-:.TZ]/g, "")}-${Math.random().toString(36).slice(2, 8)}`, at, form, rows, delivered: false };
  const s = await store();
  if (s) await s.setJSON(`leads/${lead.id}`, lead); else mem.leads.set(lead.id, lead);
  return lead;
}
export async function markLeadDelivered(lead: Lead) {
  const done = { ...lead, delivered: true };
  const s = await store();
  if (s) await s.setJSON(`leads/${lead.id}`, done); else mem.leads.set(lead.id, done);
}
/** Newest first. */
export async function listLeads(limit = 500): Promise<Lead[]> {
  const s = await store();
  if (!s) return [...mem.leads.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, limit);
  const { blobs } = await s.list({ prefix: "leads/" });
  const keys = blobs.map((b) => b.key).sort().reverse().slice(0, limit);
  return (await pool(keys, 20, (k) => s.get(k, { type: "json" }) as Promise<Lead | null>)).filter((x): x is Lead => !!x);
}
export async function deleteLead(id: string) {
  if (!/^[\w-]{6,60}$/.test(id)) return;
  const s = await store();
  if (s) await s.delete(`leads/${id}`); else mem.leads.delete(id);
}
