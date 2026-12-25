/** @type {import('next').NextConfig} */

// next.config.js
const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});

const nextConfig = {
  
  reactStrictMode: true,
  output: "standalone",
  experimental: {
    // The proxy silently cuts longer request bodies off (default 10 MB). Keep
    // this above the upload limits so the API routes can answer with 413.
    proxyClientMaxBodySize: "12mb",
  },
  generateBuildId: async () => {
    // This could be anything, using the latest git hash
    return new Date().toLocaleDateString();
  },
  images: {
    minimumCacheTTL: 0,
    remotePatterns: [
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
 
};



module.exports = withBundleAnalyzer(nextConfig);
