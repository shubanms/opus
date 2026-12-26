// Storage persistence.
//
// IndexedDB is "best-effort" by default: under storage pressure a browser may
// evict the whole origin. OPUS has no backend, so eviction means total,
// unrecoverable loss of the user's training history. `navigator.storage.persist()`
// opts the origin out of automatic eviction.
//
// Browsers grant it far more readily to installed PWAs and to origins with real
// engagement, so we ask on every startup.
// The request never prompts on Chrome/Android — it is granted or denied silently.

/** What `requestPersistence()` can report. */
export const PERSIST_UNSUPPORTED = 'unsupported';
export const PERSIST_GRANTED = 'persisted';
export const PERSIST_BEST_EFFORT = 'best-effort';

/**
 * Ask the browser to make this origin's storage persistent. Safe to call
 * repeatedly — returns early if it's already granted. Never throws.
 */
export async function requestPersistence() {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return PERSIST_UNSUPPORTED;
  }
  try {
    if (await navigator.storage.persisted()) return PERSIST_GRANTED;
    return (await navigator.storage.persist()) ? PERSIST_GRANTED : PERSIST_BEST_EFFORT;
  } catch {
    return PERSIST_UNSUPPORTED;
  }
}
