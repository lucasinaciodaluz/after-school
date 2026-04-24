import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname, "../../"),
  },
  transpilePackages: [
    "@after-school/core",
    "@after-school/db",
    "@after-school/types",
  ],
};

export default nextConfig;
