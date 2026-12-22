import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { errorResponse, isHttpsRequest } from "./http";
import type { SessionUser } from "./validation/auth";

export const SESSION_COOKIE_NAME = "crm_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 días
const BCRYPT_COST = 12;

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("Falta AUTH_SECRET o es demasiado corto (mínimo 16 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const pairs = header.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token: string, req: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(req: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export async function getSession(req: Request): Promise<SessionUser | null> {
  const token = parseCookie(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(
  req: Request,
): Promise<{ session: SessionUser; response?: never } | { session?: never; response: Response }> {
  let session: SessionUser | null;
  try {
    session = await getSession(req);
  } catch (err) {
    console.error("Error validando sesión:", err);
    return { response: errorResponse("Error interno de configuración de sesión.", 500) };
  }
  if (!session) {
    return { response: errorResponse("Sesión no válida o expirada. Inicia sesión de nuevo.", 401) };
  }
  return { session };
}
