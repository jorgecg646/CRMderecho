import type { Config } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../../src/db";
import {
  AiServiceError,
  DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
  aiAnalysisSchema,
  buildDocumentAnalysisPrompt,
  generateStructuredJson,
} from "../../src/lib/ai";
import { requireSession } from "../../src/lib/auth-server";
import { errorResponse, jsonResponse, methodNotAllowed } from "../../src/lib/http";
import { getDocumentBlob } from "../../src/lib/storage";

const requestSchema = z.object({
  documentId: z
    .string({ error: "Indica el identificador del documento." })
    .uuid("Identificador de documento no válido."),
  force: z.boolean().optional().default(false),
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

  const { documentId, force } = parsed.data;
  const db = getDb();

  try {
    const [doc] = await db
      .select({
        id: schema.documents.id,
        filename: schema.documents.filename,
        mimeType: schema.documents.mimeType,
        blobKey: schema.documents.blobKey,
        aiAnalysis: schema.documents.aiAnalysis,
        caseId: schema.documents.caseId,
      })
      .from(schema.documents)
      .where(eq(schema.documents.id, documentId))
      .limit(1);

    if (!doc) {
      return errorResponse("Documento no encontrado.", 404);
    }

    // Caché en JSONB: evita llamadas duplicadas de pago salvo force=true
    if (doc.aiAnalysis && !force) {
      return jsonResponse(
        {
          documentId: doc.id,
          filename: doc.filename,
          analysis: doc.aiAnalysis,
          cached: true,
        },
        { status: 200 },
      );
    }

    const supportsInline =
      doc.mimeType === "application/pdf" ||
      doc.mimeType === "image/png" ||
      doc.mimeType === "image/jpeg";
    const supportsText = doc.mimeType === "message/rfc822" || doc.mimeType === "text/plain";

    if (!supportsInline && !supportsText) {
      return errorResponse(
        "El análisis automático por IA está disponible para PDF, imágenes (PNG/JPG) y correos (.eml). Convierte los archivos .doc/.docx a PDF para analizarlos.",
        400,
      );
    }

    const blobBuffer = await getDocumentBlob(doc.blobKey);
    if (!blobBuffer) {
      return errorResponse("El contenido del documento no está disponible en almacenamiento.", 404);
    }

    let extraContext = "";
    if (doc.caseId) {
      const [caseRow] = await db
        .select({
          referenceCode: schema.cases.referenceCode,
          title: schema.cases.title,
          jurisdiction: schema.cases.jurisdiction,
        })
        .from(schema.cases)
        .where(eq(schema.cases.id, doc.caseId))
        .limit(1);
      if (caseRow) {
        extraContext = `Expediente ${caseRow.referenceCode} (${caseRow.jurisdiction}): ${caseRow.title}`;
      }
    }

    const promptText = buildDocumentAnalysisPrompt(doc.filename, extraContext);
    const contents = supportsInline
      ? [
          {
            role: "user" as const,
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType: doc.mimeType,
                  data: Buffer.from(blobBuffer).toString("base64"),
                },
              },
            ],
          },
        ]
      : `${promptText}\n\nContenido del correo:\n${Buffer.from(blobBuffer).toString("utf-8").slice(0, 24_000)}`;

    const result = await generateStructuredJson({
      schema: aiAnalysisSchema,
      systemInstruction: DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
      contents,
      userId: auth.session.id,
      maxOutputTokens: 2048,
    });

    await db
      .update(schema.documents)
      .set({
        aiAnalysis: result.data,
        aiSummary: result.data.resumen,
      })
      .where(eq(schema.documents.id, doc.id));

    return jsonResponse(
      {
        documentId: doc.id,
        filename: doc.filename,
        analysis: result.data,
        cached: false,
        model: result.model,
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return errorResponse(err.message, err.status);
    }
    console.error("Error en Function ai-analyze:", err);
    return errorResponse("No se pudo analizar el documento con IA.", 500);
  }
}

export const config: Config = {
  path: "/api/ai/analyze",
};
