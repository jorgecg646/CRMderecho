import {
  Briefcase,
  CornerDownLeft,
  FileText,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, apiRequest } from "../lib/api";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "../lib/validation/documents";
import { CASE_PHASE_LABELS, type CasePhase } from "../lib/validation/cases";

interface SearchClient {
  id: string;
  fullName: string;
  taxId: string | null;
  email: string | null;
  status: string;
}

interface SearchCase {
  id: string;
  title: string;
  referenceCode: string;
  courtNumber: string | null;
  oppositeParty: string | null;
  phase: CasePhase;
  jurisdiction: string;
  clientName: string;
}

interface SearchDocument {
  id: string;
  filename: string;
  docType: DocumentType;
  clientName: string;
  caseId: string | null;
  caseReferenceCode: string | null;
}

interface SearchResponse {
  query: string;
  clients: SearchClient[];
  cases: SearchCase[];
  documents: SearchDocument[];
}

interface FlatItem {
  key: string;
  kind: "cliente" | "expediente" | "archivo";
  title: string;
  subtitle: string;
  badge?: string;
  to: string;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse>({
    query: "",
    clients: [],
    cases: [],
    documents: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setError(null);
    setActiveIndex(0);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const seq = ++requestSeqRef.current;
    const trimmed = query.trim();

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const qs = trimmed ? `?q=${encodeURIComponent(trimmed)}` : "";
        const data = await apiRequest<SearchResponse>(`/api/buscar${qs}`);
        if (requestSeqRef.current !== seq) return;
        setResults(data);
        setActiveIndex(0);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        setError(err instanceof ApiError ? err.message : "No se pudo realizar la búsqueda.");
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false);
        }
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  const flatItems = useMemo<FlatItem[]>(() => {
    const items: FlatItem[] = [];

    for (const c of results.clients) {
      const parts = [c.taxId, c.email].filter(Boolean);
      items.push({
        key: `cliente-${c.id}`,
        kind: "cliente",
        title: c.fullName,
        subtitle: parts.length > 0 ? parts.join(" · ") : "Ficha de cliente",
        badge: c.status,
        to: `/clientes/${c.id}`,
      });
    }

    for (const cs of results.cases) {
      const parts = [cs.referenceCode, cs.clientName];
      if (cs.courtNumber) parts.push(`Autos ${cs.courtNumber}`);
      if (cs.oppositeParty) parts.push(`vs. ${cs.oppositeParty}`);
      items.push({
        key: `expediente-${cs.id}`,
        kind: "expediente",
        title: cs.title,
        subtitle: parts.join(" · "),
        badge: CASE_PHASE_LABELS[cs.phase] ?? cs.phase,
        to: `/expedientes/${cs.id}`,
      });
    }

    for (const d of results.documents) {
      const parts = [DOCUMENT_TYPE_LABELS[d.docType] ?? d.docType, d.clientName];
      if (d.caseReferenceCode) parts.push(d.caseReferenceCode);
      items.push({
        key: `archivo-${d.id}`,
        kind: "archivo",
        title: d.filename,
        subtitle: parts.join(" · "),
        to: `/archivos?q=${encodeURIComponent(d.filename)}`,
      });
    }

    return items;
  }, [results]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLButtonElement>(
      `[data-search-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function selectItem(item: FlatItem) {
    onClose();
    navigate(item.to);
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = flatItems[activeIndex];
      if (chosen) selectItem(chosen);
    }
  }

  if (!open) return null;

  const trimmed = query.trim();
  const sections: Array<{
    kind: FlatItem["kind"];
    label: string;
    icon: typeof Users;
    items: Array<{ item: FlatItem; index: number }>;
  }> = [
    { kind: "cliente", label: "Clientes", icon: Users, items: [] },
    { kind: "expediente", label: "Expedientes", icon: Briefcase, items: [] },
    { kind: "archivo", label: "Archivos", icon: FileText, items: [] },
  ];

  flatItems.forEach((item, index) => {
    const target = sections.find((s) => s.kind === item.kind);
    if (target) target.items.push({ item, index });
  });

  const nonEmptySections = sections.filter((s) => s.items.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-[12vh] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Búsqueda global del despacho"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="flex max-h-[72vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-stone-200 px-4 py-3.5">
          {loading ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-gold-600" />
          ) : (
            <Search className="h-5 w-5 shrink-0 text-slate-400" />
          )}
          <input
            ref={inputRef}
            id="global-search-input"
            name="globalSearch"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar clientes, expedientes o archivos..."
            aria-label="Buscar en todo el despacho"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm text-navy-950 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
              className="rounded-md p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 hover:bg-stone-100"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="flex-1 overflow-y-auto px-2 py-2">
          {error ? (
            <p role="alert" className="px-4 py-8 text-center text-sm text-red-600">
              {error}
            </p>
          ) : nonEmptySections.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                {loading
                  ? "Buscando en el despacho..."
                  : trimmed
                    ? `No se encontraron resultados para «${trimmed}».`
                    : "Todavía no hay clientes, expedientes ni documentos."}
              </p>
              {!loading && trimmed && (
                <p className="mt-1 text-xs text-slate-400">
                  Prueba con otro nombre, NIF, referencia (EXP-2026-...) o parte contraria.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3 py-1">
              {!trimmed && (
                <p className="px-3 text-[11px] font-medium text-slate-400">
                  Acceso rápido a registros recientes
                </p>
              )}
              {nonEmptySections.map((section) => {
                const SectionIcon = section.icon;
                return (
                  <div key={section.kind}>
                    <div className="flex items-center gap-1.5 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      <SectionIcon className="h-3.5 w-3.5" />
                      {section.label}
                    </div>
                    <ul className="space-y-0.5">
                      {section.items.map(({ item, index }) => {
                        const isActive = index === activeIndex;
                        return (
                          <li key={item.key}>
                            <button
                              type="button"
                              data-search-index={index}
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => selectItem(item)}
                              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                                isActive
                                  ? "bg-navy-950 text-white"
                                  : "text-slate-800 hover:bg-stone-100"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`truncate text-sm font-medium ${
                                    isActive ? "text-white" : "text-navy-950"
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <p
                                  className={`truncate text-xs ${
                                    isActive ? "text-slate-300" : "text-slate-500"
                                  }`}
                                >
                                  {item.subtitle}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {item.badge && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
                                      isActive
                                        ? "bg-white/15 text-gold-400"
                                        : "bg-stone-100 text-slate-600"
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                                {isActive && (
                                  <CornerDownLeft className="h-3.5 w-3.5 text-gold-400" />
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50/70 px-4 py-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-stone-300 bg-white px-1 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              navegar
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-stone-300 bg-white px-1 py-0.5 font-mono text-[10px]">
                ↵
              </kbd>
              abrir
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-stone-300 bg-white px-1 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>
              cerrar
            </span>
          </div>
          <span>
            {flatItems.length}{" "}
            {flatItems.length === 1 ? "resultado" : "resultados"}
          </span>
        </div>
      </div>
    </div>
  );
}
