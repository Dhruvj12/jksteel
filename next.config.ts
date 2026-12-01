import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["unpdf", "@napi-rs/canvas", "tesseract.js", "@prisma/client", "xlsx"],
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
  poweredByHeader: false,
};

export default nextConfig;
