import { CONFIG } from './config.js';

// The adapter is the only module that accesses localStorage.
export const storage = {
  all() {
    const raw = localStorage.getItem(CONFIG.storageKey);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error('Stored reports could not be read.');
    return data;
  },
  save(reports) {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(reports));
    } catch (error) {
      if (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
        throw new Error('Browser storage is full. Remove demo data using Reset or use a smaller photo.');
      throw new Error('Browser storage is unavailable. Check your browser settings.');
    }
  },
  reset() { localStorage.removeItem(CONFIG.storageKey); }
};
