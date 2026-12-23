import type { Config } from "@netlify/functions";
import { and, eq, ilike, ne, or } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import { uuidSchema } from "../../src/lib/validation/clients";

export interface ConflictMatch {
  type: "cliente" | "parte_contraria";
  id: string;
  title: string;
  subtitle: string | null;
  reason: string;
  href: string;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") {
    return methodNotAllowed(["GET"]);
  }

  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const excludeClientId = (url.searchParams.get("excludeClientId") ?? "").trim();
  const excludeCaseId = (url.searchParams.get("excludeCaseId") ?? "").trim();

  if (q.length < 3) {
    return jsonResponse({ query: q, conflicts: [] as ConflictMatch[] }, { status: 200 });
  }

  const pattern = `%${q}%`;
  const db = getDb();

  try {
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

    const conflicts: ConflictMatch[] = [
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
  } catch (err) {
    console.error("Error comprobando conflictos de intereses:", err);
    return errorResponse("No se pudo comprobar conflictos de intereses.", 500);
  }
}

export const config: Config = {
  path: "/api/clientes/conflictos",
};
