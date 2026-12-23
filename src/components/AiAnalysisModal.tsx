import {
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Hash,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AiAnalysis } from "../db/schema";
import { ApiError, apiRequest } from "../lib/api";
import { notifyDeadlinesChanged } from "../lib/deadlines-events";
import {
  DEADLINE_PRIORITIES,
  DEADLINE_PRIORITY_LABELS,
  type DeadlinePriority,
  type DeadlineRecord,
} from "../lib/validation/deadlines";

interface AiAnalysisModalProps {
  open: boolean;
  documentId: string | null;
  caseId?: string | null;
  filename: string;
  clientGdprConsent?: boolean | null;
  hasAiAnalysis?: boolean;
  onClose: () => void;
  onAnalyzed?: (documentId: string, summary: string) => void;
}

interface AnalyzeResponse {
  documentId: string;
  filename: string;
  analysis: AiAnalysis;
  cached: boolean;
  model?: string;
  clientGdprConsent?: boolean;
  piiMasked?: {
    applied: boolean;
    counts?: { taxIds: number; emails: number; phones: number; total: number };
  };
}

const MONTHS_ES: Record<string, string> = {
  enero: "01",
  febrero: "02",
  marzo: "03",
  abril: "04",
  mayo: "05",
  junio: "06",
  julio: "07",
  agosto: "08",
  septiembre: "09",
  setiembre: "09",
  octubre: "10",
  noviembre: "11",
  diciembre: "12",
};

function parseIsoDateCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const dmy = trimmed.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  const esText = trimmed
    .toLowerCase()
    .match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/);
  if (esText) {
    const [, d, monthName, y] = esText;
    const mm = MONTHS_ES[monthName];
    if (mm) return `${y}-${mm}-${d.padStart(2, "0")}`;
  }

  return "";
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function AiAnalysisModal({
  open,
  documentId,
  caseId,
  filename,
  clientGdprConsent,
  hasAiAnalysis = false,
  onClose,
  onAnalyzed,
}: AiAnalysisModalProps) {
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [cached, setCached] = useState(false);
  const [model, setModel] = useState<string | undefined>(undefined);
  const [piiApplied, setPiiApplied] = useState(false);
  const [resolvedGdpr, setResolvedGdpr] = useState<boolean | null>(
    clientGdprConsent ?? null,
  );
  const [showRgpdGate, setShowRgpdGate] = useState(false);
  const [maskPii, setMaskPii] = useState(clientGdprConsent === false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // EXT-01: Crear plazo con un clic desde fechasClave
  const [existingDeadlines, setExistingDeadlines] = useState<DeadlineRecord[]>([]);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDate, setDraftDate] = useState("");
  const [draftPriority, setDraftPriority] = useState<DeadlinePriority>("alta");
  const [savingDeadline, setSavingDeadline] = useState(false);
  const [deadlineFeedback, setDeadlineFeedback] = useState<string | null>(null);
  const [deadlineError, setDeadlineError] = useState<string | null>(null);

  const onAnalyzedRef = useRef(onAnalyzed);
  onAnalyzedRef.current = onAnalyzed;

  const runAnalysis = useCallback(
    async (force: boolean, useMask: boolean) => {
      if (!documentId) return;
      setShowRgpdGate(false);
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<AnalyzeResponse>("/api/ai/analyze", {
          method: "POST",
          body: JSON.stringify({ documentId, force, maskPii: useMask }),
        });
        setAnalysis(res.analysis);
        setCached(res.cached);
        setModel(res.model);
        setPiiApplied(Boolean(res.piiMasked?.applied));
        if (typeof res.clientGdprConsent === "boolean") {
          setResolvedGdpr(res.clientGdprConsent);
        }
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

  const loadCaseDeadlines = useCallback(async () => {
    if (!caseId) {
      setExistingDeadlines([]);
      return;
    }
    try {
      const data = await apiRequest<{ deadlines: DeadlineRecord[] }>(
        `/api/plazos?caseId=${caseId}`,
      );
      setExistingDeadlines(data.deadlines);
    } catch {
      // No bloquea la visualización del análisis
    }
  }, [caseId]);

  useEffect(() => {
    if (!open || !documentId) return;
    setAnalysis(null);
    setCached(false);
    setModel(undefined);
    setPiiApplied(false);
    setError(null);
    setAddingIndex(null);
    setDeadlineFeedback(null);
    setDeadlineError(null);
    setResolvedGdpr(clientGdprConsent ?? null);
    setMaskPii(clientGdprConsent === false);

    void loadCaseDeadlines();

    // EXT-04: si no hay caché previa y el cliente NO tiene RGPD firmado, mostrar aviso previo
    if (!hasAiAnalysis && clientGdprConsent === false) {
      setShowRgpdGate(true);
      return;
    }

    void runAnalysis(false, clientGdprConsent === false);
  }, [open, documentId, clientGdprConsent, hasAiAnalysis, runAnalysis, loadCaseDeadlines]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !documentId) return null;

  function isDuplicateDate(rawDate: string, description: string): boolean {
    const iso = parseIsoDateCandidate(rawDate);
    if (!iso) return false;
    const normDesc = normalizeText(description);
    return existingDeadlines.some(
      (d) =>
        d.dueDate === iso &&
        (normalizeText(d.title) === normDesc ||
          normalizeText(d.title).includes(normDesc.slice(0, 18)) ||
          normDesc.includes(normalizeText(d.title).slice(0, 18))),
    );
  }

  function openAddDeadline(index: number, rawDate: string, description: string) {
    setAddingIndex(index);
    setDraftTitle(description.slice(0, 180));
    setDraftDate(parseIsoDateCandidate(rawDate));
    setDraftPriority("alta");
    setDeadlineError(null);
    setDeadlineFeedback(null);
  }

  async function saveDeadlineFromAi() {
    if (!caseId) return;
    if (draftTitle.trim().length < 3 || !draftDate) {
      setDeadlineError("Indica el título (mín. 3 caracteres) y una fecha AAAA-MM-DD válida.");
      return;
    }

    setSavingDeadline(true);
    setDeadlineError(null);
    try {
      const res = await apiRequest<{ deadline: DeadlineRecord }>("/api/plazos", {
        method: "POST",
        body: JSON.stringify({
          caseId,
          title: draftTitle.trim(),
          dueDate: draftDate,
          priority: draftPriority,
        }),
      });
      setExistingDeadlines((prev) => [...prev, res.deadline]);
      setAddingIndex(null);
      setDeadlineFeedback(`Plazo «${res.deadline.title}» guardado en el expediente.`);
      notifyDeadlinesChanged();
    } catch (err) {
      setDeadlineError(err instanceof ApiError ? err.message : "No se pudo guardar el plazo.");
    } finally {
      setSavingDeadline(false);
    }
  }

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
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold-600">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Análisis documental con IA
              </span>
              {resolvedGdpr === true && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                  <ShieldCheck className="h-3 w-3" />
                  RGPD firmado
                </span>
              )}
              {resolvedGdpr === false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-600/25">
                  <ShieldAlert className="h-3 w-3" />
                  RGPD pendiente
                </span>
              )}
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
          {showRgpdGate ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <h3 className="font-semibold text-amber-900">
                      Este cliente aún no tiene el consentimiento RGPD firmado
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800">
                      Antes de enviar información de este documento a Gemini, confirma si deseas
                      continuar. Puedes activar el enmascaramiento básico para ocultar
                      NIF/NIE/CIF, correos y teléfonos en los metadatos y pedir que no se
                      reproduzcan en la respuesta.
                    </p>
                  </div>
                </div>
              </div>

              <label
                htmlFor="rgpd-mask-pii"
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs"
              >
                <input
                  id="rgpd-mask-pii"
                  name="maskPii"
                  type="checkbox"
                  checked={maskPii}
                  onChange={(e) => setMaskPii(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-stone-300 accent-navy-950"
                />
                <span>
                  <span className="font-semibold text-navy-950">
                    Enmascarar datos personales (recomendado)
                  </span>
                  <span className="mt-0.5 block text-slate-600">
                    Oculta NIF/NIE/CIF, correos electrónicos y teléfonos en el texto enviado y
                    solicita a Gemini que no incluya identificadores personales en el resumen.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void runAnalysis(false, maskPii)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-4 py-2 text-xs font-medium text-white hover:bg-navy-800"
                >
                  <Sparkles className="h-3.5 w-3.5 text-gold-400" />
                  Analizar igualmente con IA
                </button>
              </div>
            </div>
          ) : loading ? (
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
                onClick={() => void runAnalysis(false, maskPii)}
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
                {piiApplied && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                    <ShieldCheck className="h-3 w-3" />
                    Datos personales enmascarados
                  </span>
                )}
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

              {/* Fechas clave + EXT-01 Crear plazo en 1 clic */}
              {analysis.fechasClave.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Fechas clave detectadas
                  </h3>

                  {deadlineFeedback && (
                    <p
                      role="status"
                      className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      <span>{deadlineFeedback}</span>
                    </p>
                  )}

                  <ul className="mt-2 space-y-2">
                    {analysis.fechasClave.map((f, idx) => {
                      const alreadySaved = caseId ? isDuplicateDate(f.fecha, f.descripcion) : false;
                      const isAdding = addingIndex === idx;

                      return (
                        <li
                          key={`${f.fecha}-${idx}`}
                          className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="font-mono font-semibold text-amber-900">
                                {f.fecha}
                              </span>
                              <span className="mx-1.5 text-amber-400">·</span>
                              <span className="text-slate-800">{f.descripcion}</span>
                              {f.citaLiteral && (
                                <blockquote className="mt-1.5 rounded-r border-l-2 border-gold-500 bg-white/80 px-2.5 py-1 text-[11px] italic leading-relaxed text-slate-600">
                                  «{f.citaLiteral}»
                                </blockquote>
                              )}
                            </div>

                            {caseId &&
                              (alreadySaved ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                                  <Check className="h-3 w-3" />
                                  Plazo guardado
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openAddDeadline(idx, f.fecha, f.descripcion)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-navy-950 transition-colors hover:bg-navy-950 hover:text-white"
                                >
                                  <Plus className="h-3 w-3" />
                                  Añadir plazo
                                </button>
                              ))}
                          </div>

                          {isAdding && (
                            <div className="mt-2.5 space-y-2 rounded-lg border border-stone-200 bg-white p-3">
                              <div>
                                <label
                                  htmlFor={`ai-dl-title-${idx}`}
                                  className="block text-[11px] font-medium text-slate-600"
                                >
                                  Título del plazo
                                </label>
                                <input
                                  id={`ai-dl-title-${idx}`}
                                  name="deadlineTitle"
                                  type="text"
                                  value={draftTitle}
                                  onChange={(e) => setDraftTitle(e.target.value)}
                                  className="mt-1 w-full rounded-md border border-stone-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                                />
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={`ai-dl-date-${idx}`}
                                    className="block text-[11px] font-medium text-slate-600"
                                  >
                                    Fecha límite
                                  </label>
                                  <input
                                    id={`ai-dl-date-${idx}`}
                                    name="deadlineDate"
                                    type="date"
                                    value={draftDate}
                                    onChange={(e) => setDraftDate(e.target.value)}
                                    className="mt-1 w-full rounded-md border border-stone-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`ai-dl-prio-${idx}`}
                                    className="block text-[11px] font-medium text-slate-600"
                                  >
                                    Prioridad
                                  </label>
                                  <select
                                    id={`ai-dl-prio-${idx}`}
                                    name="deadlinePriority"
                                    value={draftPriority}
                                    onChange={(e) =>
                                      setDraftPriority(e.target.value as DeadlinePriority)
                                    }
                                    className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                                  >
                                    {DEADLINE_PRIORITIES.map((p) => (
                                      <option key={p} value={p}>
                                        {DEADLINE_PRIORITY_LABELS[p]}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              {deadlineError && (
                                <p role="alert" className="text-[11px] text-red-600">
                                  {deadlineError}
                                </p>
                              )}
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAddingIndex(null)}
                                  disabled={savingDeadline}
                                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-stone-50"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void saveDeadlineFromAi()}
                                  disabled={savingDeadline}
                                  className="inline-flex items-center gap-1 rounded-md bg-navy-950 px-3 py-1 text-[11px] font-medium text-white hover:bg-navy-800 disabled:opacity-60"
                                >
                                  {savingDeadline && <Loader2 className="h-3 w-3 animate-spin" />}
                                  Guardar plazo
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {!caseId && (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Este documento no está vinculado a un expediente; vincúlalo para añadir plazos
                      en un clic.
                    </p>
                  )}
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
          {analysis && !loading && !showRgpdGate ? (
            <button
              type="button"
              onClick={() => void runAnalysis(true, maskPii)}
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
