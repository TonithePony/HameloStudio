import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "./db";

const SESSION_COOKIE = "hamelo_studio_session";
const SESSION_DAYS = 30;

function authSecret() {
  return process.env.AUTH_SECRET || process.env.DATABASE_URL || "hamelo-studio-dev-secret";
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const next = scryptSync(password, salt, 64);
  const prev = Buffer.from(hash, "hex");
  if (next.length !== prev.length) return false;
  return timingSafeEqual(next, prev);
}

function signSession(memberId: string, expiresAt: number): string {
  const payload = `${memberId}.${expiresAt}`;
  const signature = createHmac("sha256", authSecret()).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

function parseSession(token: string): { memberId: string; expiresAt: number } | null {
  const [memberId, expiresRaw, signature] = token.split(".");
  if (!memberId || !expiresRaw || !signature) return null;

  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return null;

  const payload = `${memberId}.${expiresAt}`;
  const expected = createHmac("sha256", authSecret()).update(payload).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return { memberId, expiresAt };
}

export async function createSession(memberId: string) {
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const token = signSession(memberId, expiresAt);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentMember() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = parseSession(token);
  if (!session) return null;

  return prisma.member.findUnique({
    where: { id: session.memberId },
    select: {
      id: true,
      name: true,
      email: true,
      voicePart: true,
      customVoicePart: true,
      choirId: true,
      createdAt: true,
    },
  });
}

export function publicMember(member: {
  id: string;
  name: string;
  email: string | null;
  voicePart: string;
  customVoicePart?: string | null;
  choirId: string;
  createdAt: Date;
}) {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    voicePart: member.voicePart,
    customVoicePart: member.customVoicePart ?? null,
    choirId: member.choirId,
    createdAt: member.createdAt,
  };
}
