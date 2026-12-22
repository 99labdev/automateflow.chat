const createNextIntlPlugin = require('next-intl/plugin');

const withNextIntl = createNextIntlPlugin('./src/i18n.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // quadros do filme: nunca mudam dentro da mesma versão. Novo render = nova pasta (v3...), senão o navegador mostra os antigos.
  headers: async () => [
    { source: '/story/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/ugc/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
};

module.exports = withNextIntl(nextConfig);
