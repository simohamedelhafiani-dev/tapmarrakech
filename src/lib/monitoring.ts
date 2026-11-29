// Error monitoring with Sentry, loaded through Sentry's official Loader Script
// (https://js.sentry-cdn.com/<public key>.min.js): no npm dependency, nothing is
// loaded until VITE_SENTRY_DSN is set in the Vercel environment.
//
// Privacy: no personal data is sent (sendDefaultPii false, no user, no replay),
// card tokens / referral codes are masked in URLs, query strings and hashes
// (reset links, auth callbacks) are dropped.

type SentryEvent = {
  request?: { url?: string; headers?: Record<string, string>; query_string?: unknown; cookies?: unknown };
  breadcrumbs?: Array<{ data?: Record<string, unknown>; message?: string }>;
  user?: unknown;
  [key: string]: unknown;
};

type SentryGlobal = {
  onLoad: (callback: () => void) => void;
  init: (options: Record<string, unknown>) => void;
  captureException: (error: unknown, context?: Record<string, unknown>) => void;
  forceLoad?: () => void;
};

declare global {
  interface Window { Sentry?: SentryGlobal }
}

const SENSITIVE_SEGMENTS: Array<[RegExp, string]> = [
  [/\/loyalty\/[^/?#]+/g, '/loyalty/:token'],
  [/\/r\/[^/?#]+/g, '/r/:code'],
  [/\/whatsapp\/[^/?#]+/g, '/whatsapp/:id'],
  [/\/(reset-password|auth)\/[^?#]*/g, '/$1/:redacted'],
];

/** Masks tokens in a URL and drops its query string and hash. */
export function scrubUrl(raw: string): string {
  let url = String(raw ?? '');
  const cut = url.search(/[?#]/);
  if (cut >= 0) url = url.slice(0, cut);
  for (const [pattern, replacement] of SENSITIVE_SEGMENTS) url = url.replace(pattern, replacement);
  return url;
}

/** Removes anything that could identify a customer before an event leaves the browser. */
export function scrubEvent<T extends SentryEvent>(event: T): T {
  delete event.user;
  if (event.request) {
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    if (event.request.headers) event.request.headers = { 'User-Agent': event.request.headers['User-Agent'] ?? '' };
  }
  for (const crumb of event.breadcrumbs ?? []) {
    for (const key of ['url', 'from', 'to']) {
      const value = crumb.data?.[key];
      if (typeof value === 'string' && crumb.data) crumb.data[key] = scrubUrl(value);
    }
  }
  return event;
}

function publicKeyFromDsn(dsn: string): string | null {
  try {
    const key = new URL(dsn).username;
    return /^[a-f0-9]{32}$/i.test(key) ? key : null;
  } catch {
    return null;
  }
}

let started = false;

export function initMonitoring(): void {
  if (started || typeof window === 'undefined') return;
  const dsn = String(import.meta.env.VITE_SENTRY_DSN ?? '').trim();
  const publicKey = publicKeyFromDsn(dsn);
  if (!publicKey || !import.meta.env.PROD) return;
  started = true;

  const script = document.createElement('script');
  script.src = `https://js.sentry-cdn.com/${publicKey}.min.js`;
  script.crossOrigin = 'anonymous';
  script.async = true;
  script.onload = () => {
    window.Sentry?.onLoad(() => {
      window.Sentry?.init({
        dsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production',
        release: import.meta.env.VITE_APP_VERSION || undefined,
        sendDefaultPii: false,
        tracesSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        ignoreErrors: ['ResizeObserver loop limit exceeded', 'ResizeObserver loop completed with undelivered notifications'],
        beforeSend: (event: SentryEvent) => scrubEvent(event),
        beforeBreadcrumb: (crumb: { category?: string; data?: Record<string, unknown> }) => {
          // Console breadcrumbs can contain customer data printed while debugging.
          if (crumb.category === 'console') return null;
          for (const key of ['url', 'from', 'to']) {
            const value = crumb.data?.[key];
            if (typeof value === 'string' && crumb.data) crumb.data[key] = scrubUrl(value);
          }
          return crumb;
        },
      });
    });
  };
  document.head.appendChild(script);
}

/** Reports an error caught by the app (no-op while Sentry is not configured). */
export function reportError(error: unknown, context?: Record<string, unknown>): void {
  try {
    window.Sentry?.captureException(error, context ? { extra: context } : undefined);
  } catch {
    /* monitoring must never break the app */
  }
}
