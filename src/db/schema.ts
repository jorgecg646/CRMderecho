import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export interface AiAnalysis {
  tipoDocumento: "Demanda" | "Notificación" | "Contrato" | "Otro";
  resumen: string;
  organoJudicial: string | null;
  numeroAutos: string | null;
  partes: Array<{
    nombre: string;
    rol: "Demandante" | "Demandado";
  }>;
  fechasClave: Array<{
    fecha: string;
    descripcion: string;
    citaLiteral?: string | null;
  }>;
  accionesSugeridas: string[];
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("abogado"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    taxId: text("tax_id"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    status: text("status").notNull().default("activo"), // activo | potencial | archivado
    gdprConsent: boolean("gdpr_consent").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_clients_name").on(sql`LOWER(${table.fullName})`),
    index("idx_clients_tax").on(sql`LOWER(${table.taxId})`),
  ],
);

export const cases = pgTable(
  "cases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    referenceCode: text("reference_code").notNull().unique(),
    courtNumber: text("court_number"),
    courtName: text("court_name"),
    jurisdiction: text("jurisdiction").notNull().default("civil"), // civil | penal | laboral | mercantil | familia
    oppositeParty: text("opposite_party"),
    phase: text("phase").notNull().default("estudio"), // estudio | tramite | vista | sentencia | cerrado
    description: text("description"),
    aiMemory: text("ai_memory"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_cases_client").on(table.clientId),
    index("idx_cases_opposite").on(sql`LOWER(${table.oppositeParty})`),
  ],
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    caseId: uuid("case_id").references(() => cases.id, { onDelete: "set null" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    blobKey: text("blob_key").notNull().unique(),
    docType: text("doc_type").notNull().default("otro"), // demanda | contrato | notificacion | prueba | otro
    aiSummary: text("ai_summary"),
    aiAnalysis: jsonb("ai_analysis").$type<AiAnalysis>(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_documents_case").on(table.caseId),
    index("idx_documents_client").on(table.clientId),
  ],
);

export const deadlines = pgTable(
  "deadlines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => cases.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    dueDate: date("due_date").notNull(),
    priority: text("priority").notNull().default("media"), // baja | media | alta | urgente
    status: text("status").notNull().default("pendiente"), // pendiente | hecha
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_deadlines_due").on(table.dueDate, table.status)],
);

export const caseEvents = pgTable("case_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Client = typeof clients.$inferSelect;
export type NewClient = typeof clients.$inferInsert;
export type Case = typeof cases.$inferSelect;
export type NewCase = typeof cases.$inferInsert;
export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;
export type Deadline = typeof deadlines.$inferSelect;
export type NewDeadline = typeof deadlines.$inferInsert;
export type CaseEvent = typeof caseEvents.$inferSelect;
export type NewCaseEvent = typeof caseEvents.$inferInsert;
