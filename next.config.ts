import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for PM2 on the VPS.
  output: "standalone",
  // Do not advertise the framework in response headers.
  poweredByHeader: false,
  cacheComponents: true,
  images: {
    // Product, category and banner images are uploaded to Cloudinary.
    remotePatterns: [new URL("https://res.cloudinary.com/**")],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
