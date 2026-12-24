import { spawnSync } from "node:child_process";

function run(args) {
  const result = spawnSync("npx", args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const localUrl = process.env.DATABASE_URL?.trim() || "file:./dev.db";
run(["prisma", "generate", "--schema", "prisma/schema.prisma"]);
run(["prisma", "generate", "--schema", "prisma/schema.postgres.prisma"]);

if (!localUrl.startsWith("postgres")) {
  const push = spawnSync("npx", ["prisma", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: localUrl.startsWith("file:") ? localUrl : "file:./dev.db" },
  });
  if (push.status !== 0) process.exit(push.status ?? 1);
}
