import { Loader2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUSES,
  clientInputSchema,
  type ClientFormValues,
  type ClientRecord,
  type ClientStatus,
} from "../lib/validation/clients";

interface ClientFormModalProps {
  open: boolean;
  client?: ClientRecord | null;
  onClose: () => void;
  onSaved: (client: ClientRecord) => void;
}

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

export function ClientFormModal({ open, client, onClose, onSaved }: ClientFormModalProps) {
  const [form, setForm] = useState<ClientFormValues>(() => toFormValues(client));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(client);

  useEffect(() => {
    if (open) {
      setForm(toFormValues(client));
      setError(null);
    }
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = clientInputSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa los datos del formulario.");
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
        setError(err.message);
      } else {
        setError("No se pudo guardar la ficha del cliente. Inténtalo de nuevo.");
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
              Introduce los datos fiscales, de contacto y el consentimiento RGPD.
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
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="client-fullName" className="block text-sm font-medium text-slate-700">
                Nombre completo o razón social <span className="text-red-600">*</span>
              </label>
              <input
                id="client-fullName"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Ej. Laura Serrano Gómez o Carpintería del Sur S.L."
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="client-taxId" className="block text-sm font-medium text-slate-700">
                NIF / CIF
              </label>
              <input
                id="client-taxId"
                type="text"
                value={form.taxId}
                onChange={(e) => setForm((prev) => ({ ...prev, taxId: e.target.value }))}
                placeholder="Ej. 28741235K"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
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
              <input
                id="client-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="cliente@ejemplo.es"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="client-phone" className="block text-sm font-medium text-slate-700">
                Teléfono
              </label>
              <input
                id="client-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="Ej. 612 345 678"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="client-address" className="block text-sm font-medium text-slate-700">
                Dirección postal
              </label>
              <input
                id="client-address"
                type="text"
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Calle, número, ciudad y código postal"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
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
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Observaciones relevantes para el despacho..."
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
              />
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
