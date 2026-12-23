import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl } from "./index";

async function main() {
  const url = getDatabaseUrl();
  const isPooled = url.includes("-pooler");
  const sql = neon(url);

  const [{ db_name, pg_version }] = (await sql`
    SELECT current_database() AS db_name, version() AS pg_version
  `) as Array<{ db_name: string; pg_version: string }>;

  const tables = (await sql`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `) as Array<{ tablename: string }>;

  const indexes = (await sql`
    SELECT indexname, tablename
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname LIKE 'idx_%'
    ORDER BY indexname
  `) as Array<{ indexname: string; tablename: string }>;

  console.log(`Conectado a Neon: ${db_name} (pooled: ${isPooled})`);
  console.log(`PostgreSQL: ${pg_version.split(",")[0]}`);
  console.log(`Tablas (${tables.length}): ${tables.map((t) => t.tablename).join(", ")}`);
  console.log(`Índices idx_* (${indexes.length}):`);
  for (const idx of indexes) {
    console.log(`  - ${idx.indexname} (${idx.tablename})`);
  }
}

main().catch((err) => {
  console.error("Error verificando Neon:", err instanceof Error ? err.message : err);
  process.exit(1);
});
