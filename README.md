# LexDespacho · CRM Jurídico con IA

Aplicación web completa de gestión para un despacho de abogados español, diseñada para probar flujos reales de **CRM jurídico**, **almacenamiento documental privado** e **IA aplicada con criterios de privacidad (RGPD)** en un despliegue en producción.

- **Demo en producción:** https://crmderecho.netlify.app/
- **Usuario demo:** `demo@despachodemo.es` *(la contraseña se facilita en el correo de entrega; no se almacena en el repositorio)*
- **Datos:** 100 % ficticios y realistas (clientes, expedientes, plazos, actuaciones y PDFs jurídicos de ejemplo)

> La aplicación está preparada como entorno monodespacho con sesión protegida. No dispone de registro público abierto.

---

## Recorrido rápido (2 minutos)

1. **Acceso y Dashboard (`/`):** inicia sesión con la cuenta demo. En **Hoy en el despacho** verás KPIs reales desde PostgreSQL, el **badge rojo de plazos críticos** (vencidos o ≤ 3 días) en el menú lateral, los próximos vencimientos con colores de urgencia y exportación **`.ics`** para Google Calendar / Outlook.
2. **Clientes y conflicto de intereses (`/clientes`):** prueba el filtro y la búsqueda. Pulsa **Nuevo cliente** y escribe `Inmobiliaria Guadalquivir` o un NIF/email inválido para comprobar la **validación española en tiempo real** (NIF/NIE/CIF, correo, teléfono) y la **alerta no bloqueante de conflicto de intereses** (cliente ↔ parte contraria).
3. **Expedientes: Lista y Kanban (`/expedientes`):** alterna entre **Lista** y **Kanban** (`Estudio → Trámite → Vista → Sentencia → Cerrado`). Mueve cualquier asunto de columna (arrastrando o desde su selector rápido) y recarga: el cambio persiste en Neon. También puedes seleccionar varios registros en Clientes, Expedientes o Archivos para **eliminarlos en lote**.
4. **Ficha de expediente (`EXP-2026-101`):** revisa los datos procesales, la **Memoria IA del asunto** (escribe una instrucción como *«trato de usted»* y pulsa **Redactar actualización**), la **Bitácora de actuaciones**, los **Plazos** (con **Calculadora de días hábiles LEC** — salta fines de semana, agosto y Navidad, y avisa del día de gracia art. 135.5 — más descarga `.ics`) y **Imprimir / Guardar PDF** (vista A4 limpia).
5. **Archivos privados e IA documental (`/archivos`):** previsualiza `demanda_impago_rentas_EXP-2026-101.pdf` desde **Netlify Blobs** privado. Pulsa **Ver IA** (o **Analizar IA**) para ver el resumen estructurado generado por **Gemini (`gemini-3.5-flash-lite`)**, el semáforo **RGPD**, las **citas literales `«...»`** en cada fecha detectada y el botón **+ Añadir plazo** en 1 clic. Tras recargar, el resultado se sirve desde caché JSONB.
6. **Buscador global (`Ctrl + K`) y Asistente IA (`/asistente`):** pulsa `Ctrl + K` desde cualquier pantalla para saltar a clientes, expedientes o archivos. En `/asistente`, pregunta *«¿Qué plazos vencen próximamente y qué expedientes están más urgentes?»*: responderá solo con datos reales de Neon e incluirá chips clicables hacia cada ficha.

---

## Capturas

### Hoy en el despacho (Dashboard)
![Dashboard de LexDespacho](docs/screenshots/dashboard.png)

### Tablero Kanban de expedientes por fase
![Tablero Kanban de expedientes](docs/screenshots/kanban.png)

### Ficha de expediente con Memoria IA, Plazos LEC y Documentación
![Ficha del expediente EXP-2026-101](docs/screenshots/expediente.png)

### Análisis documental con IA y caché JSONB
![Modal de análisis documental con IA](docs/screenshots/analisis-ia.png)

### Asistente interno de solo lectura conectado a Neon
![Asistente IA del despacho](docs/screenshots/asistente.png)

---

## Funcionalidades principales

- **Autenticación y seguridad:** contraseñas con `bcryptjs` (coste `12`), sesión en cookie `HttpOnly; SameSite=Lax; Secure` con JWT `HS256` (`jose`), y verificación `requireSession` en todas las Netlify Functions privadas (`401` sin sesión).
- **Clientes (`/clientes`):** CRUD completo, validación en vivo de NIF/NIE/CIF, correo y teléfono español, consentimiento RGPD, **borrado en lote** y detector automático de **conflictos de intereses** al alta y edición.
- **Expedientes (`/expedientes`):** CRUD con códigos `EXP-YYYY-XXX`, filtros, vista **Lista / Kanban** con drag-and-drop y selector rápido, **Memoria IA por expediente**, **bitácora de actuaciones**, **resumen imprimible A4 (`@media print`)** y **borrado en lote**.
- **Plazos procesales y calendario:** seguimiento con prioridades, contador rojo reactivo en el menú lateral, **calculadora de días hábiles judiciales (LEC)** (fines de semana, agosto, periodo inhábil navideño y festivos nacionales fijos + día de gracia art. 135.5) y exportación **`.ics` (RFC 5545)** individual y por lote.
- **Gestor documental privado (`/archivos`):** subida validada (≤ 4 MB, `.pdf`, `.doc`, `.docx`, `.png`, `.jpg`, `.jpeg`, `.eml`) a **Netlify Blobs** privado (`consistency: "strong"`), streaming autenticado (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`), visor modal PDF/imagen y **borrado en lote**.
- **IA jurídica integrada (Gemini):**
  - **Análisis estructurado de PDFs:** esquema validado con Zod, caché en columna `jsonb`, **cita literal** por fecha extraída, creación de plazo en 1 clic con detección de duplicados, reintento automático ante `503` y timeout de `25 s`.
  - **Privacidad RGPD:** semáforo de consentimiento previo y opción de **enmascarar datos personales** (NIF/NIE/CIF, correos, teléfonos) antes de enviar el documento al modelo.
  - **Asistente del despacho (solo lectura):** fundamentado en snapshot de Neon, responde estrictamente con los datos existentes y genera referencias navegables.
  - **Borrador de correo al cliente:** respeta la memoria IA del asunto, editable antes de copiar o abrir con `mailto:`.
- **Productividad y rendimiento:** buscador global **`Ctrl + K`** (`/api/buscar`), carga diferida por ruta (`React.lazy` + `Suspense`), formateadores `Intl` cacheados y modales reutilizables.

---

## Stack y arquitectura

- **Frontend:** React 19, TypeScript, Vite 8, React Router 7, Tailwind CSS v4, Lucide Icons
- **Backend serverless:** Netlify Functions (`@netlify/functions` v7)
- **Base de datos:** Neon PostgreSQL serverless (`-pooler`) + Drizzle ORM
- **Almacenamiento binario:** Netlify Blobs (store privado `crm-documentos`)
- **IA:** Google Gemini vía `@google/genai` (modelo por defecto `gemini-3.5-flash-lite`, sobrescribible con `GEMINI_MODEL`)
- **Validación y auth:** Zod v4, `bcryptjs`, `jose`

```text
├── docs/screenshots/          # Capturas limpias usadas en este README
├── drizzle/                   # Migraciones SQL generadas por Drizzle Kit
├── netlify/functions/         # API serverless protegida (/api/*)
│   ├── ai-analyze.ts          # Análisis PDF con caché JSONB y enmascarado RGPD
│   ├── ai-chat.ts             # Asistente de solo lectura con contexto real
│   ├── ai-email-draft.ts      # Redacción de correos con memoria IA del asunto
│   ├── archivos.ts            # CRUD + streaming seguro desde Netlify Blobs
│   ├── auth-*.ts              # login, logout y me (cookie HttpOnly JWT)
│   ├── buscar.ts              # Búsqueda global para Ctrl + K
│   ├── clientes.ts            # CRUD de clientes + detector de conflictos
│   ├── dashboard.ts           # KPIs y próximos vencimientos
│   ├── expedientes.ts         # CRUD de expedientes + bitácora de actuaciones
│   └── plazos.ts              # CRUD de plazos + resumen crítico para badge
├── src/
│   ├── components/            # Modales, paneles, Kanban, buscador y layout
│   ├── db/                    # Esquema Drizzle, conexión Neon, seed y builder PDF
│   ├── lib/                   # Cliente IA, auth, formato, calendario LEC, hooks
│   └── pages/                 # Vistas cargadas con React.lazy por ruta
├── .env.example               # Plantilla de variables (sin secretos)
└── netlify.toml               # Configuración de build y redirecciones SPA/API
```

### Seguridad aplicada
- Ninguna clave (`DATABASE_URL`, `AUTH_SECRET`, `GEMINI_API_KEY`) se expone al cliente ni usa prefijo `VITE_`.
- Todas las consultas SQL pasan por **Drizzle parametrizado** (`0` `sql.raw`); renderizado React seguro (`0` `dangerouslySetInnerHTML`/`eval`).
- Errores de servidor saneados en español antes de responder al cliente.
- Rate limit básico en memoria por usuario para endpoints de IA (`15 req/min`).

---

## Puesta en marcha en local

```bash
npm install
cp .env.example .env   # Rellena DATABASE_URL, AUTH_SECRET y GEMINI_API_KEY
npm run db:push        # Sincroniza el esquema en Neon
npm run db:seed        # Carga clientes, expedientes, plazos y actuaciones ficticias
npx netlify-cli dev    # Levanta frontend (5173) y Functions (8888)
```

Scripts principales:

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor Vite (solo frontend) |
| `npx netlify-cli dev` | Entorno completo local con Functions y proxy en `http://localhost:5173` |
| `npm run typecheck` | Verificación de tipos TypeScript (`tsc --noEmit`) |
| `npm run build` | Build de producción en `dist/` |
| `npm run db:push` | Aplica el esquema Drizzle en Neon |
| `npm run db:seed` | Seed idempotente de datos ficticios (sube PDFs a Blobs si hay token Netlify) |
| `npm run db:seed:demo` | Crea/actualiza el usuario demo usando `DEMO_USER_PASSWORD` |

---

## IA utilizada durante el desarrollo

El proyecto se desarrolló con apoyo de **asistentes de IA (Gemini / Antigravity)** siguiendo un tablero **Kanvas** con revisión humana por hitos, ramas por funcionalidad y merges `--no-ff`:

- **Arquitectura y scaffolding:** diseño inicial del esquema Drizzle, configuración de Netlify Functions, validación Zod v4 y guía de diseño visual.
- **Implementación iterativa:** generación de componentes React, utilidades puras (validador NIF/NIE/CIF, calendario procesal LEC, generador `.ics` y PDF minimalista), refactorización para reutilizar módulos y *code-splitting* con `React.lazy`.
- **QA y seguridad:** auditorías de fugas en bundle/Git, pruebas automatizadas de extremo a extremo en navegador real (escritorio y móvil) y corrección de incidencias detectadas (p. ej. solapamiento de rutas en `netlify dev`, saltos de línea en PDFs del seed, etiquetas `.sr-only` en Kanban móvil).

Todas las decisiones de alcance, revisión de ramas, secretos y validación final en producción fueron supervisadas manualmente.

---

## Hoja de ruta (próximos pasos)

- **Observabilidad y auditoría IA (`EXT-08`):** tabla persistente `ai_audit_logs` (modelo, origen caché/en vivo, latencia, datos anonimizados) y vista previa visual antes/después de la anonimización.
- **Conector MCP de solo lectura (`EXT-11`):** servidor MCP autenticado para consultar expedientes, plazos y clientes desde Claude o Cursor.
- **Calendario judicial completo:** festivos autonómicos/locales, Semana Santa y vista de agenda mensual/semanal.
- **Integraciones jurídicas y negocio:** importación de notificaciones LexNET / portales autonómicos, facturación con IVA/IRPF/suplidos, portal del cliente y firma electrónica.
- **Endurecimiento para escala SaaS:** aislamiento multidespacho (`tenant_id`), autenticación en dos pasos (2FA), bloqueo por fuerza bruta en login, rate limit distribuido (Redis/Upstash) y cadena de *fallback* de modelos IA.
