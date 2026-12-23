import type { Config, Context } from "@netlify/functions";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import { uuidSchema } from "../../src/lib/validation/clients";
import {
  DEADLINE_PRIORITIES,
  DEADLINE_STATUSES,
  deadlineInputSchema,
  deadlinePatchSchema,
  type DeadlinePriority,
  type DeadlineStatus,
} from "../../src/lib/validation/deadlines";

function extractId(req: Request, context: Context): string | null {
  const paramId = context.params?.id;
  if (paramId) return paramId;
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/plazos\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function deadlineSelectFields() {
  return {
    id: schema.deadlines.id,
    caseId: schema.deadlines.caseId,
    caseTitle: schema.cases.title,
    caseReferenceCode: schema.cases.referenceCode,
    clientId: schema.clients.id,
    clientName: schema.clients.fullName,
    title: schema.deadlines.title,
    dueDate: schema.deadlines.dueDate,
    priority: schema.deadlines.priority,
    status: schema.deadlines.status,
    createdAt: schema.deadlines.createdAt,
  };
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  const db = getDb();
  const id = extractId(req, context);

  try {
    // Collection: /api/plazos
    if (!id) {
      if (req.method === "GET") {
        const url = new URL(req.url);
        if (url.searchParams.get("summary") === "critical") {
          const soonDate = new Date();
          soonDate.setDate(soonDate.getDate() + 3);
          const soonStr = soonDate.toISOString().slice(0, 10);
          const [row] = await db
            .select({
              critical: sql<number>`COUNT(*) FILTER (WHERE ${schema.deadlines.status} = 'pendiente' AND ${schema.deadlines.dueDate} <= ${soonStr})::int`,
              pending: sql<number>`COUNT(*) FILTER (WHERE ${schema.deadlines.status} = 'pendiente')::int`,
            })
            .from(schema.deadlines);
          return jsonResponse(
            {
              critical: row?.critical ?? 0,
              pending: row?.pending ?? 0,
            },
            { status: 200 },
          );
        }

        const caseIdParam = (url.searchParams.get("caseId") ?? "").trim();
        const statusParam = (url.searchParams.get("status") ?? "").trim();
        const priorityParam = (url.searchParams.get("priority") ?? "").trim();
        const upcomingDaysParam = (url.searchParams.get("upcomingDays") ?? "").trim();

        const conditions = [];
        if (caseIdParam) {
          const parsedCase = uuidSchema.safeParse(caseIdParam);
          if (!parsedCase.success) {
            return errorResponse("Identificador de expediente no válido.", 400);
          }
          conditions.push(eq(schema.deadlines.caseId, parsedCase.data));
        }
        if (statusParam && (DEADLINE_STATUSES as readonly string[]).includes(statusParam)) {
          conditions.push(eq(schema.deadlines.status, statusParam as DeadlineStatus));
        }
        if (priorityParam && (DEADLINE_PRIORITIES as readonly string[]).includes(priorityParam)) {
          conditions.push(eq(schema.deadlines.priority, priorityParam as DeadlinePriority));
        }
        if (upcomingDaysParam && /^\d+$/.test(upcomingDaysParam)) {
          const days = Math.min(Number.parseInt(upcomingDaysParam, 10), 365);
          const limitDate = new Date();
          limitDate.setDate(limitDate.getDate() + days);
          const limitStr = limitDate.toISOString().slice(0, 10);
          conditions.push(lte(schema.deadlines.dueDate, limitStr));
        }

        const rows = await db
          .select(deadlineSelectFields())
          .from(schema.deadlines)
          .innerJoin(schema.cases, eq(schema.cases.id, schema.deadlines.caseId))
          .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(
            sql`CASE WHEN ${schema.deadlines.status} = 'pendiente' THEN 0 ELSE 1 END`,
            asc(schema.deadlines.dueDate),
            asc(schema.deadlines.createdAt),
          );

        return jsonResponse({ deadlines: rows }, { status: 200 });
      }

      if (req.method === "POST") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
        }

        const parsed = deadlineInputSchema.safeParse(body);
        if (!parsed.success) {
          return errorResponse(
            parsed.error.issues[0]?.message ?? "Datos del plazo no válidos.",
            400,
          );
        }

        const [caseExists] = await db
          .select({ id: schema.cases.id })
          .from(schema.cases)
          .where(eq(schema.cases.id, parsed.data.caseId))
          .limit(1);

        if (!caseExists) {
          return errorResponse("El expediente seleccionado no existe.", 404);
        }

        const [created] = await db
          .insert(schema.deadlines)
          .values({
            caseId: parsed.data.caseId,
            title: parsed.data.title,
            dueDate: parsed.data.dueDate,
            priority: parsed.data.priority,
            status: parsed.data.status,
          })
          .returning({ id: schema.deadlines.id });

        await db
          .update(schema.cases)
          .set({ updatedAt: new Date() })
          .where(eq(schema.cases.id, parsed.data.caseId));

        const [fullRow] = await db
          .select(deadlineSelectFields())
          .from(schema.deadlines)
          .innerJoin(schema.cases, eq(schema.cases.id, schema.deadlines.caseId))
          .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
          .where(eq(schema.deadlines.id, created.id))
          .limit(1);

        return jsonResponse({ deadline: fullRow }, { status: 201 });
      }

      return methodNotAllowed(["GET", "POST"]);
    }

    // Item: /api/plazos/:id
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse("Identificador de plazo no válido.", 400);
    }
    const deadlineId = parsedId.data;

    if (req.method === "PATCH") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
      }

      const parsed = deadlinePatchSchema.safeParse(body);
      if (!parsed.success) {
        return errorResponse(
          parsed.error.issues[0]?.message ?? "Datos de actualización no válidos.",
          400,
        );
      }

      const updates: Partial<typeof schema.deadlines.$inferInsert> = {};
      if (parsed.data.title !== undefined) updates.title = parsed.data.title;
      if (parsed.data.dueDate !== undefined) updates.dueDate = parsed.data.dueDate;
      if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
      if (parsed.data.status !== undefined) updates.status = parsed.data.status;

      const [updated] = await db
        .update(schema.deadlines)
        .set(updates)
        .where(eq(schema.deadlines.id, deadlineId))
        .returning({ id: schema.deadlines.id, caseId: schema.deadlines.caseId });

      if (!updated) {
        return errorResponse("Plazo no encontrado.", 404);
      }

      const [fullRow] = await db
        .select(deadlineSelectFields())
        .from(schema.deadlines)
        .innerJoin(schema.cases, eq(schema.cases.id, schema.deadlines.caseId))
        .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
        .where(eq(schema.deadlines.id, updated.id))
        .limit(1);

      return jsonResponse({ deadline: fullRow }, { status: 200 });
    }

    if (req.method === "DELETE") {
      const [deleted] = await db
        .delete(schema.deadlines)
        .where(eq(schema.deadlines.id, deadlineId))
        .returning({ id: schema.deadlines.id });

      if (!deleted) {
        return errorResponse("Plazo no encontrado.", 404);
      }

      return jsonResponse({ ok: true, id: deleted.id }, { status: 200 });
    }

    return methodNotAllowed(["PATCH", "DELETE"]);
  } catch (err) {
    console.error("Error en Function plazos:", err);
    return errorResponse("No se pudo procesar la solicitud de plazos.", 500);
  }
}

export const config: Config = {
  path: ["/api/plazos", "/api/plazos/:id"],
};
