import type { Config } from "@netlify/functions";
import { asc, desc, eq, lte, ne, sql } from "drizzle-orm";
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
    const soonDate = new Date();
    soonDate.setDate(soonDate.getDate() + 3);
    const soonStr = soonDate.toISOString().slice(0, 10);

    const [
      [clientsStats],
      [casesStats],
      [docsStats],
      [deadlinesStats],
      upcomingDeadlines,
      recentCases,
      recentDocuments,
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          active: sql<number>`COUNT(*) FILTER (WHERE ${schema.clients.status} = 'activo')::int`,
        })
        .from(schema.clients),
      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          active: sql<number>`COUNT(*) FILTER (WHERE ${schema.cases.phase} <> 'cerrado')::int`,
        })
        .from(schema.cases),
      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          analyzed: sql<number>`COUNT(*) FILTER (WHERE ${schema.documents.aiAnalysis} IS NOT NULL)::int`,
        })
        .from(schema.documents),
      db
        .select({
          pending: sql<number>`COUNT(*) FILTER (WHERE ${schema.deadlines.status} = 'pendiente')::int`,
          critical: sql<number>`COUNT(*) FILTER (WHERE ${schema.deadlines.status} = 'pendiente' AND ${schema.deadlines.dueDate} <= ${soonStr})::int`,
        })
        .from(schema.deadlines),
      db
        .select({
          id: schema.deadlines.id,
          caseId: schema.deadlines.caseId,
          caseTitle: schema.cases.title,
          caseReferenceCode: schema.cases.referenceCode,
          clientName: schema.clients.fullName,
          title: schema.deadlines.title,
          dueDate: schema.deadlines.dueDate,
          priority: schema.deadlines.priority,
          status: schema.deadlines.status,
        })
        .from(schema.deadlines)
        .innerJoin(schema.cases, eq(schema.cases.id, schema.deadlines.caseId))
        .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
        .where(eq(schema.deadlines.status, "pendiente"))
        .orderBy(asc(schema.deadlines.dueDate), asc(schema.deadlines.createdAt))
        .limit(8),
      db
        .select({
          id: schema.cases.id,
          referenceCode: schema.cases.referenceCode,
          title: schema.cases.title,
          clientId: schema.cases.clientId,
          clientName: schema.clients.fullName,
          jurisdiction: schema.cases.jurisdiction,
          phase: schema.cases.phase,
          updatedAt: schema.cases.updatedAt,
        })
        .from(schema.cases)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.cases.clientId))
        .where(ne(schema.cases.phase, "cerrado"))
        .orderBy(desc(schema.cases.updatedAt))
        .limit(6),
      db
        .select({
          id: schema.documents.id,
          filename: schema.documents.filename,
          docType: schema.documents.docType,
          clientName: schema.clients.fullName,
          caseId: schema.documents.caseId,
          caseReferenceCode: schema.cases.referenceCode,
          hasAiAnalysis: sql<boolean>`(${schema.documents.aiAnalysis} IS NOT NULL)`,
          uploadedAt: schema.documents.uploadedAt,
        })
        .from(schema.documents)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.documents.clientId))
        .leftJoin(schema.cases, eq(schema.cases.id, schema.documents.caseId))
        .orderBy(desc(schema.documents.uploadedAt))
        .limit(5),
    ]);

    return jsonResponse(
      {
        kpis: {
          clientsTotal: clientsStats?.total ?? 0,
          clientsActive: clientsStats?.active ?? 0,
          casesTotal: casesStats?.total ?? 0,
          casesActive: casesStats?.active ?? 0,
          documentsTotal: docsStats?.total ?? 0,
          documentsAnalyzed: docsStats?.analyzed ?? 0,
          deadlinesPending: deadlinesStats?.pending ?? 0,
          deadlinesCritical: deadlinesStats?.critical ?? 0,
        },
        upcomingDeadlines,
        recentCases,
        recentDocuments,
      },
      { status: 200 },
    );
  } catch (err) {
    console.error("Error en Function dashboard:", err);
    return errorResponse("No se pudo cargar el resumen del despacho.", 500);
  }
}

export const config: Config = {
  path: "/api/dashboard",
};
