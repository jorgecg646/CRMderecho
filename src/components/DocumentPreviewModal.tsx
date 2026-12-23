import { Download, X } from "lucide-react";
import { useEffect } from "react";
import type { DocumentRecord } from "../lib/validation/documents";

interface DocumentPreviewModalProps {
  document: DocumentRecord | null;
  onClose: () => void;
}

/**
 * Visor modal reutilizable para previsualizar PDFs e imágenes protegidas
 * desde /api/archivos/:id sin salir de la pantalla actual.
 */
export function DocumentPreviewModal({ document: doc, onClose }: DocumentPreviewModalProps) {
  useEffect(() => {
    if (!doc) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa de ${doc.filename}`}
    >
      <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <p className="truncate text-sm font-medium text-navy-950">{doc.filename}</p>
          <div className="flex items-center gap-2">
            <a
              href={`/api/archivos/${doc.id}?download=1`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-950 hover:bg-stone-50"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-stone-100">
          {doc.mimeType.startsWith("image/") ? (
            <div className="flex h-full items-center justify-center p-4">
              <img
                src={`/api/archivos/${doc.id}`}
                alt={doc.filename}
                className="max-h-full max-w-full rounded-lg shadow-sm"
              />
            </div>
          ) : (
            <iframe
              src={`/api/archivos/${doc.id}`}
              title={doc.filename}
              className="h-full w-full border-0"
            />
          )}
        </div>
      </div>
    </div>
  );
}
