import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bwip-js", "@prisma/client", "prisma"],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
