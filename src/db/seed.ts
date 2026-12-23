import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./index";
import { buildBlobKey, putDocumentBlob } from "../lib/storage";
import { buildSimplePdf } from "./pdf-builder";

function addDays(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

const SEED_CLIENTS = [
  {
    fullName: "Laura Serrano Gómez",
    taxId: "12345678Z",
    email: "laura.serrano@ejemplo.es",
    phone: "612 345 678",
    address: "C/ Sierpes 42, 3ºB, 41004 Sevilla",
    status: "activo" as const,
    gdprConsent: true,
    notes: "Prefiere contacto por correo electrónico antes de las 14:00.",
  },
  {
    fullName: "Carpintería del Sur S.L.",
    taxId: "B85376648",
    email: "gerencia@carpinteriadelsur.es",
    phone: "954 112 233",
    address: "Pol. Ind. Calonge, Nave 14, 41007 Sevilla",
    status: "activo" as const,
    gdprConsent: true,
    notes: "PYME con iguala mercantil mensual y asuntos de impagos.",
  },
  {
    fullName: "Javier Navarro Ruiz",
    taxId: "00000001R",
    email: "javier.navarro@ejemplo.es",
    phone: "622 448 901",
    address: "Av. de la Constitución 18, 2ºA, 41001 Sevilla",
    status: "activo" as const,
    gdprConsent: true,
    notes: "Asunto laboral en curso por despido objetivo.",
  },
  {
    fullName: "Elena Vázquez Morales",
    taxId: "00000002W",
    email: "elena.vazquez@ejemplo.es",
    phone: "655 901 234",
    address: "C/ Asunción 29, 1ºD, 41011 Sevilla",
    status: "activo" as const,
    gdprConsent: true,
    notes: "Procedimiento de familia de mutuo acuerdo con custodia compartida.",
  },
  {
    fullName: "Inmobiliaria Guadalquivir S.A.",
    taxId: "A28015865",
    email: "legal@inmoguadalquivir.es",
    phone: "954 780 910",
    address: "Paseo de las Delicias 7, 41001 Sevilla",
    status: "activo" as const,
    gdprConsent: false,
    notes: "Pendiente de recabar firma actualizada del anexo RGPD.",
  },
  {
    fullName: "Martín Ortega Díaz",
    taxId: "X1234567L",
    email: "martin.ortega@ejemplo.es",
    phone: "644 331 219",
    address: "C/ Betis 55, 4º, 41010 Sevilla",
    status: "potencial" as const,
    gdprConsent: false,
    notes: "Primera consulta sobre reclamación de gastos hipotecarios.",
  },
  {
    fullName: "Clínica Dental Triana S.L.",
    taxId: "B41000001",
    email: "administracion@dental-triana.es",
    phone: "954 334 556",
    address: "C/ San Jacinto 81, 41010 Sevilla",
    status: "activo" as const,
    gdprConsent: true,
    notes: "Revisión de contrato de arrendamiento de local comercial.",
  },
  {
    fullName: "Antonio Pérez Molina",
    taxId: "00000003A",
    email: "antonio.perez@ejemplo.es",
    phone: "677 889 102",
    address: "C/ Feria 112, 41002 Sevilla",
    status: "archivado" as const,
    gdprConsent: true,
    notes: "Cliente antiguo; asunto resuelto con acuerdo extrajudicial.",
  },
];

async function main() {
  const db = getDb();
  const clientIdsByName = new Map<string, string>();

  console.log("1/4 Sembrando clientes ficticios...");
  for (const c of SEED_CLIENTS) {
    const [existing] = await db
      .select({ id: schema.clients.id })
      .from(schema.clients)
      .where(eq(schema.clients.fullName, c.fullName))
      .limit(1);

    if (existing) {
      clientIdsByName.set(c.fullName, existing.id);
    } else {
      const [inserted] = await db
        .insert(schema.clients)
        .values(c)
        .returning({ id: schema.clients.id });
      clientIdsByName.set(c.fullName, inserted.id);
    }
  }

  const getClientId = (name: string) => {
    const id = clientIdsByName.get(name);
    if (!id) throw new Error(`Cliente no encontrado en seed: ${name}`);
    return id;
  };

  console.log("2/4 Sembrando 12 expedientes ficticios (incluyendo coincidencias de conflicto)...");
  const seedCases = [
    {
      referenceCode: "EXP-2026-101",
      client: "Laura Serrano Gómez",
      title: "Reclamación de cantidad por impago de rentas",
      courtNumber: "PO 412/2026",
      courtName: "Juzgado de 1ª Instancia nº 4 de Sevilla",
      jurisdiction: "civil" as const,
      oppositeParty: "Inmobiliaria Guadalquivir S.A.", // Conflicto real con cliente existente!
      phase: "tramite" as const,
      description: "Reclamación de 9.600 EUR por rentas vencidas e indemnización contractual.",
    },
    {
      referenceCode: "EXP-2026-102",
      client: "Carpintería del Sur S.L.",
      title: "Monitorio por factura impagada de suministro",
      courtNumber: "MON 188/2026",
      courtName: "Juzgado de 1ª Instancia nº 11 de Sevilla",
      jurisdiction: "mercantil" as const,
      oppositeParty: "Reformas Bahía S.L.",
      phase: "estudio" as const,
      description: "Requerimiento previo por burofax enviado; pendiente de interponer monitorio.",
    },
    {
      referenceCode: "EXP-2026-103",
      client: "Javier Navarro Ruiz",
      title: "Impugnación de despido objetivo improcedente",
      courtNumber: "SO 509/2026",
      courtName: "Juzgado de lo Social nº 6 de Sevilla",
      jurisdiction: "laboral" as const,
      oppositeParty: "Logística Andaluza S.A.",
      phase: "vista" as const,
      description: "Papeleta celebrada sin avenencia en CMAC. Señalada vista de juicio.",
    },
    {
      referenceCode: "EXP-2026-104",
      client: "Clínica Dental Triana S.L.",
      title: "Renegociación de arrendamiento de local comercial",
      courtNumber: null,
      courtName: null,
      jurisdiction: "mercantil" as const,
      oppositeParty: "Patrimonio Alameda S.L.",
      phase: "tramite" as const,
      description: "Prórroga a 5 años con cláusula de revisión IPC y carencia por obras.",
    },
    {
      referenceCode: "EXP-2026-105",
      client: "Elena Vázquez Morales",
      title: "Divorcio de mutuo acuerdo y custodia compartida",
      courtNumber: "DIV 231/2026",
      courtName: "Juzgado de 1ª Instancia nº 17 (Familia) de Sevilla",
      jurisdiction: "familia" as const,
      oppositeParty: "Carlos Domínguez Herrera",
      phase: "sentencia" as const,
      description: "Convenio regulador ratificado; pendiente de notificación de sentencia firme.",
    },
    {
      referenceCode: "EXP-2026-106",
      client: "Inmobiliaria Guadalquivir S.A.",
      title: "Desahucio por expiración de término en Nerja",
      courtNumber: "JVD 74/2026",
      courtName: "Juzgado de 1ª Instancia nº 2 de Torrox",
      jurisdiction: "civil" as const,
      oppositeParty: "Laura Serrano Gómez", // Segundo conflicto cruzado para demostrar detector!
      phase: "tramite" as const,
      description: "Demanda admitida a trámite. Pendiente de traslado a la arrendataria.",
    },
    {
      referenceCode: "EXP-2026-107",
      client: "Carpintería del Sur S.L.",
      title: "Revisión de pacto de socios y ampliación de capital",
      courtNumber: null,
      courtName: null,
      jurisdiction: "mercantil" as const,
      oppositeParty: null,
      phase: "estudio" as const,
      description: "Redacción de borrador de acuerdo parasocial antes de junta extraordinaria.",
    },
    {
      referenceCode: "EXP-2026-108",
      client: "Martín Ortega Díaz",
      title: "Reclamación de gastos de constitución de hipoteca",
      courtNumber: null,
      courtName: null,
      jurisdiction: "civil" as const,
      oppositeParty: "Banco Atlántico S.A.",
      phase: "estudio" as const,
      description: "Recopilando escritura de préstamo y facturas de notaría/registro.",
    },
    {
      referenceCode: "EXP-2026-109",
      client: "Laura Serrano Gómez",
      title: "Reclamación de cantidad por vuelo cancelado",
      courtNumber: "JV 312/2025",
      courtName: "Juzgado de lo Mercantil nº 1 de Sevilla",
      jurisdiction: "mercantil" as const,
      oppositeParty: "Aerolíneas del Oeste S.A.",
      phase: "cerrado" as const,
      description: "Abonada compensación íntegra de 800 EUR más intereses.",
    },
    {
      referenceCode: "EXP-2026-110",
      client: "Javier Navarro Ruiz",
      title: "Reclamación de horas extraordinarias no abonadas",
      courtNumber: "SO 610/2026",
      courtName: "Juzgado de lo Social nº 3 de Sevilla",
      jurisdiction: "laboral" as const,
      oppositeParty: "Logística Andaluza S.A.",
      phase: "tramite" as const,
      description: "Adjuntados cuadrantes de fichajes 2025 y nóminas correspondientes.",
    },
    {
      referenceCode: "EXP-2026-111",
      client: "Clínica Dental Triana S.L.",
      title: "Reclamación administrativa por licencia de obras",
      courtNumber: "PA 98/2026",
      courtName: "Juzgado Contencioso-Admin. (en trámite previo)",
      jurisdiction: "civil" as const,
      oppositeParty: "Reformas Bahía S.L.",
      phase: "vista" as const,
      description: "Responsabilidad por retrasos en ejecución de obra interior de la clínica.",
    },
    {
      referenceCode: "EXP-2026-112",
      client: "Antonio Pérez Molina",
      title: "Acuerdo extrajudicial de partición hereditaria",
      courtNumber: null,
      courtName: null,
      jurisdiction: "familia" as const,
      oppositeParty: null,
      phase: "cerrado" as const,
      description: "Escritura de adjudicación firmada ante notario sin litigio.",
    },
  ];

  const caseIdsByRef = new Map<string, { id: string; clientId: string }>();
  for (const item of seedCases) {
    const clientId = getClientId(item.client);
    const [existing] = await db
      .select({ id: schema.cases.id, clientId: schema.cases.clientId })
      .from(schema.cases)
      .where(eq(schema.cases.referenceCode, item.referenceCode))
      .limit(1);

    if (existing) {
      caseIdsByRef.set(item.referenceCode, existing);
    } else {
      const [inserted] = await db
        .insert(schema.cases)
        .values({
          clientId,
          referenceCode: item.referenceCode,
          title: item.title,
          courtNumber: item.courtNumber,
          courtName: item.courtName,
          jurisdiction: item.jurisdiction,
          oppositeParty: item.oppositeParty,
          phase: item.phase,
          description: item.description,
        })
        .returning({ id: schema.cases.id, clientId: schema.cases.clientId });
      caseIdsByRef.set(item.referenceCode, inserted);
    }
  }

  console.log("3/4 Sembrando actuaciones y 12 plazos (incluyendo vencido y próximo 2-3 días)...");
  const seedDeadlines = [
    {
      ref: "EXP-2026-101",
      title: "Aportar poder general para pleitos",
      dueDate: addDays(-2), // Vencido!
      priority: "urgente" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-103",
      title: "Presentar prueba documental anticipada de vista",
      dueDate: addDays(2), // Próximo 2 días!
      priority: "urgente" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-102",
      title: "Revisar acuse de recibo del burofax",
      dueDate: addDays(0), // Hoy!
      priority: "alta" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-104",
      title: "Enviar contraoferta de renta al arrendador",
      dueDate: addDays(6),
      priority: "media" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-105",
      title: "Comprobar firmeza de sentencia en LexNET",
      dueDate: addDays(10),
      priority: "media" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-106",
      title: "Preparar escrito de contestación a la demanda",
      dueDate: addDays(12),
      priority: "alta" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-107",
      title: "Remitir borrador de pacto de socios",
      dueDate: addDays(15),
      priority: "baja" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-108",
      title: "Solicitar facturas notariales al cliente",
      dueDate: addDays(18),
      priority: "baja" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-110",
      title: "Preparar interrogatorio de testigos",
      dueDate: addDays(24),
      priority: "alta" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-111",
      title: "Presentar pericial de ejecución de obra",
      dueDate: addDays(30),
      priority: "media" as const,
      status: "pendiente" as const,
    },
    {
      ref: "EXP-2026-101",
      title: "Interponer demanda ordinaria inicial",
      dueDate: addDays(-15),
      priority: "alta" as const,
      status: "hecha" as const,
    },
    {
      ref: "EXP-2026-103",
      title: "Celebrar acto de conciliación en CMAC",
      dueDate: addDays(-8),
      priority: "urgente" as const,
      status: "hecha" as const,
    },
  ];

  for (const dl of seedDeadlines) {
    const kase = caseIdsByRef.get(dl.ref);
    if (!kase) continue;
    const existing = await db
      .select({ id: schema.deadlines.id, title: schema.deadlines.title })
      .from(schema.deadlines)
      .where(eq(schema.deadlines.caseId, kase.id));
    if (!existing.some((e) => e.title === dl.title)) {
      await db.insert(schema.deadlines).values({
        caseId: kase.id,
        title: dl.title,
        dueDate: dl.dueDate,
        priority: dl.priority,
        status: dl.status,
      });
    }
  }

  const seedEvents = [
    {
      ref: "EXP-2026-101",
      body: "Admitida a trámite la demanda de reclamación de cantidad. Pendiente de aportar poder.",
    },
    {
      ref: "EXP-2026-103",
      body: "Celebrado acto de conciliación en CMAC sin acuerdo. La empresa mantiene el despido objetivo.",
    },
    {
      ref: "EXP-2026-104",
      body: "Reunión con la dirección de la clínica para fijar techo de renta mensual y duración de la prórroga.",
    },
    {
      ref: "EXP-2026-105",
      body: "Ratificación del convenio regulador en sede judicial. Sin incidentes.",
    },
    {
      ref: "EXP-2026-106",
      body: "Recibida notificación de traslado. Avisar al socio director por posible conflicto de intereses.",
    },
  ];

  for (const ev of seedEvents) {
    const kase = caseIdsByRef.get(ev.ref);
    if (!kase) continue;
    const existing = await db
      .select({ id: schema.caseEvents.id, body: schema.caseEvents.body })
      .from(schema.caseEvents)
      .where(eq(schema.caseEvents.caseId, kase.id));
    if (!existing.some((e) => e.body === ev.body)) {
      await db.insert(schema.caseEvents).values({
        caseId: kase.id,
        authorName: "Elena Morales",
        body: ev.body,
      });
    }
  }

  console.log("4/4 Comprobando carga de PDFs ficticios en Netlify Blobs...");
  const canUploadBlobs = Boolean(
    process.env.NETLIFY_SITE_ID?.trim() && process.env.NETLIFY_AUTH_TOKEN?.trim(),
  );

  const seedPdfs = [
    {
      ref: "EXP-2026-101",
      filename: "demanda_impago_rentas_EXP-2026-101.pdf",
      docType: "demanda" as const,
      title: "DEMANDA DE JUICIO ORDINARIO (EXP-2026-101)",
      lines: [
        "AL JUZGADO DE PRIMERA INSTANCIA N. 4 DE SEVILLA",
        "Procedimiento Ordinario 412/2026",
        "",
        "Demandante: Laura Serrano Gomez",
        "Demandada: Inmobiliaria Guadalquivir S.A.",
        "",
        "HECHOS",
        "1. Con fecha 1 de marzo de 2024 las partes suscribieron contrato de arrendamiento.",
        "2. Se adeudan las mensualidades comprendidas entre mayo y octubre de 2026,",
        "   ascendiendo la deuda total reclamada a 9.600 EUR.",
        "3. Se remitio requerimiento fehaciente por burofax el 10 de noviembre de 2026.",
        "",
        "FECHAS CLAVE",
        `- Presentacion de poder para pleitos: ${addDays(-2)}`,
        `- Plazo estimado de contestacion: ${addDays(20)}`,
        "",
        "SUPLICA: Se condene a la demandada al pago de 9.600 EUR mas intereses y costas.",
      ],
    },
    {
      ref: "EXP-2026-103",
      filename: "notificacion_vista_social_EXP-2026-103.pdf",
      docType: "notificacion" as const,
      title: "CEDULA DE NOTIFICACION Y CITACION A VISTA",
      lines: [
        "JUZGADO DE LO SOCIAL N. 6 DE SEVILLA",
        "Procedimiento Despido / Cantidad SO 509/2026",
        "",
        "Demandante: Javier Navarro Ruiz",
        "Demandada: Logistica Andaluza S.A.",
        "",
        "Se notifica la admision de la demanda por despido objetivo improcedente.",
        `Se senala fecha limite para prueba documental anticipada: ${addDays(2)}.`,
        `Se senala acto de conciliacion previa y juicio oral para el ${addDays(14)} a las 10:30 h.`,
        "",
        "Las partes deberan comparecer con los medios de prueba de que intenten valerse.",
      ],
    },
    {
      ref: "EXP-2026-104",
      filename: "contrato_arrendamiento_local_EXP-2026-104.pdf",
      docType: "contrato" as const,
      title: "CONTRATO DE ARRENDAMIENTO DE LOCAL COMERCIAL",
      lines: [
        "Arrendador: Patrimonio Alameda S.L.",
        "Arrendatario: Clinica Dental Triana S.L.",
        "Inmueble: Calle San Jacinto 81, planta baja, 41010 Sevilla",
        "",
        "CLAUSULAS PRINCIPALES",
        "1. Duracion: cinco (5) anos prorrogables por periodos anuales.",
        "2. Renta mensual inicial: 2.350 EUR mas IVA aplicable.",
        "3. Carencia: dos meses para ejecucion de obras de adaptacion sanitaria.",
        "4. Revision de renta: anual conforme al IPC publicado por el INE.",
        "5. Fianza legal: dos mensualidades depositadas en organismo autonomico.",
      ],
    },
    {
      ref: "EXP-2026-105",
      filename: "hoja_encargo_divorcio_EXP-2026-105.pdf",
      docType: "otro" as const,
      title: "HOJA DE ENCARGO PROFESIONAL",
      lines: [
        "Despacho: LexDespacho (Demo)",
        "Cliente: Elena Vazquez Morales",
        "Asunto: Divorcio de mutuo acuerdo y custodia compartida (DIV 231/2026)",
        "Juzgado de Primera Instancia n. 17 (Familia) de Sevilla",
        "",
        "Objeto del encargo:",
        "- Redaccion de convenio regulador y propuesta de plan de parentalidad.",
        "- Presentacion de demanda de mutuo acuerdo y asistencia a ratificacion.",
        "- Seguimiento hasta la inscripcion en el Registro Civil.",
      ],
    },
    {
      ref: "EXP-2026-103",
      filename: "carta_despido_objetivo_EXP-2026-103.pdf",
      docType: "prueba" as const,
      title: "CARTA DE COMUNICACION DE DESPIDO OBJETIVO",
      lines: [
        "Empresa: Logistica Andaluza S.A.",
        "Trabajador: Javier Navarro Ruiz",
        "",
        "Por la presente le comunicamos la extincion de su contrato por causas",
        "organizativas y economicas conforme al articulo 52.c del Estatuto de los Trabajadores.",
        "",
        "Se pone a su disposicion indemnizacion de 20 dias por ano de servicio,",
        "si bien el trabajador manifiesta su disconformidad al pie del documento.",
        `Fecha de efectos: ${addDays(-25)}.`,
      ],
    },
  ];

  if (canUploadBlobs) {
    for (const pdf of seedPdfs) {
      const kase = caseIdsByRef.get(pdf.ref);
      if (!kase) continue;
      const existingDocs = await db
        .select({ id: schema.documents.id, filename: schema.documents.filename })
        .from(schema.documents)
        .where(eq(schema.documents.caseId, kase.id));
      if (existingDocs.some((d) => d.filename === pdf.filename)) continue;

      const buffer = buildSimplePdf(pdf.title, pdf.lines);
      const blobKey = buildBlobKey(kase.clientId, pdf.filename);
      const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
      await putDocumentBlob(blobKey, ab, "application/pdf");
      await db.insert(schema.documents).values({
        clientId: kase.clientId,
        caseId: kase.id,
        filename: pdf.filename,
        mimeType: "application/pdf",
        sizeBytes: buffer.byteLength,
        blobKey,
        docType: pdf.docType,
      });
      console.log(`  + PDF subido a Blobs: ${pdf.filename}`);
    }
  } else {
    console.log(
      "  (Sin NETLIFY_SITE_ID/NETLIFY_AUTH_TOKEN: omitiendo subida directa a Blobs; puedes subir los PDFs mediante seed-pdfs-local.ts o /api/archivos.)",
    );
  }

  console.log("SEED_COMPLETED_OK", {
    clients: SEED_CLIENTS.length,
    cases: seedCases.length,
    deadlines: seedDeadlines.length,
    events: seedEvents.length,
    blobsUploaded: canUploadBlobs,
  });
}

main().catch((err) => {
  console.error("Error en seed:", err);
  process.exit(1);
});
