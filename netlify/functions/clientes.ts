import type { Config, Context } from "@netlify/functions";
import { and, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import {
  CLIENT_STATUSES,
  clientInputSchema,
  clientPatchSchema,
  uuidSchema,
  type ClientStatus,
} from "../../src/lib/validation/clients";

function extractId(req: Request, context: Context): string | null {
  const paramId = context.params?.id;
  if (paramId) return paramId;
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/clientes\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function handleConflictCheck(req: Request, db: ReturnType<typeof getDb>): Promise<Response> {
  if (req.method !== "GET") {
    return methodNotAllowed(["GET"]);
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const excludeClientId = (url.searchParams.get("excludeClientId") ?? "").trim();
  const excludeCaseId = (url.searchParams.get("excludeCaseId") ?? "").trim();

  if (q.length < 3) {
    return jsonResponse({ query: q, conflicts: [] }, { status: 200 });
  }

  const pattern = `%${q}%`;
  const clientConditions = [
    or(ilike(schema.clients.fullName, pattern), ilike(schema.clients.taxId, pattern)),
  ];
  if (excludeClientId && uuidSchema.safeParse(excludeClientId).success) {
    clientConditions.push(ne(schema.clients.id, excludeClientId));
  }

  const caseConditions = [ilike(schema.cases.oppositeParty, pattern)];
  if (excludeCaseId && uuidSchema.safeParse(excludeCaseId).success) {
    caseConditions.push(ne(schema.cases.id, excludeCaseId));
  }

  const [matchingClients, matchingCases] = await Promise.all([
    db
      .select({
        id: schema.clients.id,
        fullName: schema.clients.fullName,
        taxId: schema.clients.taxId,
        status: schema.clients.status,
      })
      .from(schema.clients)
      .where(and(...clientConditions))
      .limit(6),
    db
      .select({
        id: schema.cases.id,
        referenceCode: schema.cases.referenceCode,
        title: schema.cases.title,
        oppositeParty: schema.cases.oppositeParty,
        clientName: schema.clients.fullName,
      })
      .from(schema.cases)
      .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
      .where(and(...caseConditions))
      .limit(6),
  ]);

  const conflicts = [
    ...matchingCases.map((c) => ({
      type: "parte_contraria" as const,
      id: c.id,
      title: c.oppositeParty ?? c.title,
      subtitle: `${c.referenceCode} · ${c.title} (Cliente: ${c.clientName})`,
      reason: "Consta como parte contraria en otro expediente",
      href: `/expedientes/${c.id}`,
    })),
    ...matchingClients.map((cl) => ({
      type: "cliente" as const,
      id: cl.id,
      title: cl.fullName,
      subtitle: cl.taxId ? `NIF/CIF: ${cl.taxId} · Estado: ${cl.status}` : `Estado: ${cl.status}`,
      reason: "Coincide con un cliente ya registrado en el despacho",
      href: `/clientes/${cl.id}`,
    })),
  ].slice(0, 10);

  return jsonResponse({ query: q, conflicts }, { status: 200 });
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  const db = getDb();
  const id = extractId(req, context);

  try {
    // Collection endpoints: /api/clientes
    if (!id) {
      if (req.method === "GET") {
        const url = new URL(req.url);
        const q = (url.searchParams.get("q") ?? "").trim();
        const statusParam = (url.searchParams.get("status") ?? "").trim();

        const conditions = [];
        if (q.length > 0) {
          const pattern = `%${q}%`;
          conditions.push(
            or(
              ilike(schema.clients.fullName, pattern),
              ilike(schema.clients.taxId, pattern),
              ilike(schema.clients.email, pattern),
              ilike(schema.clients.phone, pattern),
            ),
          );
        }
        if (statusParam && (CLIENT_STATUSES as readonly string[]).includes(statusParam)) {
          conditions.push(eq(schema.clients.status, statusParam as ClientStatus));
        }

        const rows = await db
          .select({
            id: schema.clients.id,
            fullName: schema.clients.fullName,
            taxId: schema.clients.taxId,
            email: schema.clients.email,
            phone: schema.clients.phone,
            address: schema.clients.address,
            status: schema.clients.status,
            gdprConsent: schema.clients.gdprConsent,
            notes: schema.clients.notes,
            createdAt: schema.clients.createdAt,
            updatedAt: schema.clients.updatedAt,
            casesCount: sql<number>`COUNT(${schema.cases.id})::int`,
          })
          .from(schema.clients)
          .leftJoin(schema.cases, eq(schema.cases.clientId, schema.clients.id))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .groupBy(schema.clients.id)
          .orderBy(desc(schema.clients.updatedAt), desc(schema.clients.createdAt));

        return jsonResponse({ clients: rows }, { status: 200 });
      }

      if (req.method === "POST") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
        }

        const parsed = clientInputSchema.safeParse(body);
        if (!parsed.success) {
          return errorResponse(parsed.error.issues[0]?.message ?? "Datos del cliente no válidos.", 400);
        }

        const [created] = await db
          .insert(schema.clients)
          .values({
            fullName: parsed.data.fullName,
            taxId: parsed.data.taxId,
            email: parsed.data.email,
            phone: parsed.data.phone,
            address: parsed.data.address,
            status: parsed.data.status,
            gdprConsent: parsed.data.gdprConsent,
            notes: parsed.data.notes,
          })
          .returning();

        return jsonResponse({ client: { ...created, casesCount: 0 } }, { status: 201 });
      }

      return methodNotAllowed(["GET", "POST"]);
    }

    // Conflict of interests check: /api/clientes/conflictos
    if (id === "conflictos") {
      return await handleConflictCheck(req, db);
    }

    // Item endpoints: /api/clientes/:id
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse("Identificador de cliente no válido.", 400);
    }
    const clientId = parsedId.data;

    if (req.method === "GET") {
      const [row] = await db
        .select({
          id: schema.clients.id,
          fullName: schema.clients.fullName,
          taxId: schema.clients.taxId,
          email: schema.clients.email,
          phone: schema.clients.phone,
          address: schema.clients.address,
          status: schema.clients.status,
          gdprConsent: schema.clients.gdprConsent,
          notes: schema.clients.notes,
          createdAt: schema.clients.createdAt,
          updatedAt: schema.clients.updatedAt,
          casesCount: sql<number>`COUNT(${schema.cases.id})::int`,
        })
        .from(schema.clients)
        .leftJoin(schema.cases, eq(schema.cases.clientId, schema.clients.id))
        .where(eq(schema.clients.id, clientId))
        .groupBy(schema.clients.id)
        .limit(1);

      if (!row) {
        return errorResponse("Cliente no encontrado.", 404);
      }

      return jsonResponse({ client: row }, { status: 200 });
    }

    if (req.method === "PATCH") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return errorResponse("El cuerpo de la solicitud no es JSON válido.", 400);
      }

      const parsed = clientPatchSchema.safeParse(body);
      if (!parsed.success) {
        return errorResponse(parsed.error.issues[0]?.message ?? "Datos de actualización no válidos.", 400);
      }

      const updates: Partial<typeof schema.clients.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName;
      if ("taxId" in (body as Record<string, unknown>)) updates.taxId = parsed.data.taxId ?? null;
      if ("email" in (body as Record<string, unknown>)) updates.email = parsed.data.email ?? null;
      if ("phone" in (body as Record<string, unknown>)) updates.phone = parsed.data.phone ?? null;
      if ("address" in (body as Record<string, unknown>)) updates.address = parsed.data.address ?? null;
      if (parsed.data.status !== undefined) updates.status = parsed.data.status;
      if (parsed.data.gdprConsent !== undefined) updates.gdprConsent = parsed.data.gdprConsent;
      if ("notes" in (body as Record<string, unknown>)) updates.notes = parsed.data.notes ?? null;

      const [updated] = await db
        .update(schema.clients)
        .set(updates)
        .where(eq(schema.clients.id, clientId))
        .returning();

      if (!updated) {
        return errorResponse("Cliente no encontrado.", 404);
      }

      return jsonResponse({ client: updated }, { status: 200 });
    }

    if (req.method === "DELETE") {
      const [deleted] = await db
        .delete(schema.clients)
        .where(eq(schema.clients.id, clientId))
        .returning({ id: schema.clients.id });

      if (!deleted) {
        return errorResponse("Cliente no encontrado.", 404);
      }

      return jsonResponse({ ok: true, id: deleted.id }, { status: 200 });
    }

    return methodNotAllowed(["GET", "PATCH", "DELETE"]);
  } catch (err) {
    console.error("Error en Function clientes:", err);
    return errorResponse("No se pudo procesar la solicitud de clientes.", 500);
  }
}

export const config: Config = {
  path: ["/api/clientes", "/api/clientes/:id"],
};
