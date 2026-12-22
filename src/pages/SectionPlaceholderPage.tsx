interface SectionPlaceholderPageProps {
  title: string;
  description: string;
}

export function SectionPlaceholderPage({ title, description }: SectionPlaceholderPageProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-8 shadow-xs">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
        Próximo módulo
      </p>
      <h1 className="mt-1 font-serif text-2xl font-normal text-navy-950">{title}</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}
