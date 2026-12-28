import { setupAuth } from './auth.js';
import { setupLists } from './lists.js';
import { setupItems } from './items.js';
import { setupSettings } from './settings.js';
import { AppState } from './app-state.js';
import { applyStaticStrings } from './i18n.js';
import { waitForDatabase } from './startup.js';

// Register the service worker (PWA installability + asset caching), except in development
// where its cache would serve stale files: remove the one a previous run may have installed
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
  } else {
    navigator.serviceWorker.getRegistrations().then(all => all.forEach(r => r.unregister()));
  }
}

document.addEventListener('DOMContentLoaded', async () => {

  applyStaticStrings();

  const appState = new AppState();

  // Settings do not need the database: they must work even if it fails to load
  setupSettings(appState);

  if (!await waitForDatabase()) return;
  setupAuth(appState); // Pass appState here
  setupLists(appState);
  setupItems(appState);
});

