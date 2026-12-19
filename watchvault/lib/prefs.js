'use client';

// Your own settings that don't need a column each: menu layout, dismissed Vault Doctor findings, and so on.
// Saved on your profile (profiles.prefs, added by upgrade_v6.sql) so they follow you to every device.
// Before that upgrade is run they live in this browser, and the app works the same.

import { saveProfile, useProfile } from './store';

const LOCAL = 'wv:prefs';
const readLocal = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) || '{}');
  } catch {
    return {};
  }
};
const writeLocal = (p) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(p));
  } catch {
    /* storage blocked: the setting lasts until reload */
  }
};

export function prefsOf(profile) {
  return { ...readLocal(), ...(profile?.prefs || {}) };
}
export function usePrefs() {
  return prefsOf(useProfile());
}

let noColumn = false;
/** Merge `patch` into your prefs. */
export async function savePrefs(profile, patch) {
  const next = { ...prefsOf(profile), ...patch };
  writeLocal(next);
  if (noColumn) return next;
  try {
    await saveProfile({ prefs: next });
  } catch (e) {
    if (/prefs|column|schema cache/i.test(e.message)) noColumn = true;
    else throw e;
  }
  return next;
}

/** Private to this device: never sent anywhere (e.g. what you pay for each service). */
export function devicePref(key, fallback) {
  try {
    const v = localStorage.getItem(`wv:device:${key}`);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
export function setDevicePref(key, value) {
  try {
    localStorage.setItem(`wv:device:${key}`, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
