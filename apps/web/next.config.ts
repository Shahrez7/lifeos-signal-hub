import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.join(rootDir, "../..");

const nextConfig: NextConfig = {
  // npm workspaces: trace deps from repo root so RSC/client manifests resolve consistently.
  outputFileTracingRoot: monorepoRoot,
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    // React Compiler breaks next/link and client manifest entries (link.js#) in dev.
    reactCompiler: false,
    // Stale HMR cache can desync the React Client Manifest during local dev.
    serverComponentsHmrCache: false,
  },
};

export default nextConfig;
