import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  /** Avoid picking a parent folder lockfile as the tracing root on some machines. */
  outputFileTracingRoot: path.join(__dirname),
  /** Helps webpack resolve the markdown dependency graph consistently. */
  transpilePackages: ["react-markdown"],
};

export default nextConfig;
