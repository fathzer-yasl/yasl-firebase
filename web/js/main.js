import { setupAuth } from './auth.js';
import { setupLists } from './lists.js';
import { setupItems } from './items.js';
import { setupSettings } from './settings.js';
import { AppState } from './app-state.js';
import { applyStaticStrings } from './i18n.js';
import { waitForDatabase } from './startup.js';

// Register the service worker (PWA installability + asset caching)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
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

