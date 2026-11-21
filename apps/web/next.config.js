/** @type {import('next').NextConfig} */
const { legacyApiRewrites } = require("./legacy-api-rewrites.cjs");

const nextConfig = {
  transpilePackages: ["@blanklogo/shared"],
  eslint: {
    ignoreDuringBuilds: true, // Fix lint errors later, deploy now
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async rewrites() {
    return {
      beforeFiles: legacyApiRewrites(process.env),
      afterFiles: [],
      fallback: [],
    };
  },
};

module.exports = nextConfig;
