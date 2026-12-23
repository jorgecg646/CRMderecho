import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "./index";
import { hashPassword } from "../lib/auth-server";

async function main() {
  const email = (process.env.DEMO_USER_EMAIL ?? "demo@despachodemo.es").trim().toLowerCase();
  const name = (process.env.DEMO_USER_NAME ?? "Elena Morales").trim();
  const password = process.env.DEMO_USER_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error("Define DEMO_USER_PASSWORD en el entorno (mínimo 8 caracteres).");
  }

  const db = getDb();
  const passwordHash = await hashPassword(password);

  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(sql`LOWER(${schema.users.email})`, email))
    .limit(1);

  if (existing) {
    await db
      .update(schema.users)
      .set({ name, passwordHash, role: "abogado" })
      .where(eq(schema.users.id, existing.id));
    console.log(`Usuario demo actualizado: ${email}`);
  } else {
    await db.insert(schema.users).values({
      email,
      name,
      passwordHash,
      role: "abogado",
    });
    console.log(`Usuario demo creado: ${email}`);
  }
}

main().catch((err) => {
  console.error("Error sembrando usuario demo:", err instanceof Error ? err.message : err);
  process.exit(1);
});
