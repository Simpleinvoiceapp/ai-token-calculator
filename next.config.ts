import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin the root so Next.js doesn't walk up to a parent package-lock.json
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
