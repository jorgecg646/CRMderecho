import { Check, Copy, Loader2, Mail, RefreshCw, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";

interface EmailDraftModalProps {
  open: boolean;
  caseId: string;
  referenceCode: string;
  onClose: () => void;
}

interface EmailDraftResponse {
  asunto: string;
  cuerpo: string;
  clientEmail: string | null;
  clientName: string;
  model?: string;
}

export function EmailDraftModal({
  open,
  caseId,
  referenceCode,
  onClose,
}: EmailDraftModalProps) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [clientEmail, setClientEmail] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateDraft = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const data = await apiRequest<EmailDraftResponse>("/api/ai/email-draft", {
        method: "POST",
        body: JSON.stringify({ caseId }),
      });
      setSubject(data.asunto);
      setBody(data.cuerpo);
      setClientEmail(data.clientEmail);
      setClientName(data.clientName);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo redactar el borrador de correo.",
      );
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    if (open) {
      void generateDraft();
    }
  }, [open, generateDraft]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCopy() {
    const fullText = `Asunto: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar automáticamente; selecciona el texto manualmente.");
    }
  }

  const mailtoHref = `mailto:${encodeURIComponent(clientEmail ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-draft-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-gold-600">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                Borrador con IA · {referenceCode}
              </span>
            </div>
            <h2 id="email-draft-title" className="mt-1 font-serif text-xl text-navy-950">
              Actualización para el cliente
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar borrador"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold-600" />
              <p className="mt-3 text-sm font-medium text-navy-950">
                Redactando actualización en lenguaje claro...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Usando fase actual, últimas actuaciones y próximos plazos del expediente.
              </p>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                {error}
              </div>
              <button
                type="button"
                onClick={() => void generateDraft()}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Destinatario:{" "}
                <span className="font-medium text-navy-950">
                  {clientName}
                  {clientEmail ? ` <${clientEmail}>` : " (sin correo registrado)"}
                </span>
              </p>

              <div>
                <label htmlFor="draft-subject" className="block text-xs font-medium text-slate-600">
                  Asunto
                </label>
                <input
                  id="draft-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="draft-body" className="block text-xs font-medium text-slate-600">
                  Cuerpo del correo (editable antes de copiar o enviar)
                </label>
                <textarea
                  id="draft-body"
                  rows={11}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-6 py-3">
          <button
            type="button"
            onClick={() => void generateDraft()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerar
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={loading || !body}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-navy-950 hover:bg-stone-50 disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </button>
            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-navy-800"
            >
              <Mail className="h-3.5 w-3.5" />
              Abrir en correo
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
