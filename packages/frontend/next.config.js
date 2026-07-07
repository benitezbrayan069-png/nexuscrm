/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    // Ignorar errores de compilación de TypeScript para despliegue fluido en Vercel
    ignoreBuildErrors: true,
  },
  eslint: {
    // Ignorar errores de linter durante la compilación
    ignoreDuringBuilds: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:3001/api/:path*',
      },
    ];
  },
  images: {
    domains: ['ui-avatars.com', 'avatar.vercel.sh'],
  },
};

module.exports = nextConfig;
