import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function databaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (url.startsWith("postgres")) return url;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const building = process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  return "file:./dev.db";
}

async function createClient(): Promise<PrismaClient> {
  const url = databaseUrl();
  if (url.startsWith("postgres")) {
    const postgres = await import("../../generated/postgres-client");
    return new postgres.PrismaClient({ datasources: { db: { url } } }) as unknown as PrismaClient;
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

export async function prisma(): Promise<PrismaClient> {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = await createClient();
  }
  return globalForPrisma.prisma;
}
