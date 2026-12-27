import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // jsdom needs modules that Vercel cannot load at runtime, so bundle it instead.
  transpilePackages: ["jsdom"],
  // E-reader clients may not follow redirects, so serve /opds/ as it is.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/opds", destination: "/api/opds" },
      { source: "/opds/:path*", destination: "/api/opds/:path*" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default config;
