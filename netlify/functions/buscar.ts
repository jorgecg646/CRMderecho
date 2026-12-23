import type { Config } from "@netlify/functions";
import { desc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") {
    return methodNotAllowed(["GET"]);
  }

  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const db = getDb();
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const pattern = q ? `%${q}%` : null;
    const perGroupLimit = q ? 6 : 3;

    const [clients, cases, documents] = await Promise.all([
      db
        .select({
          id: schema.clients.id,
          fullName: schema.clients.fullName,
          taxId: schema.clients.taxId,
          email: schema.clients.email,
          status: schema.clients.status,
        })
        .from(schema.clients)
        .where(
          pattern
            ? or(
                ilike(schema.clients.fullName, pattern),
                ilike(schema.clients.taxId, pattern),
                ilike(schema.clients.email, pattern),
                ilike(schema.clients.phone, pattern),
              )
            : undefined,
        )
        .orderBy(desc(schema.clients.updatedAt))
        .limit(perGroupLimit),
      db
        .select({
          id: schema.cases.id,
          title: schema.cases.title,
          referenceCode: schema.cases.referenceCode,
          courtNumber: schema.cases.courtNumber,
          oppositeParty: schema.cases.oppositeParty,
          phase: schema.cases.phase,
          jurisdiction: schema.cases.jurisdiction,
          clientName: schema.clients.fullName,
        })
        .from(schema.cases)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
        .where(
          pattern
            ? or(
                ilike(schema.cases.title, pattern),
                ilike(schema.cases.referenceCode, pattern),
                ilike(schema.cases.courtNumber, pattern),
                ilike(schema.cases.oppositeParty, pattern),
                ilike(schema.cases.courtName, pattern),
                ilike(schema.clients.fullName, pattern),
              )
            : undefined,
        )
        .orderBy(desc(schema.cases.updatedAt))
        .limit(perGroupLimit),
      db
        .select({
          id: schema.documents.id,
          filename: schema.documents.filename,
          docType: schema.documents.docType,
          clientName: schema.clients.fullName,
          caseId: schema.documents.caseId,
          caseReferenceCode: schema.cases.referenceCode,
        })
        .from(schema.documents)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.documents.clientId))
        .leftJoin(schema.cases, eq(schema.cases.id, schema.documents.caseId))
        .where(
          pattern
            ? or(
                ilike(schema.documents.filename, pattern),
                ilike(schema.documents.docType, pattern),
                ilike(schema.clients.fullName, pattern),
                ilike(schema.cases.referenceCode, pattern),
              )
            : undefined,
        )
        .orderBy(desc(schema.documents.uploadedAt))
        .limit(perGroupLimit),
    ]);

    return jsonResponse(
      {
        query: q,
        clients,
        cases,
        documents,
      },
      { status: 200 },
    );
  } catch (err) {
    console.error("Error en Function buscar:", err);
    return errorResponse("No se pudo ejecutar la búsqueda global.", 500);
  }
}

export const config: Config = {
  path: "/api/buscar",
};
