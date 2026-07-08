/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: new URL('.', import.meta.url).pathname,
  },
  // Only use 'export' when building for Capacitor (via environment variable)
  output: process.env.CAPACITOR_BUILD === 'true' ? 'export' : undefined,
  images: {
    unoptimized: true,
  },
  // Correct key for Next.js 15/16
  serverExternalPackages: ['node-llama-cpp'],
};

export default nextConfig;
