import { Eye, EyeOff, Loader2, Lock, Mail, Scale, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { loginSchema } from "../lib/validation/auth";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa tus credenciales.");
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo conectar con el servidor. Inténtalo de nuevo.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Editorial brand column */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-950 p-12 text-slate-100 lg:flex">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-500/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-gold-500/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/20 text-gold-400 ring-1 ring-gold-500/40">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <p className="font-serif text-xl font-semibold tracking-tight text-white">
              LexDespacho
            </p>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold-400">
              Gestión jurídica inteligente
            </p>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1 className="font-serif text-4xl leading-tight font-normal text-white">
            Todo el despacho en un solo lugar, sin perder un plazo ni un documento.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Centraliza fichas de clientes, expedientes vinculados, vencimientos y documentación
            protegida con apoyo de inteligencia artificial pensada para abogados.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-slate-200">
            <li className="flex items-start gap-3">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
              <span>Clientes, expedientes y detector automático de conflicto de intereses.</span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
              <span>Archivos privados con acceso autenticado y control de sesión seguro.</span>
            </li>
            <li className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
              <span>Análisis estructurado de PDFs y consulta rápida sobre datos reales.</span>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">
          Entorno de demostración · Exclusivo con datos ficticios
        </p>
      </div>

      {/* Form column */}
      <div className="flex flex-col items-center justify-center bg-[#f8f7f4] px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-lg font-semibold text-navy-950">LexDespacho</p>
              <p className="text-[11px] uppercase tracking-[0.16em] text-gold-600">CRM Jurídico</p>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
            <h2 className="font-serif text-2xl font-normal text-navy-950">Iniciar sesión</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Accede al panel del despacho con tu usuario y contraseña.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Correo electrónico
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="demo@despachodemo.es"
                    className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                  Contraseña
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-800 focus:ring-2 focus:ring-gold-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Accediendo..." : "Entrar al despacho"}
              </button>
            </form>

            <p className="mt-6 border-t border-stone-100 pt-4 text-center text-xs text-slate-400">
              Sesión protegida mediante cookie segura <span className="font-medium">HttpOnly</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
