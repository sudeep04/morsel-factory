import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Database = NeonHttpDatabase<typeof schema>;

function makeDb(): Database {
  const url = process.env.DATABASE_URL;
  if (url) {
    return drizzleNeon(neon(url), { schema });
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL must be set in production");
  }
  // Local development: embedded Postgres (PGlite). The query API used by this
  // app (select/insert/update/delete) is identical across both drivers.
  const client = new PGlite("./.pglite");
  return drizzlePglite(client, { schema }) as unknown as Database;
}

const g = globalThis as unknown as { __db?: Database };

function getReal(): Database {
  return (g.__db ??= makeDb());
}

// Lazy proxy: PGlite must not be instantiated at import time — parallel
// build workers importing this module would race on the same data dir.
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getReal();
    const value = Reflect.get(real as object, prop, real);
    // Keep `constructor` unbound: drizzle's is()/adapter type detection
    // walks static properties on it, which .bind() would strip.
    return typeof value === "function" && prop !== "constructor"
      ? value.bind(real)
      : value;
  },
  // drizzle's is() (used by the auth adapter) relies on instanceof and
  // Object.getPrototypeOf(db).constructor — defer both to the real instance.
  getPrototypeOf() {
    return Object.getPrototypeOf(getReal());
  },
  has(_target, prop) {
    return Reflect.has(getReal() as object, prop);
  },
});

export { schema };
