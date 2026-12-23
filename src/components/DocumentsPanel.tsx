import {
  Download,
  Eye,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AiAnalysisModal } from "./AiAnalysisModal";
import { ApiError, apiRequest } from "../lib/api";
import {
  ALLOWED_ACCEPT_ATTR,
  ALLOWED_EXTENSIONS_LABEL,
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  formatFileSize,
  isPreviewableMime,
  validateDocumentFileMeta,
  type DocumentRecord,
  type DocumentType,
} from "../lib/validation/documents";

interface DocumentsPanelProps {
  clientId: string;
  caseId?: string;
  title?: string;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DocumentsPanel({
  clientId,
  caseId,
  title = "Documentación",
}: DocumentsPanelProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showUpload, setShowUpload] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<DocumentType>("otro");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [aiDoc, setAiDoc] = useState<DocumentRecord | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (caseId) {
        params.set("caseId", caseId);
      } else {
        params.set("clientId", clientId);
      }
      const data = await apiRequest<{ documents: DocumentRecord[] }>(
        `/api/archivos?${params.toString()}`,
      );
      setDocs(data.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar los archivos.");
    } finally {
      setLoading(false);
    }
  }, [clientId, caseId]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validation = validateDocumentFileMeta(file.name, file.size);
    if (validation) {
      setSelectedFile(null);
      setUploadError(validation);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setSelectedFile(file);
  }

  async function handleUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Selecciona un archivo válido para subir.");
      return;
    }

    const validation = validateDocumentFileMeta(selectedFile.name, selectedFile.size);
    if (validation) {
      setUploadError(validation);
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("clientId", clientId);
      if (caseId) fd.append("caseId", caseId);
      fd.append("docType", docType);

      await apiRequest<{ document: DocumentRecord }>("/api/archivos", {
        method: "POST",
        body: fd,
      });

      setSelectedFile(null);
      setDocType("otro");
      if (inputRef.current) inputRef.current.value = "";
      setShowUpload(false);
      await loadDocs();
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : "No se pudo subir el archivo.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: DocumentRecord) {
    setDeletingId(doc.id);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/archivos/${doc.id}`, {
        method: "DELETE",
      });
      setDocs((prev) => prev.filter((item) => item.id !== doc.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar el archivo.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-navy-950">
          <FileText className="h-4 w-4 text-gold-600" />
          <h2 className="font-serif text-lg">
            {title} ({docs.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowUpload((v) => !v);
            setUploadError(null);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-950 hover:bg-stone-50 print:hidden"
        >
          <Upload className="h-3.5 w-3.5" />
          {showUpload ? "Cerrar" : "Subir"}
        </button>
      </div>

      {showUpload && (
        <form
          onSubmit={(e) => void handleUpload(e)}
          className="mt-4 space-y-2.5 rounded-lg border border-stone-200 bg-stone-50/70 p-3"
        >
          <input
            id="panel-upload-file"
            name="file"
            ref={inputRef}
            type="file"
            accept={ALLOWED_ACCEPT_ATTR}
            onChange={handleFileChange}
            aria-label="Seleccionar archivo"
            className="block w-full text-xs text-slate-600 file:mr-2.5 file:rounded-md file:border-0 file:bg-navy-950 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-navy-800"
          />
          <p className="text-[11px] text-slate-500">
            Permitidos: {ALLOWED_EXTENSIONS_LABEL} (máx. 4 MB).
          </p>
          <select
            id="panel-upload-doctype"
            name="docType"
            value={docType}
            onChange={(e) => setDocType(e.target.value as DocumentType)}
            aria-label="Tipo de documento"
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
          >
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          {uploadError && (
            <p role="alert" className="text-xs text-red-600">
              {uploadError}
            </p>
          )}
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-800 disabled:opacity-50"
          >
            {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {uploading ? "Subiendo..." : "Guardar archivo"}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs text-red-600">
          {error}
        </p>
      )}

      <div className="mt-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
            Cargando documentos...
          </div>
        ) : docs.length === 0 ? (
          <p className="text-xs text-slate-500">No hay archivos asociados todavía.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {docs.map((doc) => (
              <li key={doc.id} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-navy-950" title={doc.filename}>
                    {doc.filename}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {DOCUMENT_TYPE_LABELS[doc.docType] ?? doc.docType} ·{" "}
                    {formatFileSize(doc.sizeBytes)} · {formatDate(doc.uploadedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 print:hidden">
                  <button
                    type="button"
                    onClick={() => setAiDoc(doc)}
                    title={doc.hasAiAnalysis ? "Ver análisis IA" : "Analizar con IA"}
                    aria-label={
                      doc.hasAiAnalysis
                        ? `Ver análisis IA de ${doc.filename}`
                        : `Analizar ${doc.filename} con IA`
                    }
                    className={`rounded p-1 transition-colors ${
                      doc.hasAiAnalysis
                        ? "bg-gold-50 text-gold-700 hover:bg-gold-100"
                        : "text-slate-500 hover:bg-gold-50 hover:text-gold-700"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                  {isPreviewableMime(doc.mimeType) && (
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      title="Vista previa"
                      aria-label={`Previsualizar ${doc.filename}`}
                      className="rounded p-1 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <a
                    href={`/api/archivos/${doc.id}?download=1`}
                    title="Descargar"
                    aria-label={`Descargar ${doc.filename}`}
                    className="rounded p-1 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(doc)}
                    disabled={deletingId === doc.id}
                    title="Eliminar"
                    aria-label={`Eliminar ${doc.filename}`}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link
        to={caseId ? `/archivos?caseId=${caseId}` : `/archivos?clientId=${clientId}`}
        className="mt-4 inline-flex items-center text-xs font-medium text-gold-700 hover:text-gold-600 print:hidden"
      >
        Abrir gestor documental →
      </Link>

      <AiAnalysisModal
        open={Boolean(aiDoc)}
        documentId={aiDoc?.id ?? null}
        caseId={aiDoc?.caseId ?? caseId ?? null}
        filename={aiDoc?.filename ?? ""}
        clientGdprConsent={aiDoc?.clientGdprConsent ?? null}
        hasAiAnalysis={Boolean(aiDoc?.hasAiAnalysis)}
        onClose={() => setAiDoc(null)}
        onAnalyzed={(docId, summary) => {
          setDocs((prev) =>
            prev.map((d) =>
              d.id === docId ? { ...d, hasAiAnalysis: true, aiSummary: summary } : d,
            ),
          );
        }}
      />

      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Vista previa de ${previewDoc.filename}`}
        >
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
              <p className="truncate text-sm font-medium text-navy-950">{previewDoc.filename}</p>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/archivos/${previewDoc.id}?download=1`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-stone-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Cerrar vista previa"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-stone-100">
              {previewDoc.mimeType.startsWith("image/") ? (
                <div className="flex h-full items-center justify-center p-4">
                  <img
                    src={`/api/archivos/${previewDoc.id}`}
                    alt={previewDoc.filename}
                    className="max-h-full max-w-full rounded-lg shadow-sm"
                  />
                </div>
              ) : (
                <iframe
                  src={`/api/archivos/${previewDoc.id}`}
                  title={previewDoc.filename}
                  className="h-full w-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
