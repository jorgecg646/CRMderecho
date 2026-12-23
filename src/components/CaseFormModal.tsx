import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import { ConflictAlert, useConflictCheck } from "./ConflictAlert";
import {
  CASE_JURISDICTION_LABELS,
  CASE_JURISDICTIONS,
  CASE_PHASE_LABELS,
  CASE_PHASES,
  caseInputSchema,
  validateCaseField,
  type CaseFormValues,
  type CaseJurisdiction,
  type CasePhase,
  type CaseRecord,
  type ValidatedCaseField,
} from "../lib/validation/cases";
import type { ClientRecord } from "../lib/validation/clients";

interface CaseFormModalProps {
  open: boolean;
  caseItem?: CaseRecord | null;
  defaultClientId?: string;
  defaultClientName?: string;
  onClose: () => void;
  onSaved: (saved: CaseRecord) => void;
}

const VALIDATED_FIELDS: ValidatedCaseField[] = [
  "clientId",
  "title",
  "referenceCode",
  "courtNumber",
  "courtName",
  "oppositeParty",
  "description",
];

type FieldErrors = Partial<Record<ValidatedCaseField, string>>;
type TouchedFields = Partial<Record<ValidatedCaseField, boolean>>;

function toFormValues(
  caseItem?: CaseRecord | null,
  defaultClientId?: string,
): CaseFormValues {
  if (!caseItem) {
    return {
      clientId: defaultClientId ?? "",
      title: "",
      referenceCode: "",
      courtNumber: "",
      courtName: "",
      jurisdiction: "civil",
      oppositeParty: "",
      phase: "estudio",
      description: "",
    };
  }
  return {
    clientId: caseItem.clientId,
    title: caseItem.title,
    referenceCode: caseItem.referenceCode,
    courtNumber: caseItem.courtNumber ?? "",
    courtName: caseItem.courtName ?? "",
    jurisdiction: caseItem.jurisdiction,
    oppositeParty: caseItem.oppositeParty ?? "",
    phase: caseItem.phase,
    description: caseItem.description ?? "",
  };
}

function inputClasses(hasError: boolean, isValid: boolean): string {
  const base =
    "mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none transition-colors";
  if (hasError) {
    return `${base} border-red-400 bg-red-50/40 pr-9 focus:border-red-500 focus:ring-red-500/20`;
  }
  if (isValid) {
    return `${base} border-emerald-400 bg-white pr-9 focus:border-emerald-500 focus:ring-emerald-500/20`;
  }
  return `${base} border-stone-300 bg-white focus:border-gold-500 focus:ring-gold-500/20`;
}

function FieldMessage({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-1 flex items-start gap-1 text-xs text-red-600">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{error}</span>
    </p>
  );
}

function FieldStateIcon({ error, isValid }: { error?: string; isValid: boolean }) {
  if (error) {
    return (
      <AlertCircle
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-red-500"
      />
    );
  }
  if (isValid) {
    return (
      <CheckCircle2
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-emerald-600"
      />
    );
  }
  return null;
}

export function CaseFormModal({
  open,
  caseItem,
  defaultClientId,
  defaultClientName,
  onClose,
  onSaved,
}: CaseFormModalProps) {
  const [form, setForm] = useState<CaseFormValues>(() =>
    toFormValues(caseItem, defaultClientId),
  );
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const timersRef = useRef<Partial<Record<ValidatedCaseField, number>>>({});
  const isEditing = Boolean(caseItem);
  const oppositeConflict = useConflictCheck(form.oppositeParty, {
    enabled: open,
    excludeCaseId: caseItem?.id,
  });

  useEffect(() => {
    if (!open) return;
    setForm(toFormValues(caseItem, defaultClientId));
    setFieldErrors({});
    setTouched({});
    setServerError(null);

    let active = true;
    setLoadingClients(true);
    apiRequest<{ clients: ClientRecord[] }>("/api/clientes")
      .then((data) => {
        if (active) setClients(data.clients);
      })
      .catch(() => {
        if (active && !defaultClientId) {
          setServerError("No se pudo cargar la lista de clientes.");
        }
      })
      .finally(() => {
        if (active) setLoadingClients(false);
      });

    return () => {
      active = false;
      for (const id of Object.values(timersRef.current)) {
        if (id) window.clearTimeout(id);
      }
      timersRef.current = {};
    };
  }, [open, caseItem, defaultClientId]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  function runFieldValidation(field: ValidatedCaseField, value: string) {
    const err = validateCaseField(field, value);
    setFieldErrors((prev) => {
      if (!err && !(field in prev)) return prev;
      const next = { ...prev };
      if (err) {
        next[field] = err;
      } else {
        delete next[field];
      }
      return next;
    });
  }

  function handleFieldChange(field: ValidatedCaseField, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setServerError(null);

    if (field === "clientId") {
      setTouched((prev) => ({ ...prev, clientId: true }));
      runFieldValidation("clientId", value);
      return;
    }

    const existingTimer = timersRef.current[field];
    if (existingTimer) window.clearTimeout(existingTimer);

    timersRef.current[field] = window.setTimeout(() => {
      if (value.trim().length > 0 || touched[field]) {
        setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
        runFieldValidation(field, value);
      } else {
        setFieldErrors((prev) => {
          if (!(field in prev)) return prev;
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    }, 400);
  }

  function handleFieldBlur(field: ValidatedCaseField) {
    const existingTimer = timersRef.current[field];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      delete timersRef.current[field];
    }

    const value = form[field];
    if (field !== "title" && field !== "clientId" && value.trim().length === 0) {
      setFieldErrors((prev) => {
        if (!(field in prev)) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return;
    }

    setTouched((prev) => ({ ...prev, [field]: true }));
    runFieldValidation(field, value);
  }

  function isFieldValid(field: ValidatedCaseField): boolean {
    return Boolean(touched[field]) && !fieldErrors[field] && form[field].trim().length > 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const nextErrors: FieldErrors = {};
    const nextTouched: TouchedFields = {};
    for (const field of VALIDATED_FIELDS) {
      const err = validateCaseField(field, form[field]);
      nextTouched[field] = true;
      if (err) {
        nextErrors[field] = err;
      }
    }
    setTouched(nextTouched);
    setFieldErrors(nextErrors);

    const firstInvalid = VALIDATED_FIELDS.find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(`case-${firstInvalid}`)?.focus();
      return;
    }

    const parsed = caseInputSchema.safeParse(form);
    if (!parsed.success) {
      setServerError(parsed.error.issues[0]?.message ?? "Revisa los datos del expediente.");
      return;
    }

    setSaving(true);
    try {
      const data =
        isEditing && caseItem
          ? await apiRequest<{ case: CaseRecord }>(`/api/expedientes/${caseItem.id}`, {
              method: "PATCH",
              body: JSON.stringify(form),
            })
          : await apiRequest<{ case: CaseRecord }>("/api/expedientes", {
              method: "POST",
              body: JSON.stringify(form),
            });
      onSaved(data.case);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError("No se pudo guardar el expediente. Inténtalo de nuevo.");
      }
    } finally {
      setSaving(false);
    }
  }

  const clientOptions =
    defaultClientId && defaultClientName && !clients.some((c) => c.id === defaultClientId)
      ? [{ id: defaultClientId, fullName: defaultClientName, taxId: null } as ClientRecord, ...clients]
      : clients;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="case-modal-title" className="font-serif text-xl text-navy-950">
              {isEditing ? "Editar expediente" : "Nuevo expediente"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Si dejas el código de referencia vacío, se asignará automáticamente (EXP-{new Date().getFullYear()}-XXX).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
            aria-label="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {serverError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="case-clientId" className="block text-sm font-medium text-slate-700">
                Cliente vinculado <span className="text-red-600">*</span>
              </label>
              <select
                id="case-clientId"
                value={form.clientId}
                onChange={(e) => handleFieldChange("clientId", e.target.value)}
                onBlur={() => handleFieldBlur("clientId")}
                disabled={loadingClients && clientOptions.length === 0}
                aria-invalid={Boolean(fieldErrors.clientId)}
                className={inputClasses(Boolean(fieldErrors.clientId), false)}
              >
                <option value="">
                  {loadingClients ? "Cargando clientes..." : "Selecciona un cliente"}
                </option>
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                    {c.taxId ? ` (${c.taxId})` : ""}
                  </option>
                ))}
              </select>
              <FieldMessage error={fieldErrors.clientId} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="case-title" className="block text-sm font-medium text-slate-700">
                Título del asunto <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="case-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => handleFieldChange("title", e.target.value)}
                  onBlur={() => handleFieldBlur("title")}
                  aria-invalid={Boolean(fieldErrors.title)}
                  placeholder="Ej. Reclamación de cantidad por impago de alquiler"
                  className={inputClasses(Boolean(fieldErrors.title), isFieldValid("title"))}
                />
                <FieldStateIcon error={fieldErrors.title} isValid={isFieldValid("title")} />
              </div>
              <FieldMessage error={fieldErrors.title} />
            </div>

            <div>
              <label
                htmlFor="case-referenceCode"
                className="block text-sm font-medium text-slate-700"
              >
                Código de referencia
              </label>
              <div className="relative">
                <input
                  id="case-referenceCode"
                  type="text"
                  value={form.referenceCode}
                  onChange={(e) => handleFieldChange("referenceCode", e.target.value)}
                  onBlur={() => handleFieldBlur("referenceCode")}
                  aria-invalid={Boolean(fieldErrors.referenceCode)}
                  placeholder={`Automático (EXP-${new Date().getFullYear()}-XXX)`}
                  className={`${inputClasses(
                    Boolean(fieldErrors.referenceCode),
                    isFieldValid("referenceCode"),
                  )} font-mono uppercase`}
                />
                <FieldStateIcon
                  error={fieldErrors.referenceCode}
                  isValid={isFieldValid("referenceCode")}
                />
              </div>
              <FieldMessage error={fieldErrors.referenceCode} />
            </div>

            <div>
              <label htmlFor="case-courtNumber" className="block text-sm font-medium text-slate-700">
                Nº de autos
              </label>
              <input
                id="case-courtNumber"
                type="text"
                value={form.courtNumber}
                onChange={(e) => handleFieldChange("courtNumber", e.target.value)}
                onBlur={() => handleFieldBlur("courtNumber")}
                aria-invalid={Boolean(fieldErrors.courtNumber)}
                placeholder="Ej. Procedimiento Ordinario 412/2026"
                className={inputClasses(Boolean(fieldErrors.courtNumber), false)}
              />
              <FieldMessage error={fieldErrors.courtNumber} />
            </div>

            <div>
              <label
                htmlFor="case-jurisdiction"
                className="block text-sm font-medium text-slate-700"
              >
                Jurisdicción
              </label>
              <select
                id="case-jurisdiction"
                value={form.jurisdiction}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    jurisdiction: e.target.value as CaseJurisdiction,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              >
                {CASE_JURISDICTIONS.map((item) => (
                  <option key={item} value={item}>
                    {CASE_JURISDICTION_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="case-phase" className="block text-sm font-medium text-slate-700">
                Fase procesal
              </label>
              <select
                id="case-phase"
                value={form.phase}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    phase: e.target.value as CasePhase,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              >
                {CASE_PHASES.map((item) => (
                  <option key={item} value={item}>
                    {CASE_PHASE_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="case-courtName" className="block text-sm font-medium text-slate-700">
                Juzgado u órgano judicial
              </label>
              <input
                id="case-courtName"
                type="text"
                value={form.courtName}
                onChange={(e) => handleFieldChange("courtName", e.target.value)}
                onBlur={() => handleFieldBlur("courtName")}
                aria-invalid={Boolean(fieldErrors.courtName)}
                placeholder="Ej. Juzgado de 1ª Instancia nº 4 de Sevilla"
                className={inputClasses(Boolean(fieldErrors.courtName), false)}
              />
              <FieldMessage error={fieldErrors.courtName} />
            </div>

            <div>
              <label
                htmlFor="case-oppositeParty"
                className="block text-sm font-medium text-slate-700"
              >
                Parte contraria
              </label>
              <input
                id="case-oppositeParty"
                type="text"
                value={form.oppositeParty}
                onChange={(e) => handleFieldChange("oppositeParty", e.target.value)}
                onBlur={() => handleFieldBlur("oppositeParty")}
                aria-invalid={Boolean(fieldErrors.oppositeParty)}
                placeholder="Ej. Inmobiliaria Sur S.A."
                className={inputClasses(Boolean(fieldErrors.oppositeParty), false)}
              />
              <FieldMessage error={fieldErrors.oppositeParty} />
              <ConflictAlert
                conflicts={oppositeConflict.conflicts}
                checking={oppositeConflict.checking}
                heading="Posible conflicto con la parte contraria"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="case-description" className="block text-sm font-medium text-slate-700">
                Descripción y observaciones
              </label>
              <textarea
                id="case-description"
                rows={4}
                value={form.description}
                onChange={(e) => handleFieldChange("description", e.target.value)}
                onBlur={() => handleFieldBlur("description")}
                aria-invalid={Boolean(fieldErrors.description)}
                placeholder="Resumen de hechos, estrategia procesal o acuerdos previos..."
                className={inputClasses(Boolean(fieldErrors.description), false)}
              />
              <FieldMessage error={fieldErrors.description} />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50 disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Guardando..." : isEditing ? "Guardar cambios" : "Crear expediente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
