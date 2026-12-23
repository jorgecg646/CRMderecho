import type { Config, Context } from "@netlify/functions";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import { caseUuidSchema } from "../../src/lib/validation/cases";
import { caseEventInputSchema } from "../../src/lib/validation/deadlines";

function extractCaseId(req: Request, context: Context): string | null {
  const paramId = context.params?.id;
  if (paramId) return paramId;
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/expedientes\/([^/]+)\/eventos$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  const rawCaseId = extractCaseId(req, context);
  const parsedId = caseUuidSchema.safeParse(rawCaseId);
  if (!parsedId.success) {
    return errorResponse("Identificador de expediente no válido.", 400);
  }
  const caseId = parsedId.data;
  const db = getDb();

  try {
    const [caseExists] = await db
      .select({ id: schema.cases.id })
      .from(schema.cases)
      .where(eq(schema.cases.id, caseId))
      .limit(1);

    if (!caseExists) {
      return errorResponse("Expediente no encontrado.", 404);
    }

    if (req.method === "GET") {
      const events = await db
        .select({
          id: schema.caseEvents.id,
          caseId: schema.caseEvents.caseId,
          authorName: schema.caseEvents.authorName,
          body: schema.caseEvents.body,
          createdAt: schema.caseEvents.createdAt,
        })
        .from(schema.caseEvents)
        .where(eq(schema.caseEvents.caseId, caseId))
        .orderBy(desc(schema.caseEvents.createdAt));

      return jsonResponse({ events }, { status: 200 });
    }

    if (req.method === "POST") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
      }

      const parsed = caseEventInputSchema.safeParse(body);
      if (!parsed.success) {
        return errorResponse(
          parsed.error.issues[0]?.message ?? "Datos de la actuación no válidos.",
          400,
        );
      }

      const [created] = await db
        .insert(schema.caseEvents)
        .values({
          caseId,
          authorName: auth.session.name,
          body: parsed.data.body,
        })
        .returning();

      await db
        .update(schema.cases)
        .set({ updatedAt: new Date() })
        .where(eq(schema.cases.id, caseId));

      return jsonResponse({ event: created }, { status: 201 });
    }

    return methodNotAllowed(["GET", "POST"]);
  } catch (err) {
    console.error("Error en Function expedientes-eventos:", err);
    return errorResponse("No se pudo procesar la bitácora del expediente.", 500);
  }
}

export const config: Config = {
  path: "/api/expedientes/:id/eventos",
};
