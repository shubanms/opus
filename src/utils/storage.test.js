import { describe, it, expect, afterEach } from 'vitest';
import {
  requestPersistence,
  PERSIST_GRANTED,
  PERSIST_BEST_EFFORT,
  PERSIST_UNSUPPORTED,
} from './storage.js';

// The node test env has no `navigator.storage`; each test installs a stub.
const realNavigator = globalThis.navigator;

function stubStorage(storage) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { storage },
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, 'navigator', {
    value: realNavigator,
    configurable: true,
    writable: true,
  });
});

describe('requestPersistence', () => {
  it('is unsupported when persist() is missing', async () => {
    stubStorage({ persisted: async () => false });
    expect(await requestPersistence()).toBe(PERSIST_UNSUPPORTED);
  });

  it('short-circuits without re-requesting when already granted', async () => {
    let asked = 0;
    stubStorage({
      persisted: async () => true,
      persist: async () => { asked += 1; return true; },
    });
    expect(await requestPersistence()).toBe(PERSIST_GRANTED);
    expect(asked).toBe(0);
  });

  it('requests and reports the grant', async () => {
    stubStorage({ persisted: async () => false, persist: async () => true });
    expect(await requestPersistence()).toBe(PERSIST_GRANTED);
  });

  it('reports best-effort when the request is denied', async () => {
    stubStorage({ persisted: async () => false, persist: async () => false });
    expect(await requestPersistence()).toBe(PERSIST_BEST_EFFORT);
  });

  it('never throws when the request rejects', async () => {
    stubStorage({
      persisted: async () => false,
      persist: async () => { throw new Error('nope'); },
    });
    expect(await requestPersistence()).toBe(PERSIST_UNSUPPORTED);
  });
});
