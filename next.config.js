/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    appDir: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
      };
    }
    return config;
  },
  env: {
    CUSTOM_KEY: process.env.CUSTOM_KEY,
  },
  async rewrites() {
    return [
      {
        source: '/api/voice/:path*',
        destination: 'http://localhost:8080/api/voice/:path*',
      },
      {
        source: '/api/session/:path*',
        destination: 'http://localhost:8080/api/session/:path*',
      },
      {
        source: '/api/security/:path*',
        destination: 'http://localhost:8080/api/security/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
