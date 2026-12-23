import { CalendarClock, FileText, Loader2, Pencil, User } from "lucide-react";
import { useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { CaseJurisdictionBadge } from "./CaseBadges";
import {
  CASE_PHASES,
  CASE_PHASE_LABELS,
  type CasePhase,
  type CaseRecord,
} from "../lib/validation/cases";

interface CasesKanbanBoardProps {
  cases: CaseRecord[];
  movingCaseId: string | null;
  onMovePhase: (caseItem: CaseRecord, nextPhase: CasePhase) => Promise<void>;
  onEdit: (caseItem: CaseRecord) => void;
}

const COLUMN_STYLES: Record<CasePhase, { accent: string; count: string; dropRing: string }> = {
  estudio: {
    accent: "border-t-slate-400",
    count: "bg-slate-200/80 text-slate-700",
    dropRing: "ring-2 ring-slate-400 bg-slate-100/70",
  },
  tramite: {
    accent: "border-t-sky-500",
    count: "bg-sky-100 text-sky-800",
    dropRing: "ring-2 ring-sky-400 bg-sky-50/70",
  },
  vista: {
    accent: "border-t-amber-500",
    count: "bg-amber-100 text-amber-800",
    dropRing: "ring-2 ring-amber-400 bg-amber-50/70",
  },
  sentencia: {
    accent: "border-t-gold-500",
    count: "bg-gold-100 text-gold-600",
    dropRing: "ring-2 ring-gold-500 bg-gold-100/40",
  },
  cerrado: {
    accent: "border-t-emerald-500",
    count: "bg-emerald-100 text-emerald-800",
    dropRing: "ring-2 ring-emerald-400 bg-emerald-50/60",
  },
};

export function CasesKanbanBoard({
  cases,
  movingCaseId,
  onMovePhase,
  onEdit,
}: CasesKanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverPhase, setDragOverPhase] = useState<CasePhase | null>(null);

  function handleDragStart(e: DragEvent<HTMLElement>, item: CaseRecord) {
    setDraggingId(item.id);
    e.dataTransfer.setData("text/plain", item.id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverPhase(null);
  }

  function handleDragOver(e: DragEvent<HTMLElement>, phase: CasePhase) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverPhase !== phase) {
      setDragOverPhase(phase);
    }
  }

  function handleDrop(e: DragEvent<HTMLElement>, targetPhase: CasePhase) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    setDragOverPhase(null);
    if (!id) return;
    const item = cases.find((c) => c.id === id);
    if (!item || item.phase === targetPhase) return;
    void onMovePhase(item, targetPhase);
  }

  return (
    <div
      className="relative flex gap-4 overflow-x-auto pb-3"
      aria-label="Tablero Kanban de expedientes por fase"
      data-testid="cases-kanban-board"
    >
      {CASE_PHASES.map((phase) => {
        const columnCases = cases.filter((c) => c.phase === phase);
        const styles = COLUMN_STYLES[phase];
        const isDropTarget = dragOverPhase === phase && draggingId !== null;

        return (
          <section
            key={phase}
            data-kanban-column={phase}
            onDragOver={(e) => handleDragOver(e, phase)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragOverPhase(null);
              }
            }}
            onDrop={(e) => handleDrop(e, phase)}
            className={`flex min-h-[260px] w-[272px] shrink-0 flex-col rounded-xl border border-t-4 border-stone-200 bg-stone-100/70 p-3 transition-all ${styles.accent} ${
              isDropTarget ? styles.dropRing : ""
            }`}
          >
            <header className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy-950">
                {CASE_PHASE_LABELS[phase]}
              </h2>
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${styles.count}`}
              >
                {columnCases.length}
              </span>
            </header>

            <div className="flex flex-1 flex-col gap-2.5">
              {columnCases.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-stone-300/80 px-3 py-6 text-center text-xs text-slate-400">
                  Sin asuntos en {CASE_PHASE_LABELS[phase].toLowerCase()}
                </div>
              ) : (
                columnCases.map((item) => {
                  const isMoving = movingCaseId === item.id;
                  const isDragging = draggingId === item.id;

                  return (
                    <article
                      key={item.id}
                      data-kanban-card={item.referenceCode}
                      draggable={!isMoving}
                      onDragStart={(e) => handleDragStart(e, item)}
                      onDragEnd={handleDragEnd}
                      className={`relative rounded-lg border border-stone-200 bg-white p-3 shadow-xs transition-all ${
                        isDragging
                          ? "scale-[0.98] opacity-50 ring-2 ring-gold-400"
                          : "cursor-grab hover:border-gold-400/70 active:cursor-grabbing"
                      } ${isMoving ? "opacity-70" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                          {item.referenceCode}
                        </span>
                        <div className="flex items-center gap-1">
                          {isMoving && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-600" />
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            aria-label={`Editar ${item.referenceCode}`}
                            className="rounded p-1 text-slate-400 hover:bg-stone-100 hover:text-navy-950"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <Link
                        to={`/expedientes/${item.id}`}
                        className="mt-2 block text-sm font-medium leading-snug text-navy-950 hover:text-gold-600"
                      >
                        {item.title}
                      </Link>

                      <Link
                        to={`/clientes/${item.clientId}`}
                        className="mt-1.5 flex items-center gap-1 text-xs text-slate-500 hover:text-gold-600"
                      >
                        <User className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.clientName ?? "Cliente"}</span>
                      </Link>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                        <CaseJurisdictionBadge jurisdiction={item.jurisdiction} />
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-0.5" title="Plazos pendientes">
                            <CalendarClock className="h-3 w-3 text-slate-400" />
                            {item.pendingDeadlinesCount ?? 0}
                          </span>
                          <span className="inline-flex items-center gap-0.5" title="Documentos">
                            <FileText className="h-3 w-3 text-slate-400" />
                            {item.documentsCount ?? 0}
                          </span>
                        </div>
                      </div>

                      <div className="relative mt-2.5 border-t border-stone-100 pt-2">
                        <label htmlFor={`kanban-phase-${item.id}`} className="sr-only">
                          Cambiar fase de {item.referenceCode}
                        </label>
                        <select
                          id={`kanban-phase-${item.id}`}
                          name={`phase-${item.referenceCode}`}
                          value={item.phase}
                          disabled={isMoving}
                          onChange={(e) => {
                            const nextPhase = e.target.value as CasePhase;
                            if (nextPhase !== item.phase) {
                              void onMovePhase(item, nextPhase);
                            }
                          }}
                          className="w-full rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-gold-500 focus:bg-white focus:ring-2 focus:ring-gold-500/20 focus:outline-none disabled:opacity-60"
                        >
                          {CASE_PHASES.map((p) => (
                            <option key={p} value={p}>
                              Mover a: {CASE_PHASE_LABELS[p]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
