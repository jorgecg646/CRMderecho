import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL ?? process.env.database_url;
  if (!url) {
    throw new Error("Falta la variable DATABASE_URL (o database_url) en el entorno.");
  }
  return url;
}

export function createDb(url = getDatabaseUrl()) {
  const sql = neon(url);
  return drizzle(sql, { schema });
}

let cachedDb: ReturnType<typeof createDb> | null = null;

export function getDb() {
  if (!cachedDb) {
    cachedDb = createDb();
  }
  return cachedDb;
}

export { schema };
