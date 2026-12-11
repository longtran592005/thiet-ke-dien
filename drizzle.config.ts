import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });
config();

function envBySuffix(suffix: string) {
  const key = Object.keys(process.env)
    .filter((name) => name.endsWith(suffix) && process.env[name])
    .sort()[0];
  return key ? process.env[key] : undefined;
}

const url =
  process.env.DATABASE_URL_UNPOOLED ||
  envBySuffix("_POSTGRES_URL_NON_POOLING") ||
  envBySuffix("_POSTGRES_URL_NON_POOLING_NO_SSL") ||
  process.env.DATABASE_URL ||
  envBySuffix("_POSTGRES_URL");

if (!url) {
  throw new Error(
    "Thiếu DATABASE_URL. Sao chép .env.example thành .env.local và điền chuỗi kết nối Neon.",
  );
}

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
