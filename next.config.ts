import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// Single source of truth for the version label shown in the sidebar.
const { version } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as { version: string };

const isDemoExport = process.env.NEXT_DEMO_EXPORT === "true";
const basePath = isDemoExport ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "") : "";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: version },
  ...(isDemoExport
    ? {
        output: "export",
        trailingSlash: true,
        images: { unoptimized: true },
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
      }
    : {
        experimental: {
          serverActions: { bodySizeLimit: "20mb" },
        },
        serverExternalPackages: ["pdfjs-dist"],
      }),
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
    };
    return config;
  },
  poweredByHeader: false,
};

export default nextConfig;
