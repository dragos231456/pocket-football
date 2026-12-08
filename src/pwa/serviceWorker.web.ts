/**
 * Lets the deployed web version start without a connection. `npm run build:web`
 * writes /sw.js; the development server has none, so files are never stale there.
 */
export function registerServiceWorker() {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('/sw.js')
    .then((registration) => {
      // A home-screen app can stay open for days, so also look for a new
      // version whenever it comes back to the front.
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) registration.update().catch(() => {});
      });
    })
    .catch(() => {});
}
