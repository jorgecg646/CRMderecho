import type { Config } from "@netlify/functions";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../../src/db";
import {
  AiServiceError,
  CLIENT_EMAIL_SYSTEM_PROMPT,
  aiEmailDraftSchema,
  buildClientEmailPrompt,
  generateStructuredJson,
} from "../../src/lib/ai";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";

const requestSchema = z.object({
  caseId: z
    .string({ error: "Indica el expediente para redactar el correo." })
    .uuid("Identificador de expediente no válido."),
});

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return methodNotAllowed(["POST"]);
  }

  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Solicitud no válida.", 400);
  }

  const { caseId } = parsed.data;
  const db = getDb();

  try {
    const [caseRow] = await db
      .select({
        id: schema.cases.id,
        referenceCode: schema.cases.referenceCode,
        title: schema.cases.title,
        phase: schema.cases.phase,
        jurisdiction: schema.cases.jurisdiction,
        courtName: schema.cases.courtName,
        courtNumber: schema.cases.courtNumber,
        oppositeParty: schema.cases.oppositeParty,
        description: schema.cases.description,
        aiMemory: schema.cases.aiMemory,
        clientName: schema.clients.fullName,
        clientEmail: schema.clients.email,
      })
      .from(schema.cases)
      .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
      .where(eq(schema.cases.id, caseId))
      .limit(1);

    if (!caseRow) {
      return errorResponse("Expediente no encontrado.", 404);
    }

    const [events, deadlines] = await Promise.all([
      db
        .select({
          body: schema.caseEvents.body,
          createdAt: schema.caseEvents.createdAt,
        })
        .from(schema.caseEvents)
        .where(eq(schema.caseEvents.caseId, caseId))
        .orderBy(desc(schema.caseEvents.createdAt))
        .limit(6),
      db
        .select({
          title: schema.deadlines.title,
          dueDate: schema.deadlines.dueDate,
          priority: schema.deadlines.priority,
          status: schema.deadlines.status,
        })
        .from(schema.deadlines)
        .where(eq(schema.deadlines.caseId, caseId))
        .orderBy(asc(schema.deadlines.dueDate))
        .limit(8),
    ]);

    const contextJson = JSON.stringify({
      abogadoFirmante: auth.session.name,
      hoy: new Date().toISOString().slice(0, 10),
      cliente: caseRow.clientName,
      expediente: {
        referencia: caseRow.referenceCode,
        titulo: caseRow.title,
        faseActual: caseRow.phase,
        jurisdiccion: caseRow.jurisdiction,
        juzgado: caseRow.courtName,
        numeroAutos: caseRow.courtNumber,
        descripcion: caseRow.description,
        memoriaIA: caseRow.aiMemory,
      },
      ultimasActuaciones: events,
      proximosPlazos: deadlines.filter((d) => d.status === "pendiente"),
    });

    const result = await generateStructuredJson({
      schema: aiEmailDraftSchema,
      systemInstruction: CLIENT_EMAIL_SYSTEM_PROMPT,
      contents: buildClientEmailPrompt(contextJson),
      userId: auth.session.id,
      maxOutputTokens: 1024,
      temperature: 0.35,
    });

    return jsonResponse(
      {
        asunto: result.data.asunto,
        cuerpo: result.data.cuerpo,
        clientEmail: caseRow.clientEmail,
        clientName: caseRow.clientName,
        model: result.model,
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return errorResponse(err.message, err.status);
    }
    console.error("Error en Function ai-email-draft:", err);
    return errorResponse("No se pudo generar el borrador de correo.", 500);
  }
}

export const config: Config = {
  path: "/api/ai/email-draft",
};
