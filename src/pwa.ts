/**
 * Registra o service worker do PWA somente em produção.
 * Em desenvolvimento o SW ficaria entre o Vite HMR e o navegador,
 * servindo assets velhos; por isso o registro é gated por import.meta.env.PROD.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
      console.warn('BitCofre: falha ao registrar o service worker do PWA.', error);
    });
  });
}
