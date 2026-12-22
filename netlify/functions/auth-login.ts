import type { Config } from "@netlify/functions";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { buildSessionCookie, signSessionToken, verifyPassword } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import { loginSchema } from "../../src/lib/validation/auth";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return methodNotAllowed(["POST"]);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Datos de acceso no válidos.";
    return errorResponse(firstIssue, 400);
  }

  const emailNormalized = parsed.data.email.toLowerCase();

  try {
    const db = getDb();
    const [user] = await db
      .select({
        id: schema.users.id,
        email: schema.users.email,
        name: schema.users.name,
        role: schema.users.role,
        passwordHash: schema.users.passwordHash,
      })
      .from(schema.users)
      .where(eq(sql`LOWER(${schema.users.email})`, emailNormalized))
      .limit(1);

    if (!user) {
      return errorResponse("Correo o contraseña incorrectos.", 401);
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return errorResponse("Correo o contraseña incorrectos.", 401);
    }

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    const token = await signSessionToken(sessionUser);

    return jsonResponse(
      { user: sessionUser },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildSessionCookie(token, req),
        },
      },
    );
  } catch (err) {
    console.error("Error en auth-login:", err);
    return errorResponse("No se pudo iniciar sesión en este momento.", 500);
  }
}

export const config: Config = {
  path: "/api/auth/login",
};
