import {
  CASE_JURISDICTION_LABELS,
  CASE_PHASE_LABELS,
  type CaseJurisdiction,
  type CasePhase,
} from "../lib/validation/cases";

const PHASE_STYLES: Record<CasePhase, string> = {
  estudio: "bg-slate-100 text-slate-700 ring-slate-600/15",
  tramite: "bg-sky-50 text-sky-700 ring-sky-600/20",
  vista: "bg-amber-50 text-amber-800 ring-amber-600/25",
  sentencia: "bg-purple-50 text-purple-700 ring-purple-600/20",
  cerrado: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
};

const JURISDICTION_STYLES: Record<CaseJurisdiction, string> = {
  civil: "bg-stone-100 text-stone-700 ring-stone-500/15",
  penal: "bg-red-50 text-red-700 ring-red-600/15",
  laboral: "bg-indigo-50 text-indigo-700 ring-indigo-600/15",
  mercantil: "bg-gold-50 text-gold-700 ring-gold-500/25",
  familia: "bg-teal-50 text-teal-700 ring-teal-600/15",
};

export function CasePhaseBadge({ phase }: { phase: CasePhase }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${PHASE_STYLES[phase] ?? PHASE_STYLES.estudio}`}
    >
      {CASE_PHASE_LABELS[phase] ?? phase}
    </span>
  );
}

export function CaseJurisdictionBadge({ jurisdiction }: { jurisdiction: CaseJurisdiction }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${JURISDICTION_STYLES[jurisdiction] ?? JURISDICTION_STYLES.civil}`}
    >
      {CASE_JURISDICTION_LABELS[jurisdiction] ?? jurisdiction}
    </span>
  );
}
