import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { askUpgrade } from './upgrade';

// EXPO_PUBLIC_API_URL is inlined at build time (see eas.json and .env.development).
// The web build is served from the same domain as the API, so it falls back to its own origin.
const configured = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || '';
export const API_URL = (
  configured ||
  (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000')
).replace(/\/$/, '');

// The public website (privacy policy, terms, safety guide). On the web app it is the same domain without "app.".
export const SITE_URL = (
  process.env.EXPO_PUBLIC_SITE_URL ||
  (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin.replace('//app.', '//') : API_URL.replace('//app.', '//'))
).replace(/\/$/, '');

const KEY = 'pm_token';
const store =
  Platform.OS === 'web'
    ? {
        get: async () => { try { return localStorage.getItem(KEY); } catch { return null; } },
        set: async (v) => { try { localStorage.setItem(KEY, v); } catch {} },
        del: async () => { try { localStorage.removeItem(KEY); } catch {} },
      }
    : {
        get: () => SecureStore.getItemAsync(KEY),
        set: (v) => SecureStore.setItemAsync(KEY, v),
        del: () => SecureStore.deleteItemAsync(KEY),
      };

let token = null;
let onUnauthorized = () => {};

export const loadToken = async () => (token = await store.get());
export const saveToken = async (t) => { token = t; await store.set(t); };
export const clearToken = async () => { token = null; await store.del(); };
export const getToken = () => token;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export class ApiError extends Error {
  constructor(status, message, upgrade) {
    super(message);
    this.status = status;
    this.upgrade = upgrade || null;
  }
}

async function handle(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const message = data.error || 'Something went wrong. Please try again.';
    if (res.status === 402) askUpgrade(data.upgrade, message);
    throw new ApiError(res.status, message, data.upgrade);
  }
  return data;
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach Perfect Matchup. Check your connection.');
  }
  return handle(res);
}

/** Upload an asset from expo-image-picker as multipart form data. */
export async function upload(path, field, asset) {
  const form = new FormData();
  let doFetch = fetch;
  if (Platform.OS === 'web') {
    const blob = asset.file || (await (await fetch(asset.uri)).blob());
    form.append(field, blob, asset.fileName || 'photo.jpg');
  } else {
    const { File } = require('expo-file-system');
    form.append(field, new File(asset.uri));
    doFetch = require('expo/fetch').fetch;
  }
  let res;
  try {
    res = await doFetch(`${API_URL}/api${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  } catch {
    throw new ApiError(0, 'Upload failed. Check your connection.');
  }
  return handle(res);
}
