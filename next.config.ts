import type { NextConfig } from "next";

const isDemoExport = process.env.NEXT_DEMO_EXPORT === "true";
const basePath = isDemoExport ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "") : "";

const nextConfig: NextConfig = {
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
