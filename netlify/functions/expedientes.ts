import type { Config, Context } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import {
  CASE_PHASES,
  caseInputSchema,
  casePatchSchema,
  caseUuidSchema,
  type CasePhase,
} from "../../src/lib/validation/cases";
import { uuidSchema } from "../../src/lib/validation/clients";
import { caseEventInputSchema } from "../../src/lib/validation/deadlines";

function extractEventsCaseId(req: Request, context: Context): string | null {
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/expedientes\/([^/]+)\/eventos$/);
  if (match) return decodeURIComponent(match[1]);
  if (pathname.endsWith("/eventos") && context.params?.id) {
    return context.params.id;
  }
  return null;
}

async function handleCaseEvents(
  req: Request,
  db: ReturnType<typeof getDb>,
  rawCaseId: string,
  authorName: string,
): Promise<Response> {
  const parsedId = caseUuidSchema.safeParse(rawCaseId);
  if (!parsedId.success) {
    return errorResponse("Identificador de expediente no válido.", 400);
  }
  const caseId = parsedId.data;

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
        authorName,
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
}

function extractId(req: Request, context: Context): string | null {
  const paramId = context.params?.id;
  if (paramId) return paramId;
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/expedientes\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof record.code === "string") return record.code;
  if (record.cause && typeof record.cause.code === "string") return record.cause.code;
  return undefined;
}

async function generateReferenceCode(db: ReturnType<typeof getDb>): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `EXP-${year}-`;
  const existing = await db
    .select({ referenceCode: schema.cases.referenceCode })
    .from(schema.cases)
    .where(ilike(schema.cases.referenceCode, `${prefix}%`));

  let maxNum = 0;
  for (const row of existing) {
    const suffix = row.referenceCode.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const n = Number.parseInt(suffix, 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = String(maxNum + 1).padStart(3, "0");
  return `${prefix}${next}`;
}

function caseSelectFields() {
  return {
    id: schema.cases.id,
    clientId: schema.cases.clientId,
    clientName: schema.clients.fullName,
    clientTaxId: schema.clients.taxId,
    clientEmail: schema.clients.email,
    clientGdprConsent: schema.clients.gdprConsent,
    title: schema.cases.title,
    referenceCode: schema.cases.referenceCode,
    courtNumber: schema.cases.courtNumber,
    courtName: schema.cases.courtName,
    jurisdiction: schema.cases.jurisdiction,
    oppositeParty: schema.cases.oppositeParty,
    phase: schema.cases.phase,
    description: schema.cases.description,
    aiMemory: schema.cases.aiMemory,
    pendingDeadlinesCount: sql<number>`(SELECT COUNT(*)::int FROM deadlines d WHERE d.case_id = ${schema.cases.id} AND d.status = 'pendiente')`,
    documentsCount: sql<number>`(SELECT COUNT(*)::int FROM documents doc WHERE doc.case_id = ${schema.cases.id})`,
    createdAt: schema.cases.createdAt,
    updatedAt: schema.cases.updatedAt,
  };
}

async function fetchCaseById(db: ReturnType<typeof getDb>, caseId: string) {
  const [row] = await db
    .select(caseSelectFields())
    .from(schema.cases)
    .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
    .where(eq(schema.cases.id, caseId))
    .limit(1);
  return row ?? null;
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  const db = getDb();
  const eventsCaseId = extractEventsCaseId(req, context);
  const id = extractId(req, context);

  try {
    // Nested events endpoints: /api/expedientes/:id/eventos
    if (eventsCaseId) {
      return await handleCaseEvents(req, db, eventsCaseId, auth.session.name);
    }

    // Collection endpoints: /api/expedientes
    if (!id) {
      if (req.method === "GET") {
        const url = new URL(req.url);
        const q = (url.searchParams.get("q") ?? "").trim();
        const phaseParam = (
          url.searchParams.get("estado") ??
          url.searchParams.get("phase") ??
          ""
        ).trim();
        const clientIdParam = (url.searchParams.get("clientId") ?? "").trim();

        const conditions = [];
        if (q.length > 0) {
          const pattern = `%${q}%`;
          conditions.push(
            or(
              ilike(schema.cases.title, pattern),
              ilike(schema.cases.referenceCode, pattern),
              ilike(schema.cases.courtNumber, pattern),
              ilike(schema.cases.courtName, pattern),
              ilike(schema.cases.oppositeParty, pattern),
              ilike(schema.clients.fullName, pattern),
            ),
          );
        }
        if (phaseParam && (CASE_PHASES as readonly string[]).includes(phaseParam)) {
          conditions.push(eq(schema.cases.phase, phaseParam as CasePhase));
        }
        if (clientIdParam) {
          const parsedClientId = uuidSchema.safeParse(clientIdParam);
          if (!parsedClientId.success) {
            return errorResponse("Identificador de cliente no válido.", 400);
          }
          conditions.push(eq(schema.cases.clientId, parsedClientId.data));
        }

        const rows = await db
          .select(caseSelectFields())
          .from(schema.cases)
          .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(schema.cases.updatedAt), desc(schema.cases.createdAt));

        return jsonResponse({ cases: rows }, { status: 200 });
      }

      if (req.method === "POST") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
        }

        const parsed = caseInputSchema.safeParse(body);
        if (!parsed.success) {
          return errorResponse(
            parsed.error.issues[0]?.message ?? "Datos del expediente no válidos.",
            400,
          );
        }

        // Verificar que el cliente existe
        const [clientExists] = await db
          .select({ id: schema.clients.id })
          .from(schema.clients)
          .where(eq(schema.clients.id, parsed.data.clientId))
          .limit(1);
        if (!clientExists) {
          return errorResponse("El cliente seleccionado no existe.", 404);
        }

        const autoGenerate = !parsed.data.referenceCode;
        let createdId: string | null = null;
        const maxAttempts = autoGenerate ? 3 : 1;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const referenceCode = parsed.data.referenceCode ?? (await generateReferenceCode(db));
          try {
            const [created] = await db
              .insert(schema.cases)
              .values({
                clientId: parsed.data.clientId,
                title: parsed.data.title,
                referenceCode,
                courtNumber: parsed.data.courtNumber,
                courtName: parsed.data.courtName,
                jurisdiction: parsed.data.jurisdiction,
                oppositeParty: parsed.data.oppositeParty,
                phase: parsed.data.phase,
                description: parsed.data.description,
                aiMemory: parsed.data.aiMemory ?? null,
              })
              .returning({ id: schema.cases.id });
            createdId = created.id;
            break;
          } catch (insertErr) {
            if (getPgErrorCode(insertErr) === "23505") {
              if (autoGenerate && attempt < maxAttempts - 1) continue;
              return errorResponse(
                "Ya existe un expediente con ese código de referencia.",
                409,
              );
            }
            throw insertErr;
          }
        }

        if (!createdId) {
          return errorResponse("No se pudo generar un código de referencia único.", 500);
        }

        const fullCase = await fetchCaseById(db, createdId);
        return jsonResponse({ case: fullCase }, { status: 201 });
      }

      return methodNotAllowed(["GET", "POST"]);
    }

    // Item endpoints: /api/expedientes/:id
    const parsedId = caseUuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse("Identificador de expediente no válido.", 400);
    }
    const caseId = parsedId.data;

    if (req.method === "GET") {
      const row = await fetchCaseById(db, caseId);
      if (!row) {
        return errorResponse("Expediente no encontrado.", 404);
      }
      return jsonResponse({ case: row }, { status: 200 });
    }

    if (req.method === "PATCH") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
      }

      const raw = body as Record<string, unknown>;
      const parsed = casePatchSchema.safeParse(body);
      if (!parsed.success) {
        return errorResponse(
          parsed.error.issues[0]?.message ?? "Datos de actualización no válidos.",
          400,
        );
      }

      if (parsed.data.clientId !== undefined) {
        const [clientExists] = await db
          .select({ id: schema.clients.id })
          .from(schema.clients)
          .where(eq(schema.clients.id, parsed.data.clientId))
          .limit(1);
        if (!clientExists) {
          return errorResponse("El cliente seleccionado no existe.", 404);
        }
      }

      const updates: Partial<typeof schema.cases.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (parsed.data.clientId !== undefined) updates.clientId = parsed.data.clientId;
      if (parsed.data.title !== undefined) updates.title = parsed.data.title;
      if ("referenceCode" in raw && parsed.data.referenceCode) {
        updates.referenceCode = parsed.data.referenceCode;
      }
      if ("courtNumber" in raw) updates.courtNumber = parsed.data.courtNumber ?? null;
      if ("courtName" in raw) updates.courtName = parsed.data.courtName ?? null;
      if (parsed.data.jurisdiction !== undefined) updates.jurisdiction = parsed.data.jurisdiction;
      if ("oppositeParty" in raw) updates.oppositeParty = parsed.data.oppositeParty ?? null;
      if (parsed.data.phase !== undefined) updates.phase = parsed.data.phase;
      if ("description" in raw) updates.description = parsed.data.description ?? null;
      if ("aiMemory" in raw) updates.aiMemory = parsed.data.aiMemory ?? null;

      try {
        const [updated] = await db
          .update(schema.cases)
          .set(updates)
          .where(eq(schema.cases.id, caseId))
          .returning({ id: schema.cases.id });

        if (!updated) {
          return errorResponse("Expediente no encontrado.", 404);
        }
      } catch (updateErr) {
        if (getPgErrorCode(updateErr) === "23505") {
          return errorResponse("Ya existe un expediente con ese código de referencia.", 409);
        }
        throw updateErr;
      }

      const fullCase = await fetchCaseById(db, caseId);
      return jsonResponse({ case: fullCase }, { status: 200 });
    }

    if (req.method === "DELETE") {
      const [deleted] = await db
        .delete(schema.cases)
        .where(eq(schema.cases.id, caseId))
        .returning({ id: schema.cases.id });

      if (!deleted) {
        return errorResponse("Expediente no encontrado.", 404);
      }

      return jsonResponse({ ok: true, id: deleted.id }, { status: 200 });
    }

    return methodNotAllowed(["GET", "PATCH", "DELETE"]);
  } catch (err) {
    console.error("Error en Function expedientes:", err);
    return errorResponse("No se pudo procesar la solicitud de expedientes.", 500);
  }
}

export const config: Config = {
  path: ["/api/expedientes", "/api/expedientes/:id", "/api/expedientes/:id/eventos"],
};
