import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Hash,
  Loader2,
  RefreshCw,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AiAnalysis } from "../db/schema";
import { ApiError, apiRequest } from "../lib/api";

interface AiAnalysisModalProps {
  open: boolean;
  documentId: string | null;
  filename: string;
  onClose: () => void;
  onAnalyzed?: (documentId: string, summary: string) => void;
}

interface AnalyzeResponse {
  documentId: string;
  filename: string;
  analysis: AiAnalysis;
  cached: boolean;
  model?: string;
}

export function AiAnalysisModal({
  open,
  documentId,
  filename,
  onClose,
  onAnalyzed,
}: AiAnalysisModalProps) {
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [cached, setCached] = useState(false);
  const [model, setModel] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onAnalyzedRef = useRef(onAnalyzed);
  onAnalyzedRef.current = onAnalyzed;

  const runAnalysis = useCallback(
    async (force: boolean) => {
      if (!documentId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<AnalyzeResponse>("/api/ai/analyze", {
          method: "POST",
          body: JSON.stringify({ documentId, force }),
        });
        setAnalysis(res.analysis);
        setCached(res.cached);
        setModel(res.model);
        onAnalyzedRef.current?.(documentId, res.analysis.resumen);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "No se pudo completar el análisis documental.",
        );
      } finally {
        setLoading(false);
      }
    },
    [documentId],
  );

  useEffect(() => {
    if (open && documentId) {
      setAnalysis(null);
      setCached(false);
      setModel(undefined);
      void runAnalysis(false);
    }
  }, [open, documentId, runAnalysis]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !documentId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-analysis-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-gold-600">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                Análisis documental con IA
              </span>
            </div>
            <h2
              id="ai-analysis-title"
              className="mt-1 truncate font-serif text-xl text-navy-950"
              title={filename}
            >
              {filename}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar análisis"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold-600" />
              <p className="mt-3 text-sm font-medium text-navy-950">
                Analizando el documento con Gemini...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Extrayendo partes, órgano judicial, fechas clave y acciones sugeridas.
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
                onClick={() => void runAnalysis(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar análisis
              </button>
            </div>
          ) : analysis ? (
            <div className="space-y-5">
              {/* Meta badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-navy-950 px-3 py-1 text-xs font-medium text-white">
                  {analysis.tipoDocumento}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-gold-50 px-2.5 py-1 text-xs font-medium text-gold-700 ring-1 ring-gold-500/25">
                  <Sparkles className="h-3 w-3" />
                  {cached ? "Recuperado de caché" : model ?? "Análisis generado"}
                </span>
              </div>

              {/* Resumen */}
              <section className="rounded-xl border border-stone-200 bg-stone-50/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Resumen ejecutivo
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {analysis.resumen}
                </p>
              </section>

              {/* Juzgado & Autos */}
              {(analysis.organoJudicial || analysis.numeroAutos) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-stone-200 bg-white p-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      <Building2 className="h-3.5 w-3.5" />
                      Órgano judicial
                    </p>
                    <p className="mt-1 text-sm text-navy-950">
                      {analysis.organoJudicial ?? "No consta"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-white p-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      <Hash className="h-3.5 w-3.5" />
                      Número de autos
                    </p>
                    <p className="mt-1 font-mono text-sm text-navy-950">
                      {analysis.numeroAutos ?? "No consta"}
                    </p>
                  </div>
                </div>
              )}

              {/* Partes */}
              {analysis.partes.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <Users className="h-3.5 w-3.5" />
                    Partes identificadas
                  </h3>
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {analysis.partes.map((p, idx) => (
                      <li
                        key={`${p.nombre}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-navy-950">{p.nombre}</span>
                        <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-slate-600">
                          {p.rol}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Fechas clave */}
              {analysis.fechasClave.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Fechas clave detectadas
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {analysis.fechasClave.map((f, idx) => (
                      <li
                        key={`${f.fecha}-${idx}`}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-amber-900">{f.fecha}</span>
                          <span className="mx-1.5 text-amber-400">·</span>
                          <span className="text-slate-800">{f.descripcion}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Acciones sugeridas */}
              {analysis.accionesSugeridas.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Acciones sugeridas
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {analysis.accionesSugeridas.map((acc, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-slate-700"
                      >
                        <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />
                        <span>{acc}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <p className="text-[11px] text-slate-400">
                Análisis generado como apoyo informativo a partir del texto del documento; revisa
                siempre la resolución original antes de actuar.
              </p>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-stone-100 px-6 py-3">
          {analysis && !loading ? (
            <button
              type="button"
              onClick={() => void runAnalysis(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-stone-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reanalizar
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-navy-950 px-4 py-1.5 text-xs font-medium text-white hover:bg-navy-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
