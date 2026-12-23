import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Hook reutilizable para gestionar selección múltiple en listados.
 * Mantiene los IDs seleccionados en un Set y depura automáticamente los
 * elementos que dejan de estar visibles tras filtrar o recargar datos.
 */
export function useBulkSelection<T extends { id: string }>(items: T[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const itemIds = useMemo(() => new Set(items.map((item) => item.id)), [items]);

  // Evita arrastrar IDs ocultos o ya eliminados cuando cambia la lista visible.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set<string>();
      for (const id of prev) {
        if (itemIds.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [itemIds]);

  const toggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(items.map((item) => item.id)));
  }, [items]);

  const clear = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const allSelected = items.length > 0 && selectedIds.size === items.length;
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleAll = useCallback(() => {
    if (allSelected) {
      clear();
    } else {
      selectAll();
    }
  }, [allSelected, clear, selectAll]);

  const isSelected = useCallback((id: string) => selectedIds.has(id), [selectedIds]);

  return {
    selectedIds,
    selectedCount: selectedIds.size,
    allSelected,
    someSelected,
    isSelected,
    toggle,
    toggleAll,
    selectAll,
    clear,
  };
}
