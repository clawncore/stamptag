import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bwip-js", "@prisma/client", "prisma", "pg", ".prisma/client"],
  outputFileTracingIncludes: {
    "/*": ["./generated/postgres-client/**/*", "./migrations/**/*"],
  },
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors https://*.myshopify.com https://admin.shopify.com;",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
