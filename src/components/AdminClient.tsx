"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { codeForImage, mapRows, normalizeCode, parseCsv, recognisedColumns, validCode, type CertificateRecord } from "@/lib/cert-fields";

// /quan-tri: certificates kept in Netlify Blobs (list, add / edit, Excel or CSV import, images),
// the website's form submissions, and the switch that stops asking the old Google Sheet.

interface Cert extends CertificateRecord { hasImage: boolean; updatedAt: string }
interface Lead { id: string; at: string; form: string; rows: { label: string; value: string }[]; delivered: boolean }
type Tab = "certs" | "import" | "leads" | "settings";

const EMPTY: CertificateRecord = { code: "", name: "", program: "", issued: "", duration: "", method: "", facilitator: "", imageRef: "" };
const LABELS: [keyof CertificateRecord, string, string?][] = [
  ["code", "Mã chứng chỉ", "VD: WISELSSGB-K2501-001-F"],
  ["name", "Họ và tên"],
  ["program", "Chương trình"],
  ["issued", "Ngày cấp", "dd/mm/yyyy"],
  ["duration", "Thời lượng", "VD: 108 hours"],
  ["method", "Hình thức", "VD: Face-to-Face"],
  ["facilitator", "Giảng viên"],
];
const ERR: Record<string, string> = {
  wrong_password: "Sai mật khẩu.",
  too_many_requests: "Thử quá nhiều lần. Vui lòng đợi 15 phút rồi thử lại.",
  not_configured: "Chưa đặt mật khẩu quản trị (ADMIN_PASSWORD) trên Netlify.",
  unauthorized: "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.",
  invalid_code: "Mã chứng chỉ chỉ gồm chữ, số và . _ / - (tối đa 40 ký tự).",
  too_big: "Ảnh lớn hơn 5 MB.",
  bad_type: "Chỉ nhận ảnh JPG, PNG hoặc WEBP.",
  not_found: "Không tìm thấy chứng chỉ.",
  certs_busy: "Đang có người khác lưu cùng lúc. Vui lòng thử lại.",
};
const msg = (e: unknown) => ERR[(e as Error)?.message] || (e as Error)?.message || "Có lỗi, vui lòng thử lại.";

async function call<T = Record<string, unknown>>(url: string, init: RequestInit = {}): Promise<T> {
  const write = init.method && init.method !== "GET";
  const res = await fetch(url, { ...init, cache: "no-store", headers: { ...(write ? { "x-wise-admin": "1" } : {}), ...(init.headers || {}) } });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !json.ok) throw new Error(json.error || `http_${res.status}`);
  return json as T;
}
const postJson = (url: string, body: unknown, method = "POST") =>
  call(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// shrink a photo that is over the upload limit (keeps it sharp enough to read)
async function fitImage(file: File): Promise<Blob> {
  if (file.size <= 4.5 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b || file), "image/jpeg", 0.88));
}
async function uploadImage(code: string, file: File) {
  const body = await fitImage(file);
  await call(`/api/admin/image?code=${encodeURIComponent(code)}&name=${encodeURIComponent(file.name)}`, { method: "PUT", headers: { "content-type": body.type || file.type }, body });
}

const btn = "inline-flex items-center justify-center gap-2 rounded-full px-5 min-h-[44px] text-sm font-semibold transition-colors disabled:opacity-60";
const primary = `${btn} bg-[#002F5B] hover:bg-[#001E38] text-white`;
const secondary = `${btn} bg-white text-[#002F5B] ring-1 ring-[#002F5B]/25 hover:bg-[#EBF3FA]`;
const danger = `${btn} bg-white text-[#B42318] ring-1 ring-[#B42318]/40 hover:bg-[#FEF3F2]`;
const input = "w-full rounded-xl border border-slate-300 bg-white px-4 min-h-[44px] text-[15px] text-[#102A43] outline-none focus:border-[#002F5B] focus:ring-2 focus:ring-[#002F5B]/20";
const card = "rounded-3xl bg-white p-5 sm:p-7 shadow-[0_24px_50px_-30px_rgba(0,47,91,0.45)] ring-1 ring-[#002F5B]/[0.06]";

export default function AdminClient() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [configured, setConfigured] = useState(true);
  const [tab, setTab] = useState<Tab>("certs");
  const [certs, setCerts] = useState<Cert[]>([]);
  const [fallback, setFallback] = useState(true);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  const say = (text: string, error = false) => setNote({ text, error });
  const fail = useCallback((e: unknown) => {
    if ((e as Error)?.message === "unauthorized") setState("out");
    setNote({ text: msg(e), error: true });
  }, []);

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([
        call<{ items: Cert[]; settings: { googleFallback: boolean } }>("/api/admin/certificates"),
        call<{ settings: { googleFallback: boolean }; googleConnected: boolean }>("/api/admin/settings"),
      ]);
      setCerts(c.items); setFallback(s.settings.googleFallback); setGoogleConnected(s.googleConnected);
    } catch (e) { fail(e); }
  }, [fail]);

  useEffect(() => {
    call<{ signedIn: boolean; configured: boolean }>("/api/admin/login")
      .then((r) => { setConfigured(r.configured); setState(r.signedIn ? "in" : "out"); })
      .catch(() => setState("out"));
  }, []);
  useEffect(() => { if (state === "in") load(); }, [state, load]);

  if (state === "loading") return <p className="text-[#486581]" role="status">Đang tải…</p>;
  if (state === "out") return <Login configured={configured} onIn={() => { setNote(null); setState("in"); }} />;

  const TABS: [Tab, string][] = [["certs", "Chứng chỉ"], ["import", "Nhập từ Excel"], ["leads", "Khách đăng ký"], ["settings", "Nguồn dữ liệu"]];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#002F5B]">Quản trị website</h1>
          <p className="text-[#486581] text-sm mt-1">Dữ liệu lưu trên Netlify (Netlify Blobs) của website.</p>
        </div>
        <button className={secondary} onClick={async () => { await call("/api/admin/logout", { method: "POST" }).catch(() => {}); setState("out"); }}>Đăng xuất</button>
      </div>
      <div role="tablist" aria-label="Mục quản trị" className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-full bg-[#EBF3FA] p-1 mb-6">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setNote(null); }}
            className={`whitespace-nowrap rounded-full px-4 min-h-[44px] text-sm font-semibold ${tab === k ? "bg-[#002F5B] text-white" : "text-[#002F5B] hover:bg-white"}`}>{label}</button>
        ))}
      </div>
      {note && (
        <div role={note.error ? "alert" : "status"} className={`mb-5 rounded-2xl px-4 py-3 text-sm ${note.error ? "bg-[#FEF3F2] text-[#B42318]" : "bg-[#ECFDF3] text-[#05603A]"}`}>{note.text}</div>
      )}
      {tab === "certs" && <CertList certs={certs} reload={load} say={say} fail={fail} />}
      {tab === "import" && <Import certs={certs} reload={load} say={say} fail={fail} />}
      {tab === "leads" && <Leads say={say} fail={fail} />}
      {tab === "settings" && <Settings fallback={fallback} googleConnected={googleConnected} count={certs.length} withImage={certs.filter((c) => c.hasImage).length}
        onChange={async (v) => { try { await postJson("/api/admin/settings", { googleFallback: v }, "PUT"); setFallback(v); say(v ? "Đã bật lại tra cứu Google." : "Đã ngừng dùng Google. Tra cứu chỉ dùng dữ liệu trên Netlify."); } catch (e) { fail(e); } }} />}
    </div>
  );
}

function Login({ configured, onIn }: { configured: boolean; onIn: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className={`${card} max-w-md mx-auto`} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr("");
      try { await postJson("/api/admin/login", { password: pw }); onIn(); } catch (er) { setErr(msg(er)); } finally { setBusy(false); }
    }}>
      <h1 className="text-2xl font-bold text-[#002F5B]">Đăng nhập quản trị</h1>
      <p className="text-sm text-[#486581] mt-1 mb-5">Dành cho nhân viên WISE Academy.</p>
      {!configured && <p className="mb-4 text-sm text-[#B42318]" role="alert">{ERR.not_configured}</p>}
      <label htmlFor="adm-pw" className="block text-sm font-semibold text-[#002F5B] mb-2">Mật khẩu</label>
      <input id="adm-pw" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
      {err && <p className="mt-3 text-sm text-[#B42318]" role="alert">{err}</p>}
      <button className={`${primary} w-full mt-5`} disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
    </form>
  );
}

function CertList({ certs, reload, say, fail }: { certs: Cert[]; reload: () => Promise<void>; say: (t: string) => void; fail: (e: unknown) => void }) {
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Cert | "new" | null>(null);
  const [limit, setLimit] = useState(100);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? certs.filter((c) => `${c.code} ${c.name} ${c.program}`.toLowerCase().includes(s)) : certs;
  }, [certs, q]);
  return (
    <div className={`grid gap-6 ${edit ? "lg:grid-cols-[minmax(0,1fr)_380px]" : ""}`}>
      <div className={card}>
        <div className="flex flex-wrap gap-3 items-center mb-4">
          <label htmlFor="adm-q" className="sr-only">Tìm chứng chỉ</label>
          <input id="adm-q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(100); }} placeholder="Tìm theo mã, tên, chương trình" className={`${input} flex-1 min-w-[200px]`} />
          <button className={primary} onClick={() => setEdit("new")}>Thêm chứng chỉ</button>
        </div>
        <p className="text-sm text-[#486581] mb-3">{shown.length} / {certs.length} chứng chỉ · {certs.filter((c) => c.hasImage).length} có ảnh</p>
        {certs.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-semibold text-[#102A43]">Chưa có chứng chỉ nào trên Netlify</p>
            <p className="text-sm text-[#486581] mt-1">Vào mục “Nhập từ Excel” để nhập danh sách hiện có, hoặc thêm từng chứng chỉ.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[#486581]"><th className="px-2 py-2 font-semibold">Mã</th><th className="px-2 py-2 font-semibold">Học viên</th><th className="px-2 py-2 font-semibold hidden md:table-cell">Chương trình</th><th className="px-2 py-2 font-semibold hidden sm:table-cell">Ngày cấp</th><th className="px-2 py-2 font-semibold">Ảnh</th></tr></thead>
              <tbody>
                {shown.slice(0, limit).map((c) => (
                  <tr key={c.code} className={`border-t border-slate-100 ${edit !== "new" && edit?.code === c.code ? "bg-[#EBF3FA]" : ""}`}>
                    <td className="px-2 py-1"><button className="text-left font-semibold text-[#002F5B] underline-offset-2 hover:underline min-h-[44px] break-all" onClick={() => setEdit(c)}>{c.code}</button></td>
                    <td className="px-2 py-1 text-[#102A43]">{c.name}</td>
                    <td className="px-2 py-1 text-[#243B53] hidden md:table-cell">{c.program}</td>
                    <td className="px-2 py-1 text-[#243B53] hidden sm:table-cell whitespace-nowrap">{c.issued}</td>
                    <td className="px-2 py-1 text-[#243B53]">{c.hasImage ? "Có" : "Chưa"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length > limit && <div className="text-center mt-4"><button className={secondary} onClick={() => setLimit(limit + 200)}>Xem thêm</button></div>}
          </div>
        )}
      </div>
      {edit && <Editor key={edit === "new" ? "new" : edit.code} cert={edit === "new" ? null : edit} onClose={() => setEdit(null)}
        onSaved={async (t, c) => { say(t); await reload(); setEdit(c); }} fail={fail} />}
    </div>
  );
}

function Editor({ cert, onClose, onSaved, fail }: { cert: Cert | null; onClose: () => void; onSaved: (t: string, c: Cert | null) => Promise<void>; fail: (e: unknown) => void }) {
  const [v, setV] = useState<CertificateRecord>(cert ? { ...cert } : { ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isNew = !cert;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeCode(v.code);
    if (!validCode(code)) return fail(new Error("invalid_code"));
    setBusy(true);
    try {
      await postJson("/api/admin/certificates", { items: [{ ...v, code }] });
      const file = fileRef.current?.files?.[0];
      if (file) await uploadImage(code, file);
      await onSaved(isNew ? `Đã thêm chứng chỉ ${code}.` : `Đã lưu chứng chỉ ${code}.`, null);
    } catch (er) { fail(er); } finally { setBusy(false); }
  };
  return (
    <form className={`${card} self-start`} onSubmit={save}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-[#002F5B]">{isNew ? "Thêm chứng chỉ" : "Sửa chứng chỉ"}</h2>
        <button type="button" className={secondary} onClick={onClose}>Đóng</button>
      </div>
      <div className="grid gap-3">
        {LABELS.map(([k, label, ph]) => (
          <div key={k}>
            <label htmlFor={`f-${k}`} className="block text-sm font-semibold text-[#002F5B] mb-1">{label}{k === "code" || k === "name" ? " *" : ""}</label>
            <input id={`f-${k}`} value={v[k]} placeholder={ph} required={k === "code" || k === "name"} readOnly={!isNew && k === "code"}
              onChange={(e) => setV({ ...v, [k]: e.target.value })} className={`${input} ${!isNew && k === "code" ? "bg-slate-50" : ""}`} />
          </div>
        ))}
        <div>
          <label htmlFor="f-img" className="block text-sm font-semibold text-[#002F5B] mb-1">Ảnh chứng chỉ {cert?.hasImage ? "(đã có, chọn ảnh khác để thay)" : ""}</label>
          <input id="f-img" ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm text-[#243B53] file:mr-3 file:rounded-full file:border-0 file:bg-[#EBF3FA] file:px-4 file:py-2 file:font-semibold file:text-[#002F5B]" />
          {cert?.hasImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/certificate/image?code=${encodeURIComponent(cert.code)}&v=${encodeURIComponent(cert.updatedAt)}`} alt={`Ảnh chứng chỉ ${cert.code}`} className="mt-3 rounded-xl ring-1 ring-slate-200 max-h-56 object-contain" />
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-3 mt-5">
        <button className={primary} disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</button>
        {!isNew && !confirmDel && <button type="button" className={danger} onClick={() => setConfirmDel(true)}>Xoá</button>}
      </div>
      {confirmDel && cert && (
        <div className="mt-4 rounded-2xl bg-[#FEF3F2] p-4" role="alertdialog" aria-label="Xác nhận xoá">
          <p className="text-sm text-[#7A271A]">Xoá chứng chỉ <b>{cert.code}</b> và ảnh của nó? Không khôi phục lại được, và mã này sẽ không tra cứu được nữa.</p>
          <div className="flex gap-3 mt-3">
            <button type="button" className={danger} disabled={busy} onClick={async () => {
              setBusy(true);
              try { await call(`/api/admin/certificates?code=${encodeURIComponent(cert.code)}`, { method: "DELETE" }); await onSaved(`Đã xoá chứng chỉ ${cert.code}.`, null); }
              catch (e) { fail(e); } finally { setBusy(false); }
            }}>Xoá hẳn</button>
            <button type="button" className={secondary} onClick={() => setConfirmDel(false)}>Giữ lại</button>
          </div>
        </div>
      )}
    </form>
  );
}

function Import({ certs, reload, say, fail }: { certs: Cert[]; reload: () => Promise<void>; say: (t: string) => void; fail: (e: unknown) => void }) {
  const [rows, setRows] = useState<CertificateRecord[] | null>(null);
  const [cols, setCols] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [unmatched, setUnmatched] = useState<string[]>([]);

  async function readTable(file: File) {
    setRows(null); setProgress(""); setFileName(file.name);
    try {
      let table: unknown[][];
      if (/\.csv$/i.test(file.name)) table = parseCsv(await file.text());
      else {
        const { default: readXlsx } = await import("read-excel-file/browser");
        const sheets = (await readXlsx(file)) as unknown as { sheet: string; data: unknown[][] }[];
        const pick = sheets.find((s) => /certificate|chung chi|chứng chỉ/i.test(s.sheet) && s.data.length)
          || sheets.find((s) => s.data.length && recognisedColumns(s.data[0]).includes("code")) || sheets[0];
        table = pick?.data || [];
      }
      const header = table[0] || [];
      const found = recognisedColumns(header);
      if (!found.includes("code") || !found.includes("name")) throw new Error("Không thấy cột “Mã chứng chỉ” (certificate_number) và “Họ và tên” (name) ở dòng đầu của file.");
      setCols(found); setRows(mapRows(header, table.slice(1)).filter((r) => validCode(r.code)));
    } catch (e) { fail(e); }
  }

  const known = useMemo(() => new Set(certs.map((c) => c.code)), [certs]);
  const fresh = rows?.filter((r) => !known.has(r.code)).length || 0;

  async function importRows() {
    if (!rows?.length) return;
    setBusy(true);
    try {
      let added = 0, updated = 0;
      for (let i = 0; i < rows.length; i += 200) {
        setProgress(`Đang lưu ${Math.min(i + 200, rows.length)} / ${rows.length}…`);
        const r = await postJson("/api/admin/certificates", { items: rows.slice(i, i + 200) }) as { added: number; updated: number };
        added += r.added; updated += r.updated;
      }
      setProgress(""); setRows(null); await reload();
      say(`Đã nhập ${added} chứng chỉ mới, cập nhật ${updated} chứng chỉ có sẵn. Bước tiếp: tải ảnh lên ở bên dưới.`);
    } catch (e) { fail(e); setProgress(""); } finally { setBusy(false); }
  }

  async function importImages(files: FileList) {
    const list = [...files].filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (!list.length) return fail(new Error("Không có file ảnh JPG, PNG hoặc WEBP."));
    setBusy(true); setUnmatched([]);
    const miss: string[] = [];
    let done = 0, failed = 0;
    for (const f of list) {
      const code = codeForImage(f.name, certs);
      if (!code) { miss.push(f.name); continue; }
      setProgress(`Đang tải ảnh ${done + failed + 1} / ${list.length - miss.length}: ${f.name}`);
      try { await uploadImage(code, f); done++; } catch { failed++; miss.push(`${f.name} (lỗi khi tải)`); }
    }
    setProgress(""); setUnmatched(miss); setBusy(false); await reload();
    say(`Đã tải ${done} ảnh lên${failed ? `, ${failed} ảnh lỗi` : ""}${miss.length - failed > 0 ? `, ${miss.length - failed} ảnh không khớp mã nào` : ""}.`);
  }

  return (
    <div className="grid gap-6">
      <section className={card} aria-labelledby="imp-1">
        <h2 id="imp-1" className="text-lg font-bold text-[#002F5B]">1. Danh sách chứng chỉ (Excel .xlsx hoặc .csv)</h2>
        <p className="text-sm text-[#486581] mt-1 mb-4">Từ Google Sheet cũ: <i>File → Tải xuống → Microsoft Excel (.xlsx)</i>. Dòng đầu là tiêu đề cột, như mẫu đang dùng: certificate_number, name, program, graduated_date, training_duration, method, facilitator, certificate_image (hoặc tiêu đề tiếng Việt). Mã đã có sẽ được cập nhật, không bị trùng.</p>
        <label htmlFor="imp-file" className="sr-only">Chọn file Excel hoặc CSV</label>
        <input id="imp-file" type="file" accept=".xlsx,.csv" disabled={busy} onChange={(e) => e.target.files?.[0] && readTable(e.target.files[0])}
          className="block w-full text-sm text-[#243B53] file:mr-3 file:rounded-full file:border-0 file:bg-[#002F5B] file:px-5 file:py-2.5 file:font-semibold file:text-white" />
        {rows && (
          <div className="mt-5">
            <p className="text-sm text-[#102A43]"><b>{fileName}</b>: {rows.length} chứng chỉ ({fresh} mới, {rows.length - fresh} đã có). Cột nhận ra: {cols.join(", ")}.</p>
            <div className="overflow-x-auto mt-3"><table className="w-full text-sm"><tbody>
              {rows.slice(0, 5).map((r) => <tr key={r.code} className="border-t border-slate-100"><td className="py-2 pr-3 font-semibold text-[#002F5B]">{r.code}</td><td className="py-2 pr-3">{r.name}</td><td className="py-2 pr-3 hidden sm:table-cell">{r.program}</td><td className="py-2">{r.issued}</td></tr>)}
            </tbody></table></div>
            <button className={`${primary} mt-4`} disabled={busy || !rows.length} onClick={importRows}>Nhập {rows.length} chứng chỉ</button>
          </div>
        )}
      </section>
      <section className={card} aria-labelledby="imp-2">
        <h2 id="imp-2" className="text-lg font-bold text-[#002F5B]">2. Ảnh chứng chỉ</h2>
        <p className="text-sm text-[#486581] mt-1 mb-4">Từ thư mục Drive cũ: chọn tất cả ảnh → Tải xuống, giải nén, rồi chọn cả thư mục hoặc nhiều ảnh ở đây. Ảnh được ghép theo cột ảnh trong file Excel, hoặc theo tên file trùng mã chứng chỉ (VD: WISELF-K2501-001.jpg). Ảnh lớn hơn 5 MB được tự thu nhỏ.</p>
        <div className="flex flex-wrap gap-3">
          <label className={`${secondary} cursor-pointer`}>Chọn nhiều ảnh<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || !certs.length} onChange={(e) => e.target.files && importImages(e.target.files)} /></label>
          <label className={`${secondary} cursor-pointer`}>Chọn cả thư mục<input type="file" multiple className="sr-only" disabled={busy || !certs.length}
            ref={(el) => { if (el) el.setAttribute("webkitdirectory", ""); }} onChange={(e) => e.target.files && importImages(e.target.files)} /></label>
        </div>
        {!certs.length && <p className="text-sm text-[#486581] mt-3">Nhập danh sách ở bước 1 trước.</p>}
        {unmatched.length > 0 && (
          <details className="mt-4 text-sm text-[#243B53]"><summary className="cursor-pointer font-semibold text-[#002F5B]">{unmatched.length} ảnh chưa ghép được</summary>
            <ul className="mt-2 list-disc pl-5">{unmatched.slice(0, 200).map((n) => <li key={n}>{n}</li>)}</ul></details>
        )}
      </section>
      {progress && <p role="status" className="text-sm text-[#002F5B] font-semibold">{progress}</p>}
    </div>
  );
}

function Leads({ say, fail }: { say: (t: string) => void; fail: (e: unknown) => void }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(() => call<{ leads: Lead[] }>("/api/admin/leads").then((r) => setLeads(r.leads)).catch(fail), [fail]);
  useEffect(() => { load(); }, [load]);
  const csv = () => {
    const labels = [...new Set(leads!.flatMap((l) => l.rows.map((r) => r.label)))];
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [["Thời gian", "Form", ...labels].map(q).join(","), ...leads!.map((l) => [new Date(l.at).toLocaleString("vi-VN"), l.form, ...labels.map((k) => l.rows.find((r) => r.label === k)?.value || "")].map(q).join(","))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `khach-dang-ky-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  if (!leads) return <p className="text-[#486581]" role="status">Đang tải…</p>;
  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-[#486581]">{leads.length} lượt đăng ký từ các form trên website (mới nhất trước). Mỗi lượt vẫn được gửi email như trước.</p>
        <button className={secondary} disabled={!leads.length} onClick={csv}>Tải về Excel (CSV)</button>
      </div>
      {!leads.length ? <p className="py-8 text-center text-[#486581]">Chưa có lượt đăng ký nào được lưu trên Netlify. Lượt mới sẽ hiện ở đây.</p> : (
        <ul className="grid gap-3">
          {leads.map((l) => (
            <li key={l.id} className="rounded-2xl ring-1 ring-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#002F5B]">{l.form}</p>
                <p className="text-sm text-[#486581]">{new Date(l.at).toLocaleString("vi-VN")}{l.delivered ? "" : " · chưa gửi được email"}</p>
              </div>
              <dl className="mt-2 grid sm:grid-cols-[160px_1fr] gap-x-4 gap-y-1 text-sm">
                {l.rows.map((r, i) => <React.Fragment key={i}><dt className="text-[#486581]">{r.label}</dt><dd className="text-[#102A43] whitespace-pre-wrap break-words">{r.value}</dd></React.Fragment>)}
              </dl>
              {confirm === l.id ? (
                <div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-sm text-[#7A271A]">Xoá lượt đăng ký này? Không khôi phục được.</span>
                  <button className={danger} onClick={async () => { try { await call(`/api/admin/leads?id=${encodeURIComponent(l.id)}`, { method: "DELETE" }); setConfirm(null); say("Đã xoá lượt đăng ký."); load(); } catch (e) { fail(e); } }}>Xoá hẳn</button>
                  <button className={secondary} onClick={() => setConfirm(null)}>Giữ lại</button></div>
              ) : <button className="mt-2 text-sm font-semibold text-[#B42318] min-h-[44px]" onClick={() => setConfirm(l.id)}>Xoá</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Settings({ fallback, googleConnected, count, withImage, onChange }: { fallback: boolean; googleConnected: boolean; count: number; withImage: number; onChange: (v: boolean) => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={card}>
      <h2 className="text-lg font-bold text-[#002F5B]">Nguồn dữ liệu tra cứu chứng chỉ</h2>
      <p className="text-sm text-[#243B53] mt-2">Trên Netlify: <b>{count}</b> chứng chỉ, <b>{withImage}</b> có ảnh.</p>
      <p className="text-sm text-[#243B53] mt-2">
        {!googleConnected ? "Website không còn nối Google Sheet: tra cứu chỉ dùng dữ liệu trên Netlify."
          : fallback ? "Đang bật dự phòng Google: mã nào chưa có trên Netlify sẽ được tìm trong Google Sheet cũ và tự chép sang Netlify."
            : "Đã ngừng dùng Google: tra cứu chỉ dùng dữ liệu trên Netlify."}
      </p>
      {googleConnected && (fallback ? (
        !confirm ? <button className={`${primary} mt-5`} onClick={() => setConfirm(true)}>Ngừng dùng Google Sheet</button> : (
          <div className="mt-5 rounded-2xl bg-[#FFF5EC] p-4">
            <p className="text-sm text-[#7A2E0E]">Chỉ ngừng khi đã nhập đủ danh sách và ảnh. Sau đó mã nào không có trên Netlify sẽ báo “không tìm thấy”. Có thể bật lại bất cứ lúc nào.</p>
            <div className="flex flex-wrap gap-3 mt-3"><button className={primary} onClick={() => { setConfirm(false); onChange(false); }}>Ngừng dùng Google</button><button className={secondary} onClick={() => setConfirm(false)}>Huỷ</button></div>
          </div>)
      ) : <button className={`${secondary} mt-5`} onClick={() => onChange(true)}>Bật lại dự phòng Google</button>)}
    </div>
  );
}
