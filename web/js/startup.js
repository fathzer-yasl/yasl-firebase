import { t } from './i18n.js';

const SLOW_STARTUP_DELAY_MS = 10000;

/**
 * Waits for window.dbReady, telling the user when it is slow or fails.
 * A failed startup is retried when the network comes back.
 * @returns {Promise<boolean>} true if window.db is ready to be used
 */
export async function waitForDatabase() {
  const panel = document.getElementById('startup-error');
  const messageElem = document.getElementById('startup-error-message');
  const detailElem = document.getElementById('startup-error-detail');
  const retry = () => location.reload();

  function show(messageKey, detail) {
    messageElem.textContent = t(messageKey);
    detailElem.textContent = detail;
    panel.style.display = '';
  }

  document.getElementById('startup-retry-btn').addEventListener('click', retry);
  const slowTimer = setTimeout(() => show('startupSlow', ''), SLOW_STARTUP_DELAY_MS);
  try {
    await window.dbReady;
    panel.style.display = 'none';
    return true;
  } catch (error) {
    console.error(error);
    show('startupFailed', error?.message || String(error));
    window.addEventListener('online', retry, { once: true });
    return false;
  } finally {
    clearTimeout(slowTimer);
  }
}
