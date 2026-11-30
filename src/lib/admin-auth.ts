// Sign-in for the admin page /quan-tri: one password from the hosting env ADMIN_PASSWORD (never in the code).
// A signed, HttpOnly cookie keeps the session for 12 hours; changing the password signs everyone out.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "wise_admin";
const HOURS = 12;

const password = () => (process.env.ADMIN_PASSWORD || "").trim();
export const adminConfigured = () => password().length >= 12;
const key = () => createHash("sha256").update(`wise-admin|${password()}`).digest();
const sign = (v: string) => createHmac("sha256", key()).update(v).digest("base64url");
const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export function checkPassword(input: string) {
  return adminConfigured() && same(String(input || ""), password());
}

export function sessionCookie() {
  const exp = Date.now() + HOURS * 3600_000;
  const value = `${exp}.${sign(String(exp))}`;
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${HOURS * 3600}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function isAdmin(request: Request) {
  if (!adminConfigured()) return false;
  const raw = (request.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) || "";
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  return same(sig, sign(exp));
}

/** Every admin request that changes data must come from this site's own page (SameSite cookie + this header). */
export function isAdminWrite(request: Request) {
  return isAdmin(request) && request.headers.get("x-wise-admin") === "1";
}
