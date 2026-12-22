import { ShieldAlert, ShieldCheck } from "lucide-react";
import { CLIENT_STATUS_LABELS, type ClientStatus } from "../lib/validation/clients";

const STATUS_STYLES: Record<ClientStatus, string> = {
  activo: "border-emerald-200 bg-emerald-50 text-emerald-700",
  potencial: "border-amber-200 bg-amber-50 text-amber-800",
  archivado: "border-stone-200 bg-stone-100 text-slate-600",
};

export function ClientStatusBadge({ status }: { status: ClientStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status] ?? STATUS_STYLES.activo}`}
    >
      {CLIENT_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function GdprBadge({ consent }: { consent: boolean }) {
  if (consent) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        <ShieldCheck className="h-3 w-3" />
        RGPD firmado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-slate-500">
      <ShieldAlert className="h-3 w-3" />
      RGPD pendiente
    </span>
  );
}
