import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'kelyani-chunk-reload';

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(RELOAD_KEY) === '1';
  } catch {
    return true;
  }
}

function writeFlag(value: boolean) {
  try {
    if (value) sessionStorage.setItem(RELOAD_KEY, '1');
    else sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    // Stockage indisponible (navigation privée) : on ne recharge pas en boucle.
  }
}

/**
 * Charge une page à la demande. Après un déploiement, un ancien onglet peut
 * demander un fichier qui n'existe plus : on recharge alors la page une seule fois.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load()
      .then((module) => {
        writeFlag(false);
        return module;
      })
      .catch((error: unknown) => {
        if (!readFlag()) {
          writeFlag(true);
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
        throw error;
      }),
  );
}
