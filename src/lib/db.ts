import path from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { PrismaClient as PostgresPrismaClient } from "../../generated/postgres-client";
import pg from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  schemaReady?: Promise<void>;
};

function isPostgresUrl(url: string): boolean {
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

function withDatabaseSsl(url: string): string {
  if (!/supabase\.(co|com)/i.test(url) || /[?&]sslmode=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}sslmode=require`;
}

function withoutSslMode(connectionString: string): string {
  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  url.searchParams.delete("uselibpqcompat");
  return url.toString();
}

function postgresClientConfig(connectionString: string) {
  if (/supabase\.(co|com)/i.test(connectionString)) {
    return { connectionString: withoutSslMode(connectionString), ssl: { rejectUnauthorized: false } };
  }
  return { connectionString };
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (isPostgresUrl(url)) return withDatabaseSsl(url);
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  return "file:./dev.db";
}

async function ensurePostgresSchema(url: string): Promise<void> {
  const client = new pg.Client(
    postgresClientConfig(withDatabaseSsl(process.env.DATABASE_URL_UNPOOLED?.trim() || url)),
  );
  await client.connect();
  try {
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const files = (await readdir(path.join(process.cwd(), "migrations")).catch(() => []))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    if (files.length === 0) {
      throw new Error("Database migrations are missing");
    }
    for (const file of files.filter((name) => !done.has(name))) {
      await client.query("begin");
      try {
        await client.query(await readFile(path.join(process.cwd(), "migrations", file), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

function loadPostgresClient(url: string): PrismaClient {
  return new PostgresPrismaClient({ datasources: { db: { url } } }) as unknown as PrismaClient;
}

async function createClient(): Promise<PrismaClient> {
  const url = databaseUrl();
  if (isPostgresUrl(url)) {
    globalForPrisma.schemaReady ??= ensurePostgresSchema(url).catch((error: unknown) => {
      globalForPrisma.schemaReady = undefined;
      throw error;
    });
    await globalForPrisma.schemaReady;
    return loadPostgresClient(url);
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

export async function prisma(): Promise<PrismaClient> {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = await createClient();
  }
  return globalForPrisma.prisma;
}
