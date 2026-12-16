// Creates the demo user the dev login signs in as, so scripts/seed.mjs has
// someone to seed. Runs on a fresh, migrated database with the app stopped.
// The email must match ALLOWED_EMAILS in .env.local.
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite("./.pglite");
await db.query(
  `insert into "user" (id, email, name)
   values ('dev-user-1', 'demo@example.com', 'Dev User')
   on conflict (email) do nothing`,
);
await db.close();
console.log("Demo user ready: dev-user-1 <demo@example.com>");
