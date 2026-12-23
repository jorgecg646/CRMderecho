import type { Config, Context } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "../../src/db";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import {
  buildBlobKey,
  deleteDocumentBlob,
  getDocumentBlob,
  putDocumentBlob,
} from "../../src/lib/storage";
import { uuidSchema } from "../../src/lib/validation/clients";
import {
  DOCUMENT_TYPES,
  documentTypeSchema,
  inferCanonicalMimeType,
  isPreviewableMime,
  sanitizeFilename,
  validateDocumentFileMeta,
  type DocumentType,
} from "../../src/lib/validation/documents";

function extractId(req: Request, context: Context): string | null {
  const paramId = context.params?.id;
  if (paramId) return paramId;
  const pathname = new URL(req.url).pathname;
  const match = pathname.match(/\/api\/archivos\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function documentSelectFields() {
  return {
    id: schema.documents.id,
    clientId: schema.documents.clientId,
    clientName: schema.clients.fullName,
    clientGdprConsent: schema.clients.gdprConsent,
    caseId: schema.documents.caseId,
    caseTitle: schema.cases.title,
    caseReferenceCode: schema.cases.referenceCode,
    filename: schema.documents.filename,
    mimeType: schema.documents.mimeType,
    sizeBytes: schema.documents.sizeBytes,
    docType: schema.documents.docType,
    aiSummary: schema.documents.aiSummary,
    hasAiAnalysis: sql<boolean>`(${schema.documents.aiAnalysis} IS NOT NULL)`,
    uploadedAt: schema.documents.uploadedAt,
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
    // Collection endpoints: /api/archivos
    if (!id) {
      if (req.method === "GET") {
        const url = new URL(req.url);
        const q = (url.searchParams.get("q") ?? "").trim();
        const clientIdParam = (url.searchParams.get("clientId") ?? "").trim();
        const caseIdParam = (url.searchParams.get("caseId") ?? "").trim();
        const docTypeParam = (url.searchParams.get("docType") ?? "").trim();

        const conditions = [];
        if (q.length > 0) {
          const pattern = `%${q}%`;
          conditions.push(
            or(
              ilike(schema.documents.filename, pattern),
              ilike(schema.documents.aiSummary, pattern),
              ilike(schema.clients.fullName, pattern),
              ilike(schema.cases.referenceCode, pattern),
              ilike(schema.cases.title, pattern),
            ),
          );
        }
        if (clientIdParam) {
          const parsedClient = uuidSchema.safeParse(clientIdParam);
          if (!parsedClient.success) {
            return errorResponse("Identificador de cliente no válido.", 400);
          }
          conditions.push(eq(schema.documents.clientId, parsedClient.data));
        }
        if (caseIdParam) {
          const parsedCase = uuidSchema.safeParse(caseIdParam);
          if (!parsedCase.success) {
            return errorResponse("Identificador de expediente no válido.", 400);
          }
          conditions.push(eq(schema.documents.caseId, parsedCase.data));
        }
        if (docTypeParam && (DOCUMENT_TYPES as readonly string[]).includes(docTypeParam)) {
          conditions.push(eq(schema.documents.docType, docTypeParam as DocumentType));
        }

        const rows = await db
          .select(documentSelectFields())
          .from(schema.documents)
          .innerJoin(schema.clients, eq(schema.clients.id, schema.documents.clientId))
          .leftJoin(schema.cases, eq(schema.cases.id, schema.documents.caseId))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(schema.documents.uploadedAt));

        return jsonResponse({ documents: rows }, { status: 200 });
      }

      if (req.method === "POST") {
        let formData: FormData;
        try {
          formData = await req.formData();
        } catch {
          return errorResponse(
            "La solicitud debe enviarse como multipart/form-data con un archivo.",
            400,
          );
        }

        const fileEntry = formData.get("file");
        if (!fileEntry || typeof fileEntry === "string") {
          return errorResponse("Selecciona un archivo para subir.", 400);
        }

        const safeName = sanitizeFilename(fileEntry.name || "documento");
        const validationError = validateDocumentFileMeta(safeName, fileEntry.size);
        if (validationError) {
          return errorResponse(validationError, 400);
        }

        const rawClientId = String(formData.get("clientId") ?? "").trim();
        const rawCaseId = String(formData.get("caseId") ?? "").trim();
        const rawDocType = String(formData.get("docType") ?? "otro").trim();

        const parsedDocType = documentTypeSchema.safeParse(rawDocType);
        const docType: DocumentType = parsedDocType.success ? parsedDocType.data : "otro";

        let resolvedClientId: string | null = null;
        let resolvedCaseId: string | null = null;

        if (rawCaseId) {
          const parsedCase = uuidSchema.safeParse(rawCaseId);
          if (!parsedCase.success) {
            return errorResponse("Identificador de expediente no válido.", 400);
          }
          const [caseRow] = await db
            .select({ id: schema.cases.id, clientId: schema.cases.clientId })
            .from(schema.cases)
            .where(eq(schema.cases.id, parsedCase.data))
            .limit(1);
          if (!caseRow) {
            return errorResponse("El expediente seleccionado no existe.", 404);
          }
          resolvedCaseId = caseRow.id;
          resolvedClientId = caseRow.clientId;
        }

        if (rawClientId) {
          const parsedClient = uuidSchema.safeParse(rawClientId);
          if (!parsedClient.success) {
            return errorResponse("Identificador de cliente no válido.", 400);
          }
          if (resolvedClientId && resolvedClientId !== parsedClient.data) {
            return errorResponse(
              "El expediente seleccionado no pertenece al cliente indicado.",
              400,
            );
          }
          resolvedClientId = parsedClient.data;
        }

        if (!resolvedClientId) {
          return errorResponse("Debes asociar el archivo a un cliente o expediente.", 400);
        }

        const [clientExists] = await db
          .select({ id: schema.clients.id })
          .from(schema.clients)
          .where(eq(schema.clients.id, resolvedClientId))
          .limit(1);

        if (!clientExists) {
          return errorResponse("El cliente seleccionado no existe.", 404);
        }

        const mimeType = inferCanonicalMimeType(safeName);
        const blobKey = buildBlobKey(resolvedClientId, safeName);
        const buffer = await fileEntry.arrayBuffer();

        await putDocumentBlob(blobKey, buffer, mimeType);

        try {
          const [inserted] = await db
            .insert(schema.documents)
            .values({
              clientId: resolvedClientId,
              caseId: resolvedCaseId,
              filename: safeName,
              mimeType,
              sizeBytes: buffer.byteLength,
              blobKey,
              docType,
            })
            .returning({ id: schema.documents.id });

          const [fullRow] = await db
            .select(documentSelectFields())
            .from(schema.documents)
            .innerJoin(schema.clients, eq(schema.clients.id, schema.documents.clientId))
            .leftJoin(schema.cases, eq(schema.cases.id, schema.documents.caseId))
            .where(eq(schema.documents.id, inserted.id))
            .limit(1);

          return jsonResponse({ document: fullRow }, { status: 201 });
        } catch (dbErr) {
          await deleteDocumentBlob(blobKey).catch(() => undefined);
          throw dbErr;
        }
      }

      return methodNotAllowed(["GET", "POST"]);
    }

    // Item endpoints: /api/archivos/:id
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse("Identificador de archivo no válido.", 400);
    }
    const documentId = parsedId.data;

    if (req.method === "GET") {
      const [doc] = await db
        .select({
          id: schema.documents.id,
          filename: schema.documents.filename,
          mimeType: schema.documents.mimeType,
          blobKey: schema.documents.blobKey,
        })
        .from(schema.documents)
        .where(eq(schema.documents.id, documentId))
        .limit(1);

      if (!doc) {
        return errorResponse("Archivo no encontrado.", 404);
      }

      const blobData = await getDocumentBlob(doc.blobKey);
      if (!blobData) {
        return errorResponse("El contenido del archivo no está disponible en almacenamiento.", 404);
      }

      const url = new URL(req.url);
      const forceDownload = url.searchParams.get("download") === "1";
      const safeName = sanitizeFilename(doc.filename);
      const disposition =
        !forceDownload && isPreviewableMime(doc.mimeType) ? "inline" : "attachment";

      return new Response(blobData, {
        status: 200,
        headers: {
          "Content-Type": doc.mimeType || "application/octet-stream",
          "Content-Disposition": `${disposition}; filename="${safeName}"`,
          "Content-Length": String(blobData.byteLength),
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (req.method === "DELETE") {
      const [deleted] = await db
        .delete(schema.documents)
        .where(eq(schema.documents.id, documentId))
        .returning({ id: schema.documents.id, blobKey: schema.documents.blobKey });

      if (!deleted) {
        return errorResponse("Archivo no encontrado.", 404);
      }

      await deleteDocumentBlob(deleted.blobKey).catch((err) => {
        console.warn("No se pudo eliminar el blob en Netlify Blobs:", err);
      });

      return jsonResponse({ ok: true, id: deleted.id }, { status: 200 });
    }

    return methodNotAllowed(["GET", "DELETE"]);
  } catch (err) {
    console.error("Error en Function archivos:", err);
    return errorResponse("No se pudo procesar la solicitud de archivos.", 500);
  }
}

export const config: Config = {
  path: ["/api/archivos", "/api/archivos/:id"],
};
