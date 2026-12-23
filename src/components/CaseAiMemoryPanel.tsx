import { BrainCircuit, Check, Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";
import type { CaseRecord } from "../lib/validation/cases";

interface CaseAiMemoryPanelProps {
  caseId: string;
  initialMemory: string | null | undefined;
  onSaved?: (memory: string | null) => void;
}

export function CaseAiMemoryPanel({
  caseId,
  initialMemory,
  onSaved,
}: CaseAiMemoryPanelProps) {
  const [value, setValue] = useState(initialMemory ?? "");
  const [baseline, setBaseline] = useState(initialMemory ?? "");
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const next = initialMemory ?? "";
    setValue(next);
    setBaseline(next);
  }, [initialMemory, caseId]);

  const isDirty = value.trim() !== baseline.trim();
  const hasSavedMemory = baseline.trim().length > 0;

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSavedFeedback(false);
    try {
      const normalized = value.trim();
      const data = await apiRequest<{ case: CaseRecord }>(`/api/expedientes/${caseId}`, {
        method: "PATCH",
        body: JSON.stringify({ aiMemory: normalized }),
      });
      const updated = data.case.aiMemory ?? "";
      setValue(updated);
      setBaseline(updated);
      setSavedFeedback(true);
      onSaved?.(data.case.aiMemory ?? null);
      window.setTimeout(() => setSavedFeedback(false), 3000);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo guardar la memoria IA del expediente.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-navy-950">
          <BrainCircuit className="h-4 w-4 text-gold-600" />
          <h2 className="font-serif text-lg">Memoria IA del asunto</h2>
        </div>
        {hasSavedMemory && (
          <span className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-medium text-gold-600">
            Activa en Asistente y Correos
          </span>
        )}
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-500 print:hidden">
        Instrucciones, hechos clave o tono preferido para este expediente. El asistente IA y el
        redactor de correos las aplicarán automáticamente.
      </p>

      <div className="mt-3 print:hidden">
        <label htmlFor="case-ai-memory" className="sr-only">
          Memoria e instrucciones de IA del expediente
        </label>
        <textarea
          id="case-ai-memory"
          name="aiMemory"
          rows={3}
          maxLength={2000}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (savedFeedback) setSavedFeedback(false);
            if (error) setError(null);
          }}
          placeholder="Ej. Cliente prefiere trato de usted y resúmenes breves. Destacar siempre la cláusula 4ª sobre devolución de fianza."
          className="w-full rounded-lg border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
        />

        {error && (
          <p role="alert" className="mt-1.5 text-xs text-red-600">
            {error}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">{value.length}/2000 caracteres</span>
          <div className="flex items-center gap-2">
            {savedFeedback && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                Memoria guardada
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !isDirty}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-navy-800 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Guardar memoria
            </button>
          </div>
        </div>
      </div>

      {/* Versión limpia solo para impresión */}
      <p className="mt-2 hidden whitespace-pre-line text-sm text-slate-700 print:block">
        {hasSavedMemory ? baseline : "Sin instrucciones específicas registradas."}
      </p>
    </section>
  );
}
