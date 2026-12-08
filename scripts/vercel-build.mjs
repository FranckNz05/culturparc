/**
 * Build sur Vercel.
 *
 * Vercel n'a pas de commande de demarrage : les migrations, qui tournaient au
 * lancement sur Render (scripts/start.mjs), passent ici, avant next build. Le
 * build de Vercel joint une base externe (Neon, Supabase...), ce que celui de
 * Render ne pouvait pas faire.
 *
 * Seul le deploiement de production touche a la base : une preview construite
 * depuis une branche ne doit pas appliquer ses migrations a la base reelle.
 */

import { spawn } from "node:child_process";
import pg from "pg";

// En local, les variables vivent dans .env ; sur Vercel, elles sont deja la.
try {
  await import("dotenv/config");
} catch {
  // dotenv absent : rien a charger.
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} a echoue (code ${code})`)),
    );
    child.on("error", reject);
  });
}

/** Meme regle que sur Render : on n'amorce qu'une base sans aucun cinema. */
async function seedIfEmpty(connectionString) {
  const client = new pg.Client({ connectionString });
  try {
    await client.connect();
    const { rows } = await client.query("select count(*)::int as n from cinemas");
    if (rows[0].n > 0) {
      console.log(`Catalogue deja renseigne (${rows[0].n} cinemas), amorcage ignore.`);
      return;
    }
    console.log("Base vide : amorcage du catalogue de demonstration...");
    await run("npx", ["prisma", "db", "seed"]);
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  const production = process.env.VERCEL_ENV === "production";
  // Les migrations passent par une connexion directe : le pooler de Neon
  // (PgBouncer) ne tient pas les verrous que prend prisma migrate.
  const directUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  if (production) {
    if (!directUrl) {
      throw new Error(
        "DATABASE_URL absente. Reliez une base au projet (Storage > Neon) ou saisissez-la dans Settings > Environment Variables.",
      );
    }
    await run("npx", ["prisma", "migrate", "deploy"]);
    await seedIfEmpty(directUrl);
  } else {
    console.log(`Deploiement ${process.env.VERCEL_ENV ?? "local"} : migrations ignorees.`);
  }

  await run("npx", ["next", "build"]);
}

main().catch((error) => {
  console.error("Build impossible :", error.message);
  process.exit(1);
});
