import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    const beBase = (process.env.BE_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
    return [
      {
        source: "/uploads/:path*",
        destination: `${beBase}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
