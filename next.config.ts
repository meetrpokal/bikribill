import type { NextConfig } from 'next';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  async headers() {
    const noStore = [
      { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, private' },
      { key: 'Pragma', value: 'no-cache' },
      { key: 'Expires', value: '0' },
      { key: 'Vary', value: 'Cookie' },
    ];
    return [
      { source: '/app/:path*', headers: noStore },
      { source: '/onboarding/:path*', headers: noStore },
      { source: '/login', headers: noStore },
      { source: '/signup', headers: noStore },
      { source: '/forgot-password', headers: noStore },
      { source: '/reset-password', headers: noStore },
      { source: '/check-email', headers: noStore },
      { source: '/auth/:path*', headers: noStore },
    ];
  },
};

export default nextConfig;
