import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import { ConflictAlert, useConflictCheck } from "./ConflictAlert";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUSES,
  clientInputSchema,
  validateClientField,
  type ClientFormValues,
  type ClientRecord,
  type ClientStatus,
  type ValidatedClientField,
} from "../lib/validation/clients";

interface ClientFormModalProps {
  open: boolean;
  client?: ClientRecord | null;
  onClose: () => void;
  onSaved: (client: ClientRecord) => void;
}

const VALIDATED_FIELDS: ValidatedClientField[] = [
  "fullName",
  "taxId",
  "email",
  "phone",
  "address",
  "notes",
];

type FieldErrors = Partial<Record<ValidatedClientField, string>>;
type TouchedFields = Partial<Record<ValidatedClientField, boolean>>;

const EMPTY_FORM: ClientFormValues = {
  fullName: "",
  taxId: "",
  email: "",
  phone: "",
  address: "",
  status: "activo",
  gdprConsent: false,
  notes: "",
};

function toFormValues(client?: ClientRecord | null): ClientFormValues {
  if (!client) return EMPTY_FORM;
  return {
    fullName: client.fullName ?? "",
    taxId: client.taxId ?? "",
    email: client.email ?? "",
    phone: client.phone ?? "",
    address: client.address ?? "",
    status: client.status ?? "activo",
    gdprConsent: Boolean(client.gdprConsent),
    notes: client.notes ?? "",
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

export function ClientFormModal({ open, client, onClose, onSaved }: ClientFormModalProps) {
  const [form, setForm] = useState<ClientFormValues>(() => toFormValues(client));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const timersRef = useRef<Partial<Record<ValidatedClientField, number>>>({});
  const isEditing = Boolean(client);
  const nameConflict = useConflictCheck(form.fullName, {
    enabled: open,
    excludeClientId: client?.id,
  });
  const taxConflict = useConflictCheck(
    form.taxId.trim().length >= 5 ? form.taxId : "",
    {
      enabled: open,
      excludeClientId: client?.id,
    },
  );
  const mergedConflicts = [
    ...nameConflict.conflicts,
    ...taxConflict.conflicts.filter(
      (c) => !nameConflict.conflicts.some((n) => n.type === c.type && n.id === c.id),
    ),
  ];

  useEffect(() => {
    if (open) {
      setForm(toFormValues(client));
      setFieldErrors({});
      setTouched({});
      setServerError(null);
    }
    return () => {
      for (const id of Object.values(timersRef.current)) {
        if (id) window.clearTimeout(id);
      }
      timersRef.current = {};
    };
  }, [open, client]);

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

  function runFieldValidation(field: ValidatedClientField, value: string) {
    const err = validateClientField(field, value);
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

  function handleFieldChange(field: ValidatedClientField, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setServerError(null);

    const existingTimer = timersRef.current[field];
    if (existingTimer) window.clearTimeout(existingTimer);

    // Valida automáticamente al dejar de escribir (400 ms)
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

  function handleFieldBlur(field: ValidatedClientField) {
    const existingTimer = timersRef.current[field];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      delete timersRef.current[field];
    }

    const value = form[field];
    // Para campos opcionales vacíos, no marcamos error
    if (field !== "fullName" && value.trim().length === 0) {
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

  function isFieldValid(field: ValidatedClientField): boolean {
    return Boolean(touched[field]) && !fieldErrors[field] && form[field].trim().length > 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    // Validar todos los campos antes de enviar
    const nextErrors: FieldErrors = {};
    const nextTouched: TouchedFields = {};
    for (const field of VALIDATED_FIELDS) {
      const err = validateClientField(field, form[field]);
      nextTouched[field] = true;
      if (err) {
        nextErrors[field] = err;
      }
    }
    setTouched(nextTouched);
    setFieldErrors(nextErrors);

    const firstInvalid = VALIDATED_FIELDS.find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(`client-${firstInvalid}`)?.focus();
      return;
    }

    const parsed = clientInputSchema.safeParse(form);
    if (!parsed.success) {
      setServerError(parsed.error.issues[0]?.message ?? "Revisa los datos del formulario.");
      return;
    }

    setSaving(true);
    try {
      const data = isEditing && client
        ? await apiRequest<{ client: ClientRecord }>(`/api/clientes/${client.id}`, {
            method: "PATCH",
            body: JSON.stringify(form),
          })
        : await apiRequest<{ client: ClientRecord }>("/api/clientes", {
            method: "POST",
            body: JSON.stringify(form),
          });
      onSaved(data.client);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError("No se pudo guardar la ficha del cliente. Inténtalo de nuevo.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="client-modal-title" className="font-serif text-xl text-navy-950">
              {isEditing ? "Editar ficha de cliente" : "Nuevo cliente"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Los datos se validan automáticamente al dejar de escribir o cambiar de campo.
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
              <label htmlFor="client-fullName" className="block text-sm font-medium text-slate-700">
                Nombre completo o razón social <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="client-fullName"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => handleFieldChange("fullName", e.target.value)}
                  onBlur={() => handleFieldBlur("fullName")}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  placeholder="Ej. Laura Serrano Gómez o Carpintería del Sur S.L."
                  className={inputClasses(Boolean(fieldErrors.fullName), isFieldValid("fullName"))}
                />
                <FieldStateIcon error={fieldErrors.fullName} isValid={isFieldValid("fullName")} />
              </div>
              <FieldMessage error={fieldErrors.fullName} />
              <ConflictAlert
                conflicts={mergedConflicts}
                checking={nameConflict.checking || taxConflict.checking}
              />
            </div>

            <div>
              <label htmlFor="client-taxId" className="block text-sm font-medium text-slate-700">
                NIF / NIE / CIF
              </label>
              <div className="relative">
                <input
                  id="client-taxId"
                  type="text"
                  value={form.taxId}
                  onChange={(e) => handleFieldChange("taxId", e.target.value)}
                  onBlur={() => handleFieldBlur("taxId")}
                  aria-invalid={Boolean(fieldErrors.taxId)}
                  placeholder="Ej. 12345678Z o B85376648"
                  className={`${inputClasses(Boolean(fieldErrors.taxId), isFieldValid("taxId"))} uppercase`}
                />
                <FieldStateIcon error={fieldErrors.taxId} isValid={isFieldValid("taxId")} />
              </div>
              <FieldMessage error={fieldErrors.taxId} />
            </div>

            <div>
              <label htmlFor="client-status" className="block text-sm font-medium text-slate-700">
                Estado
              </label>
              <select
                id="client-status"
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value as ClientStatus }))
                }
                className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              >
                {CLIENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {CLIENT_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="client-email" className="block text-sm font-medium text-slate-700">
                Correo electrónico
              </label>
              <div className="relative">
                <input
                  id="client-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => handleFieldChange("email", e.target.value)}
                  onBlur={() => handleFieldBlur("email")}
                  aria-invalid={Boolean(fieldErrors.email)}
                  placeholder="cliente@ejemplo.es"
                  className={inputClasses(Boolean(fieldErrors.email), isFieldValid("email"))}
                />
                <FieldStateIcon error={fieldErrors.email} isValid={isFieldValid("email")} />
              </div>
              <FieldMessage error={fieldErrors.email} />
            </div>

            <div>
              <label htmlFor="client-phone" className="block text-sm font-medium text-slate-700">
                Teléfono
              </label>
              <div className="relative">
                <input
                  id="client-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => handleFieldChange("phone", e.target.value)}
                  onBlur={() => handleFieldBlur("phone")}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  placeholder="Ej. 612 345 678"
                  className={inputClasses(Boolean(fieldErrors.phone), isFieldValid("phone"))}
                />
                <FieldStateIcon error={fieldErrors.phone} isValid={isFieldValid("phone")} />
              </div>
              <FieldMessage error={fieldErrors.phone} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="client-address" className="block text-sm font-medium text-slate-700">
                Dirección postal
              </label>
              <input
                id="client-address"
                type="text"
                value={form.address}
                onChange={(e) => handleFieldChange("address", e.target.value)}
                onBlur={() => handleFieldBlur("address")}
                aria-invalid={Boolean(fieldErrors.address)}
                placeholder="Calle, número, ciudad y código postal"
                className={inputClasses(Boolean(fieldErrors.address), false)}
              />
              <FieldMessage error={fieldErrors.address} />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="client-gdpr"
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-stone-200 bg-stone-50/70 p-3"
              >
                <input
                  id="client-gdpr"
                  type="checkbox"
                  checked={form.gdprConsent}
                  onChange={(e) => setForm((prev) => ({ ...prev, gdprConsent: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-stone-300 accent-navy-950"
                />
                <span className="text-sm text-slate-700">
                  <span className="font-medium text-navy-950">Consentimiento RGPD firmado</span>
                  <span className="block text-xs text-slate-500">
                    Marca esta casilla cuando el cliente haya autorizado el tratamiento de sus datos.
                  </span>
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="client-notes" className="block text-sm font-medium text-slate-700">
                Notas internas
              </label>
              <textarea
                id="client-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => handleFieldChange("notes", e.target.value)}
                onBlur={() => handleFieldBlur("notes")}
                aria-invalid={Boolean(fieldErrors.notes)}
                placeholder="Observaciones relevantes para el despacho..."
                className={inputClasses(Boolean(fieldErrors.notes), false)}
              />
              <FieldMessage error={fieldErrors.notes} />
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
              {saving ? "Guardando..." : isEditing ? "Guardar cambios" : "Crear cliente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
