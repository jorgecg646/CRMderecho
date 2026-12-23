import { z } from "zod";

export const DOCUMENT_TYPES = [
  "demanda",
  "contrato",
  "notificacion",
  "prueba",
  "otro",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  demanda: "Demanda",
  contrato: "Contrato",
  notificacion: "Notificación",
  prueba: "Prueba",
  otro: "Otro",
};

export const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".png",
  ".jpg",
  ".jpeg",
  ".eml",
] as const;

export const ALLOWED_ACCEPT_ATTR = ALLOWED_EXTENSIONS.join(",");
export const ALLOWED_EXTENSIONS_LABEL = ".pdf, .doc, .docx, .png, .jpg, .eml";
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024; // 4 MB

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".eml": "message/rfc822",
};

export function getFileExtension(filename: string): string {
  const clean = filename.trim().toLowerCase();
  const idx = clean.lastIndexOf(".");
  return idx === -1 ? "" : clean.slice(idx);
}

export function sanitizeFilename(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "documento";
  const cleaned = base
    .replace(/[\r\n\t\0"]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : "documento";
}

export function validateDocumentFileMeta(filename: string, sizeBytes: number): string | null {
  const ext = getFileExtension(filename);
  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
    return `Formato no permitido. Sube archivos ${ALLOWED_EXTENSIONS_LABEL}.`;
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return "El archivo está vacío.";
  }
  if (sizeBytes > MAX_DOCUMENT_BYTES) {
    return "El archivo supera el límite máximo permitido de 4 MB.";
  }
  return null;
}

export function inferCanonicalMimeType(filename: string): string {
  const ext = getFileExtension(filename);
  return EXTENSION_MIME_MAP[ext] ?? "application/octet-stream";
}

export function isPreviewableMime(mimeType: string): boolean {
  return mimeType === "application/pdf" || mimeType === "image/png" || mimeType === "image/jpeg";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const documentTypeSchema = z.enum(DOCUMENT_TYPES, {
  error: "Selecciona un tipo de documento válido.",
});

export interface DocumentRecord {
  id: string;
  clientId: string;
  clientName?: string | null;
  clientGdprConsent?: boolean | null;
  caseId: string | null;
  caseTitle?: string | null;
  caseReferenceCode?: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  docType: DocumentType;
  aiSummary: string | null;
  hasAiAnalysis?: boolean;
  uploadedAt: string;
}
