/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets a production build be verified into a separate directory
  // (`NEXT_DIST_DIR=.next-build next build`) without touching a running dev
  // server's `.next`. Unset everywhere else, including Netlify.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  webpack: (config) => {
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      bufferutil: false,
      'utf-8-validate': false,
    };
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      bufferutil: false,
      'utf-8-validate': false,
    };
    return config;
  },
};

module.exports = nextConfig;
