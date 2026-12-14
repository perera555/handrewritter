import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { newId, now, one, run } from "./db";
import { HttpError } from "./http";

export const SESSION_COOKIE = "sdr_session";
const SESSION_DAYS = 30;

export type User = { id: string; email: string; name: string };

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function registerUser(email: string, name: string, password: string): Promise<User> {
  const normalized = email.trim().toLowerCase();
  if (one("SELECT id FROM users WHERE email = ?", normalized)) {
    throw new HttpError(409, "EMAIL_TAKEN");
  }
  const id = newId();
  const hash = await bcrypt.hash(password, 12);
  run(
    "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)",
    id,
    normalized,
    name.trim(),
    hash,
    now(),
  );
  return { id, email: normalized, name: name.trim() };
}

export async function verifyLogin(email: string, password: string): Promise<User> {
  const row = one<User & { password_hash: string }>(
    "SELECT id, email, name, password_hash FROM users WHERE email = ?",
    email.trim().toLowerCase(),
  );
  // Compare against a dummy hash when the user is missing so timing doesn't reveal accounts.
  dummyHash ??= bcrypt.hashSync("not-a-real-password", 12);
  const ok = await bcrypt.compare(password, row?.password_hash ?? dummyHash);
  if (!row || !ok) throw new HttpError(401, "INVALID_LOGIN");
  return { id: row.id, email: row.email, name: row.name };
}

export async function startSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  run(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)",
    sha256(token),
    userId,
    expires.toISOString(),
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
  jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = one<User & { expires_at: string }>(
    `SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    sha256(token),
  );
  if (!row || row.expires_at < now()) return null;
  return { id: row.id, email: row.email, name: row.name };
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "UNAUTHENTICATED");
  return user;
}

export function purgeExpired() {
  run("DELETE FROM sessions WHERE expires_at < ?", now());
  run("DELETE FROM shares WHERE expires_at < ?", now());
}

let dummyHash: string | undefined;

export { sha256 };
