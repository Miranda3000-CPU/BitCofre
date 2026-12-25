import { existsSync, readFileSync } from 'fs';
import path from 'path';

const root = process.cwd();
const read = (relative: string): string => readFileSync(path.join(root, relative), 'utf8');

describe('PWA, metadados sociais e Analytics', () => {
  const indexHtml = read('index.html');
  const mainTsx = read('src/main.tsx');

  it('usa o Analytics da Vercel na variante React (projeto Vite, não Next)', () => {
    expect(mainTsx).toContain("from '@vercel/analytics/react'");
    expect(mainTsx).toContain('<Analytics />');
    expect(mainTsx).not.toContain('@vercel/analytics/next');
  });

  it('registra o service worker do PWA', () => {
    expect(mainTsx).toContain('registerServiceWorker()');
    const pwa = read('src/pwa.ts');
    expect(pwa).toContain("navigator.serviceWorker.register('/sw.js'");
    expect(pwa).toContain('import.meta.env.PROD');
  });

  it('expõe banner Open Graph/Twitter absoluto de produção', () => {
    expect(indexHtml).toContain(
      'property="og:image"\n      content="https://bitcofre.jeielmiranda.com.br/assets/bitcofre-social.png"'
    );
    expect(indexHtml).toContain('property="og:image:width" content="1200"');
    expect(indexHtml).toContain('property="og:image:height" content="630"');
    expect(indexHtml).toContain('name="twitter:card" content="summary_large_image"');
    expect(indexHtml).toContain('name="twitter:image"');
    expect(indexHtml).toContain('rel="canonical" href="https://bitcofre.jeielmiranda.com.br/"');
    expect(existsSync(path.join(root, 'public/assets/bitcofre-social.png'))).toBe(true);
  });

  it('declara manifest instalável com ícones 192/512 e maskable', () => {
    expect(indexHtml).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(indexHtml).toContain('name="theme-color"');

    const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };
    expect(manifest.short_name).toBe('BitCofre');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');

    const purposes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`);
    expect(purposes).toContain('192x192:any');
    expect(purposes).toContain('512x512:any');
    expect(purposes).toContain('512x512:maskable');
    // Os PNGs são gerados em predev/build, não commitados.
    const generator = read('scripts/generate-pwa-icons.mjs');
    for (const icon of manifest.icons) {
      expect(generator).toContain(path.basename(icon.src));
    }
    expect(generator).toContain('apple-touch-icon.png');
    const packageJson = JSON.parse(read('package.json')) as {
      scripts: Record<string, string>;
      dependencies: Record<string, string>;
    };
    expect(packageJson.scripts.build).toContain('generate-pwa-icons');
    expect(packageJson.dependencies['@vercel/analytics']).toBeDefined();
  });

  it('service worker não cacheia APIs externas nem o Analytics', () => {
    const sw = read('public/sw.js');
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("url.pathname.startsWith('/_vercel/')");
    expect(sw).toContain("request.method !== 'GET'");
    expect(sw).toContain("request.mode === 'navigate'");
  });
});
