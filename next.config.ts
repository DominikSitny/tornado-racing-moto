import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  // Alte vercel.app-Adresse und www dauerhaft auf die eigene Domain umleiten (Vorschau-Deployments sind nicht betroffen)
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'tornado-racing-moto.vercel.app' }],
        destination: 'https://tornado-racing-moto.com/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.tornado-racing-moto.com' }],
        destination: 'https://tornado-racing-moto.com/:path*',
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'tlusmqtyliqlflpsaxir.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default withNextIntl(nextConfig);
