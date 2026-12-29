import type { NextConfig } from 'next';

const isDesktopExport = process.env.TAURI_BUILD === '1';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(isDesktopExport
    ? {
        output: 'export',
        images: {
          unoptimized: true,
        },
      }
    : {}),
};

export default nextConfig;
