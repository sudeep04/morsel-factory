// One-off DB migration helper. Copies all app tables between two Postgres
// (Neon) databases, or dumps/loads a JSON snapshot.
//
//   node scripts/db-transfer.mjs dump   <SRC_URL> <file.json>
//   node scripts/db-transfer.mjs load   <file.json> <DEST_URL>
//   node scripts/db-transfer.mjs copy   <SRC_URL> <DEST_URL>
//   node scripts/db-transfer.mjs counts <URL>
//
// Tables are handled in FK-safe order. Dest rows for each table are cleared
// before load so the operation is idempotent.
import { neon } from "@neondatabase/serverless";
import { readFileSync, writeFileSync } from "node:fs";

const TABLES = [
  "user",
  "account",
  "session",
  "verificationToken",
  "profiles",
  "food_entries",
  "water_log",
  "weight_entries",
];

const q = (url) => neon(url);

async function dumpDb(url) {
  const sql = q(url);
  const out = {};
  for (const t of TABLES) {
    out[t] = await sql.query(`select * from "${t}"`);
  }
  return out;
}

async function loadDb(url, data) {
  const sql = q(url);
  // clear in reverse FK order
  for (const t of [...TABLES].reverse()) {
    await sql.query(`delete from "${t}"`);
  }
  for (const t of TABLES) {
    const rows = data[t] ?? [];
    for (const row of rows) {
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
      const colList = cols.map((c) => `"${c}"`).join(", ");
      const values = cols.map((c) => row[c]);
      await sql.query(`insert into "${t}" (${colList}) values (${placeholders})`, values);
    }
  }
}

async function counts(url) {
  const sql = q(url);
  const result = {};
  for (const t of TABLES) {
    const rows = await sql.query(`select count(*)::int c from "${t}"`);
    result[t] = rows[0].c;
  }
  return result;
}

const [mode, a, b] = process.argv.slice(2);

if (mode === "dump") {
  const data = await dumpDb(a);
  writeFileSync(b, JSON.stringify(data, null, 2));
  console.log("dumped to", b);
  console.log(Object.fromEntries(Object.entries(data).map(([t, r]) => [t, r.length])));
} else if (mode === "load") {
  const data = JSON.parse(readFileSync(a, "utf8"));
  await loadDb(b, data);
  console.log("loaded into dest");
  console.log(await counts(b));
} else if (mode === "copy") {
  const data = await dumpDb(a);
  await loadDb(b, data);
  console.log("copied src -> dest");
  console.log("src:", Object.fromEntries(Object.entries(data).map(([t, r]) => [t, r.length])));
  console.log("dest:", await counts(b));
} else if (mode === "counts") {
  console.log(await counts(a));
} else {
  console.error("usage: dump|load|copy|counts (see file header)");
  process.exit(1);
}
