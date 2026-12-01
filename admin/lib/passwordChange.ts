import { createHash, randomInt, randomUUID, timingSafeEqual } from "crypto";

// Changing the admin password needs the current password and a code emailed to
// Hazel's own inbox. The address is fixed here and in the sending function, not
// taken from Settings, so someone signed in cannot point the code at themselves.
export const CONFIRM_EMAIL = "hazelscakelounge@gmail.com";
export const CODE_MINUTES = 10;

export interface PendingPassword {
  id: string;
  code_hash: string;
  password_hash: string;
  expires_at: string;
}

export function fingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function startPasswordChange(passwordHash: string, now = Date.now()): { pending: PendingPassword; code: string } {
  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return {
    code,
    pending: { id, code_hash: fingerprint(`${id}:${code}`), password_hash: passwordHash, expires_at: new Date(now + CODE_MINUTES * 60_000).toISOString() },
  };
}

export function readPending(value: unknown): PendingPassword | null {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const ok = ["id", "code_hash", "password_hash", "expires_at"].every((key) => typeof raw[key] === "string" && raw[key]);
  return ok ? (raw as unknown as PendingPassword) : null;
}

export function isExpired(pending: PendingPassword, now = Date.now()) {
  return !(Date.parse(pending.expires_at) > now);
}

export function codeMatches(pending: PendingPassword, code: string) {
  const typed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return false;
  return timingSafeEqual(Buffer.from(fingerprint(`${pending.id}:${typed}`)), Buffer.from(pending.code_hash.padEnd(64).slice(0, 64)));
}

export function maskedEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 3)}${"•".repeat(Math.max(3, name.length - 3))}@${domain}`;
}
