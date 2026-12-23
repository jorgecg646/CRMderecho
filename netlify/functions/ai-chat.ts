import type { Config } from "@netlify/functions";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../../src/db";
import {
  AI_LIMITS,
  ASSISTANT_SYSTEM_PROMPT,
  AiServiceError,
  aiAssistantResponseSchema,
  buildAssistantPrompt,
  generateStructuredJson,
} from "../../src/lib/ai";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";

const chatRequestSchema = z.object({
  message: z
    .string({ error: "Escribe una consulta para el asistente." })
    .trim()
    .min(2, "La consulta es demasiado corta.")
    .max(
      AI_LIMITS.maxAssistantQuestionChars,
      `La consulta no puede superar los ${AI_LIMITS.maxAssistantQuestionChars} caracteres.`,
    ),
  caseId: z.string().uuid("Identificador de expediente no válido.").optional().nullable(),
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

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Consulta no válida.", 400);
  }

  const { message, caseId } = parsed.data;
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  try {
    let contextPayload: Record<string, unknown>;

    if (caseId) {
      const [caseRow] = await db
        .select({
          id: schema.cases.id,
          referenceCode: schema.cases.referenceCode,
          title: schema.cases.title,
          jurisdiction: schema.cases.jurisdiction,
          phase: schema.cases.phase,
          courtName: schema.cases.courtName,
          courtNumber: schema.cases.courtNumber,
          oppositeParty: schema.cases.oppositeParty,
          description: schema.cases.description,
          memoriaIA: schema.cases.aiMemory,
          clientId: schema.clients.id,
          clientName: schema.clients.fullName,
          clientTaxId: schema.clients.taxId,
          clientEmail: schema.clients.email,
          clientGdprConsent: schema.clients.gdprConsent,
        })
        .from(schema.cases)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
        .where(eq(schema.cases.id, caseId))
        .limit(1);

      if (!caseRow) {
        return errorResponse("El expediente seleccionado no existe.", 404);
      }

      const [events, deadlines, documents] = await Promise.all([
        db
          .select({
            authorName: schema.caseEvents.authorName,
            body: schema.caseEvents.body,
            createdAt: schema.caseEvents.createdAt,
          })
          .from(schema.caseEvents)
          .where(eq(schema.caseEvents.caseId, caseId))
          .orderBy(desc(schema.caseEvents.createdAt))
          .limit(15),
        db
          .select({
            id: schema.deadlines.id,
            title: schema.deadlines.title,
            dueDate: schema.deadlines.dueDate,
            priority: schema.deadlines.priority,
            status: schema.deadlines.status,
          })
          .from(schema.deadlines)
          .where(eq(schema.deadlines.caseId, caseId))
          .orderBy(asc(schema.deadlines.dueDate)),
        db
          .select({
            id: schema.documents.id,
            filename: schema.documents.filename,
            docType: schema.documents.docType,
            aiSummary: schema.documents.aiSummary,
          })
          .from(schema.documents)
          .where(eq(schema.documents.caseId, caseId))
          .orderBy(desc(schema.documents.uploadedAt)),
      ]);

      contextPayload = {
        hoy: today,
        ambito: "expediente_unico",
        expediente: caseRow,
        actuaciones: events,
        plazos: deadlines,
        documentos: documents,
      };
    } else {
      const [clientsList, casesList, deadlinesList, docsList, eventsList] = await Promise.all([
        db
          .select({
            id: schema.clients.id,
            fullName: schema.clients.fullName,
            taxId: schema.clients.taxId,
            status: schema.clients.status,
            gdprConsent: schema.clients.gdprConsent,
          })
          .from(schema.clients)
          .orderBy(desc(schema.clients.updatedAt))
          .limit(40),
        db
          .select({
            id: schema.cases.id,
            referenceCode: schema.cases.referenceCode,
            title: schema.cases.title,
            clientName: schema.clients.fullName,
            jurisdiction: schema.cases.jurisdiction,
            phase: schema.cases.phase,
            courtName: schema.cases.courtName,
            oppositeParty: schema.cases.oppositeParty,
            memoriaIA: schema.cases.aiMemory,
          })
          .from(schema.cases)
          .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
          .orderBy(desc(schema.cases.updatedAt))
          .limit(40),
        db
          .select({
            id: schema.deadlines.id,
            caseId: schema.deadlines.caseId,
            referenceCode: schema.cases.referenceCode,
            clientName: schema.clients.fullName,
            title: schema.deadlines.title,
            dueDate: schema.deadlines.dueDate,
            priority: schema.deadlines.priority,
            status: schema.deadlines.status,
          })
          .from(schema.deadlines)
          .innerJoin(schema.cases, eq(schema.cases.id, schema.deadlines.caseId))
          .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
          .orderBy(asc(schema.deadlines.dueDate))
          .limit(40),
        db
          .select({
            id: schema.documents.id,
            filename: schema.documents.filename,
            docType: schema.documents.docType,
            caseReferenceCode: schema.cases.referenceCode,
            clientName: schema.clients.fullName,
            aiSummary: schema.documents.aiSummary,
          })
          .from(schema.documents)
          .innerJoin(schema.clients, eq(schema.clients.id, schema.documents.clientId))
          .leftJoin(schema.cases, eq(schema.cases.id, schema.documents.caseId))
          .orderBy(desc(schema.documents.uploadedAt))
          .limit(30),
        db
          .select({
            referenceCode: schema.cases.referenceCode,
            authorName: schema.caseEvents.authorName,
            body: schema.caseEvents.body,
            createdAt: schema.caseEvents.createdAt,
          })
          .from(schema.caseEvents)
          .innerJoin(schema.cases, eq(schema.cases.id, schema.caseEvents.caseId))
          .orderBy(desc(schema.caseEvents.createdAt))
          .limit(20),
      ]);

      contextPayload = {
        hoy: today,
        ambito: "despacho_completo",
        clientes: clientsList,
        expedientes: casesList,
        plazos: deadlinesList,
        documentos: docsList,
        actuacionesRecientes: eventsList,
      };
    }

    const serialized = JSON.stringify(contextPayload);
    const result = await generateStructuredJson({
      schema: aiAssistantResponseSchema,
      systemInstruction: ASSISTANT_SYSTEM_PROMPT,
      contents: buildAssistantPrompt(message, serialized),
      userId: auth.session.id,
      maxOutputTokens: 1536,
    });

    return jsonResponse(
      {
        ...result.data,
        model: result.model,
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return errorResponse(err.message, err.status);
    }
    console.error("Error en Function ai-chat:", err);
    return errorResponse("No se pudo obtener respuesta del asistente de IA.", 500);
  }
}

export const config: Config = {
  path: "/api/ai/chat",
};
