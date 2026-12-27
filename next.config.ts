import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The pages that became /rules.
  async redirects() {
    return [
      { source: "/entities/rules", destination: "/rules", permanent: false },
      { source: "/entities", destination: "/rules?tab=entities", permanent: false },
      { source: "/descriptions", destination: "/rules", permanent: false },
    ];
  },
};

export default nextConfig;
