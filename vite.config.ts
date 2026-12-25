import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

function resolvePublicOrigin(value?: string): string | undefined {
  if (!value?.trim()) return undefined;

  let siteUrl: URL;
  try {
    siteUrl = new URL(value);
  } catch {
    throw new Error('SITE_URL deve ser uma URL pública absoluta, como https://example.com.');
  }

  if (siteUrl.protocol !== 'https:' || siteUrl.username || siteUrl.password) {
    throw new Error('SITE_URL deve usar HTTPS e não pode conter credenciais.');
  }

  return siteUrl.origin;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SITE_URL');
  const publicOrigin = resolvePublicOrigin(process.env.SITE_URL || env.SITE_URL);

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'bitcofre-public-seo',
        apply: 'build',
        transformIndexHtml(html: string): string {
          if (!publicOrigin) return html;
          // index.html já traz canonical/OG absolutos de produção; não duplicar.
          if (html.includes('property="og:image"')) return html;

          const canonicalUrl = `${publicOrigin}/`;
          const socialImageUrl = `${publicOrigin}/assets/bitcofre-social.png`;
          const publicMetadata = [
            `<link rel="canonical" href="${canonicalUrl}" />`,
            `<meta property="og:url" content="${canonicalUrl}" />`,
            `<meta property="og:image" content="${socialImageUrl}" />`,
            '<meta property="og:image:alt" content="Painel do BitCofre para acompanhamento de patrimônio em Bitcoin" />',
            '<meta property="og:image:type" content="image/png" />',
            '<meta property="og:image:width" content="1200" />',
            '<meta property="og:image:height" content="630" />',
            `<meta name="twitter:image" content="${socialImageUrl}" />`,
            '<meta name="twitter:image:alt" content="Painel do BitCofre para acompanhamento de patrimônio em Bitcoin" />',
          ].join('\n    ');

          return html.replace('</head>', `    ${publicMetadata}\n  </head>`);
        },
        closeBundle(): void {
          if (!publicOrigin) return;

          const distDir = path.resolve(__dirname, 'dist');
          const canonicalUrl = `${publicOrigin}/`;
          const sitemap = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            `  <url><loc>${canonicalUrl}</loc></url>`,
            '</urlset>',
            '',
          ].join('\n');
          const robots = [
            'User-agent: *',
            'Allow: /',
            'Disallow: /api/',
            '',
            `Sitemap: ${publicOrigin}/sitemap.xml`,
            '# Guia informativo para agentes de IA: /llms.txt',
            '',
          ].join('\n');

          fs.writeFileSync(path.resolve(distDir, 'sitemap.xml'), sitemap);
          fs.writeFileSync(path.resolve(distDir, 'robots.txt'), robots);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
