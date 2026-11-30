// Certificate columns and values, shared by the server (lookup, Google fallback) and the admin page (Excel / CSV import).
// No Node-only imports here: this file is also bundled for the browser.

export interface CertificateRecord {
  code: string;
  name: string;
  program: string;
  issued: string;
  duration: string;
  method: string;
  facilitator: string;
  /** image file name as written in the sheet (used to match uploaded images); empty = file named after the code */
  imageRef: string;
}

// header aliases, compared lower-cased without accents/spaces
export const FIELDS: Record<keyof Omit<CertificateRecord, "imageRef"> | "image", string[]> = {
  code: ["certificate_number", "certificatenumber", "machungchi", "ma", "code"],
  name: ["name", "hovaten", "hoten", "hocvien"],
  program: ["program", "chuongtrinh", "khoahoc"],
  issued: ["graduated_date", "graduateddate", "ngaycap", "ngaytotnghiep", "date"],
  duration: ["training_duration", "trainingduration", "thoiluong"],
  method: ["method", "hinhthuc"],
  facilitator: ["facilitator", "giangvien", "trainer"],
  image: ["certificate_image", "certificateimage", "anhchungchi", "anh", "image"],
};

export const headerKey = (h: string) =>
  h.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z_]/g, "");

export const normalizeCode = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");

/** Codes as the lookup accepts them. */
export const validCode = (c: string) => !!c && c.length <= 40 && /^[A-Z0-9._/-]+$/.test(c);

// Dates may come as dd/mm/yyyy text, a spreadsheet serial number, or a Date (Excel import).
export function formatDate(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${String(v.getUTCDate()).padStart(2, "0")}/${String(v.getUTCMonth() + 1).padStart(2, "0")}/${v.getUTCFullYear()}`;
  }
  const s = String(v ?? "").trim();
  if (/^\d{5}$/.test(s)) return formatDate(new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000));
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

const text = (v: unknown) => (v instanceof Date ? formatDate(v) : String(v ?? "").trim());

/** Sheet rows to certificates, with columns matched by their header (any order). Rows without a code are skipped. */
export function mapRows(header: unknown[], body: unknown[][]): CertificateRecord[] {
  const headers = header.map((h) => headerKey(text(h)));
  const col = (f: keyof typeof FIELDS) => headers.findIndex((h) => FIELDS[f].includes(h));
  const idx = Object.fromEntries((Object.keys(FIELDS) as (keyof typeof FIELDS)[]).map((f) => [f, col(f)])) as Record<keyof typeof FIELDS, number>;
  const cell = (r: unknown[], f: keyof typeof FIELDS) => (idx[f] >= 0 ? r[idx[f]] : "");
  return body
    .filter((r) => text(cell(r, "code")))
    .map((r) => ({
      code: normalizeCode(text(cell(r, "code"))),
      name: text(cell(r, "name")),
      program: text(cell(r, "program")),
      issued: formatDate(cell(r, "issued")),
      duration: text(cell(r, "duration")),
      method: text(cell(r, "method")),
      facilitator: text(cell(r, "facilitator")).replace(/\s*\/\s*/g, ", "),
      imageRef: text(cell(r, "image")),
    }));
}

/** Which columns of a header row were recognised (for the import preview). */
export function recognisedColumns(header: unknown[]) {
  const headers = header.map((h) => headerKey(text(h)));
  return (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter((f) => headers.some((h) => FIELDS[f].includes(h)));
}

/** The certificate an image file belongs to: its name matches the sheet's image column, or it is named after the code. */
export function codeForImage(fileName: string, certs: Pick<CertificateRecord, "code" | "imageRef">[]): string | null {
  const name = fileName.split(/[\\/]/).pop()!.trim().toLowerCase();
  const bare = name.replace(/\.[a-z0-9]+$/, "");
  for (const c of certs) {
    const ref = c.imageRef.trim().toLowerCase();
    if (ref && (ref === name || ref.replace(/\.[a-z0-9]+$/, "") === bare)) return c.code;
  }
  const byCode = normalizeCode(bare);
  return certs.some((c) => c.code === byCode) ? byCode : null;
}

/** Minimal CSV parser: quotes, "" escapes, CRLF, BOM, and ";" or tab as separator when that is what the file uses. */
export function parseCsv(src: string): string[][] {
  const s = src.replace(/^﻿/, "");
  const first = s.split(/\r?\n/, 1)[0] || "";
  const count = (ch: string) => first.split(ch).length - 1;
  const sep = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
