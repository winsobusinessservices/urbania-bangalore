import { useState, useEffect } from "react";

/**
 * Drop-in replacement for useState that persists the value to localStorage.
 * On first load it reads from localStorage; falls back to `defaultValue` if
 * nothing is stored yet. Every time the state changes the new value is written
 * back automatically.
 *
 * @param {string} key          localStorage key
 * @param {*}      defaultValue Used when no persisted value exists
 */
export function useLocalStorage(key, defaultValue) {
  const [state, setState] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // storage quota exceeded or private-browsing restriction — fail silently
    }
  }, [key, state]);

  return [state, setState];
}
