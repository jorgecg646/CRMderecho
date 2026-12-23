import { Trash2, X } from "lucide-react";

interface BulkSelectionBarProps {
  selectedCount: number;
  totalCount: number;
  singularLabel: string;
  pluralLabel: string;
  busy?: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onDelete: () => void;
}

/**
 * Barra contextual compartida para acciones masivas sobre filas seleccionadas.
 * Solo se muestra cuando hay al menos un elemento marcado.
 */
export function BulkSelectionBar({
  selectedCount,
  totalCount,
  singularLabel,
  pluralLabel,
  busy = false,
  onSelectAll,
  onClear,
  onDelete,
}: BulkSelectionBarProps) {
  if (selectedCount === 0) return null;

  const label = selectedCount === 1 ? singularLabel : pluralLabel;
  const allSelected = selectedCount === totalCount;

  return (
    <div
      role="region"
      aria-label="Acciones sobre elementos seleccionados"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy-950/15 bg-navy-950 px-4 py-2.5 text-sm text-white shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium">
          {selectedCount} {label} {selectedCount === 1 ? "seleccionado" : "seleccionados"}
        </span>
        {!allSelected && totalCount > 1 && (
          <button
            type="button"
            onClick={onSelectAll}
            disabled={busy}
            className="text-xs font-medium text-gold-400 underline underline-offset-2 hover:text-white disabled:opacity-50"
          >
            Seleccionar todos ({totalCount})
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClear}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/20 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Cancelar
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Eliminar seleccionados
        </button>
      </div>
    </div>
  );
}
