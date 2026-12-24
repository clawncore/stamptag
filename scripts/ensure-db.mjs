import { spawnSync } from "node:child_process";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url.startsWith("postgres")) {
  process.exit(0);
}

const result = spawnSync(
  "npx",
  ["prisma", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"],
  {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: "file:./dev.db" },
  },
);
process.exit(result.status ?? 1);
