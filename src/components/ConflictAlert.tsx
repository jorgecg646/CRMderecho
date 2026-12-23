import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api";

export interface ConflictMatch {
  type: "cliente" | "parte_contraria";
  id: string;
  title: string;
  subtitle: string | null;
  reason: string;
  href: string;
}

interface UseConflictCheckOptions {
  enabled: boolean;
  excludeClientId?: string;
  excludeCaseId?: string;
}

export function useConflictCheck(
  rawQuery: string,
  { enabled, excludeClientId, excludeCaseId }: UseConflictCheckOptions,
) {
  const [conflicts, setConflicts] = useState<ConflictMatch[]>([]);
  const [checking, setChecking] = useState(false);

  const normalized = rawQuery.trim();

  useEffect(() => {
    if (!enabled || normalized.length < 3) {
      setConflicts([]);
      setChecking(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setChecking(true);
      const params = new URLSearchParams({ q: normalized });
      if (excludeClientId) params.set("excludeClientId", excludeClientId);
      if (excludeCaseId) params.set("excludeCaseId", excludeCaseId);

      apiRequest<{ conflicts: ConflictMatch[] }>(`/api/clientes/conflictos?${params.toString()}`)
        .then((data) => {
          if (!cancelled) {
            setConflicts(data.conflicts);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setConflicts([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setChecking(false);
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, normalized, excludeClientId, excludeCaseId]);

  return { conflicts, checking };
}

interface ConflictAlertProps {
  conflicts: ConflictMatch[];
  checking: boolean;
  heading?: string;
}

export function ConflictAlert({
  conflicts,
  checking,
  heading = "Posible conflicto de intereses detectado",
}: ConflictAlertProps) {
  if (checking && conflicts.length === 0) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-600" />
        Comprobando posibles conflictos de intereses...
      </p>
    );
  }

  if (conflicts.length === 0) return null;

  return (
    <div
      role="status"
      className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-amber-900">{heading}</p>
          <p className="mt-0.5 text-amber-800">
            Aviso no bloqueante: revisa estas coincidencias antes de continuar.
          </p>
          <ul className="mt-2 space-y-1.5">
            {conflicts.map((match) => (
              <li
                key={`${match.type}-${match.id}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-amber-200/80 bg-white/80 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-navy-950">{match.title}</p>
                  <p className="text-[11px] text-amber-800">{match.reason}</p>
                  {match.subtitle && (
                    <p className="truncate text-[11px] text-slate-600">{match.subtitle}</p>
                  )}
                </div>
                <Link
                  to={match.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-navy-950 underline decoration-gold-500 underline-offset-2 hover:text-gold-700"
                >
                  Ver ficha
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
