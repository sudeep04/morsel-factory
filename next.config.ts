import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local-dev embedded Postgres) ships WASM that must not be bundled
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
