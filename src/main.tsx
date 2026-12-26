import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/AppErrorBoundary';
import { initMonitoring } from './lib/monitoring';
import AppToaster, { installAlertReplacement } from './components/AppToaster';
import './index.css';
import './styles/site-theme.css';
import './styles/motion-2027.css';
import './styles/fluid.css';

initMonitoring();

// An iPhone keeps the manifest it sees first. On the employee scanner it must reopen the
// scanner link itself, not the sign-in page of the general app.
if (window.location.pathname === '/employee') {
  document.querySelector('link[rel="manifest"]')?.setAttribute(
    'href',
    `/api/loyalty-manifest?name=${encodeURIComponent('Scanner fidélité')}&start_url=${encodeURIComponent(window.location.href)}`,
  );
}

// Fade the opening splash out once the app has had a moment to paint.
window.setTimeout(() => {
  const splash = document.getElementById('kelyani-splash');
  if (!splash) return;
  splash.classList.add('is-leaving');
  window.setTimeout(() => splash.remove(), 500);
}, 900);
installAlertReplacement();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        updateViaCache: 'none',
      });

      // Force a check whenever the installed app opens.
      await registration.update();
      const reloadWhenUpdated = () => {
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      };

      reloadWhenUpdated();

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });

      // Extra protection for already-installed PWAs: compare the live
      // service-worker version with the version currently controlling the app.
      // This bypasses browser HTTP caches with a cache-busting query string.
      const checkForNewAppVersion = async () => {
        try {
          const response = await fetch(`/sw.js?tm-version-check=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' },
          });
          if (!response.ok) return;

          const swSource = await response.text();
          const match = swSource.match(/const CACHE = ['"]([^'"]+)['"]/);
          const liveVersion = match?.[1];
          const controllerVersion = registration.active
            ? (await (async () => {
                try {
                  const controllerResponse = await fetch(
                    `/sw.js?tm-active-check=${Date.now()}`,
                    { cache: 'no-store' }
                  );
                  const activeSource = await controllerResponse.text();
                  return activeSource.match(/const CACHE = ['"]([^'"]+)['"]/)?.[1];
                } catch {
                  return undefined;
                }
              })())
            : undefined;

          if (liveVersion && liveVersion !== controllerVersion) {
            await registration.update();
            reloadWhenUpdated();
          }
        } catch {
          // Offline: keep the installed app usable.
        }
      };

      void checkForNewAppVersion();
      window.setInterval(() => void checkForNewAppVersion(), 10 * 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkForNewAppVersion();
      });
    } catch (error) {
      console.error('Service worker registration failed:', error);
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
      <AppToaster />
    </AppErrorBoundary>
  </StrictMode>
);
