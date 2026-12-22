import { Briefcase, FileText, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../lib/auth-context";

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            Resumen del despacho
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">
            Hoy en el despacho
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sesión iniciada como <span className="font-medium text-slate-700">{user?.name}</span>.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:self-auto">
          <ShieldCheck className="h-3.5 w-3.5" />
          Acceso autenticado activo
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Clientes", icon: Users, hint: "Disponible al completar el módulo de clientes" },
          { label: "Expedientes activos", icon: Briefcase, hint: "Disponible al completar expedientes" },
          { label: "Documentos", icon: FileText, hint: "Disponible al completar el gestor documental" },
        ].map(({ label, icon: Icon, hint }) => (
          <div
            key={label}
            className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-100 text-gold-600">
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 font-serif text-3xl text-navy-950">—</p>
            <p className="mt-1 text-xs text-slate-400">{hint}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
        <h2 className="font-serif text-lg text-navy-950">Base del CRM lista</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          La conexión a Neon, el esquema de base de datos, el despliegue en Netlify y la
          autenticación con cookie segura ya están operativos. Los módulos de clientes, expedientes,
          plazos, documentos y funciones de IA se conectarán a este panel en las siguientes tareas.
        </p>
      </div>
    </div>
  );
}
