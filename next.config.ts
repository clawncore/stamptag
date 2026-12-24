import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bwip-js", "@prisma/client", "prisma", "pg", ".prisma/client"],
  outputFileTracingIncludes: {
    "/*": ["./generated/postgres-client/**/*", "./migrations/**/*"],
  },
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
