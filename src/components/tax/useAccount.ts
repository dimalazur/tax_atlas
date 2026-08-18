"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { generateAccountKey, hashAccountKey, normalizeAccountKey } from "@/lib/account";

const STORAGE_KEY = "taxatlas.account-key";

/** every component and every tab reads the one key this browser holds */
const listeners = new Set<() => void>();

const readKey = () => normalizeAccountKey(window.localStorage.getItem(STORAGE_KEY) ?? "");

const noKeyOnServer = () => "";

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeKey(key: string) {
  if (key) window.localStorage.setItem(STORAGE_KEY, key);
  else window.localStorage.removeItem(STORAGE_KEY);
  for (const listener of listeners) listener();
}

export interface Account {
  /** the key this device holds, or "" when it holds none */
  key: string;
  /** the only form the server sees, or "" until the key has been hashed */
  keyHash: string;
  /** false while the key is still being hashed */
  ready: boolean;
  /** the hash of this device's key, creating one if there isn't one yet */
  ensure: () => Promise<string>;
  /** adopt a key carried from another device; false when it is not a key */
  attach: (input: string) => Promise<boolean>;
  /** drop the key from this device, leaving everything saved under it untouched */
  forget: () => void;
}

/** the account key kept in this browser, and the hash every Convex call presents */
export function useAccount(): Account {
  const key = useSyncExternalStore(subscribe, readKey, noKeyOnServer);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const keyHash = key ? (hashes[key] ?? "") : "";

  useEffect(() => {
    if (!key || hashes[key]) return;
    let cancelled = false;
    hashAccountKey(key).then((hash) => {
      if (!cancelled) setHashes((prev) => ({ ...prev, [key]: hash }));
    });
    return () => {
      cancelled = true;
    };
  }, [key, hashes]);

  const ensure = useCallback(async () => {
    if (keyHash) return keyHash;
    const fresh = key || generateAccountKey();
    const hash = await hashAccountKey(fresh);
    setHashes((prev) => ({ ...prev, [fresh]: hash }));
    writeKey(fresh);
    return hash;
  }, [key, keyHash]);

  const attach = useCallback(async (input: string) => {
    const normalized = normalizeAccountKey(input);
    if (!normalized) return false;
    const hash = await hashAccountKey(normalized);
    setHashes((prev) => ({ ...prev, [normalized]: hash }));
    writeKey(normalized);
    return true;
  }, []);

  const forget = useCallback(() => writeKey(""), []);

  return { key, keyHash, ready: !key || Boolean(keyHash), ensure, attach, forget };
}
