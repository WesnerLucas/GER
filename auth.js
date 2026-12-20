/**
 * Gestión de acceso público, inicio de sesión, auto-registro y refresco de datos.
 */

import { CONFIG } from './config.js';
import { apiRequest } from './api.js';
import { state, isAuthenticated, setUserProfile, setAppData, resetToPublicState } from './state.js';

export function loadSavedCredentials() {
  const raw = sessionStorage.getItem(CONFIG.STORAGE_KEY) || localStorage.getItem(CONFIG.STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.usuario && parsed?.clave) return parsed;
  } catch {
    // ignorar almacenamiento corrupto
  }
  return null;
}

export function saveCredentials(usuario, clave, remember) {
  const serialized = JSON.stringify({ usuario, clave });
  sessionStorage.setItem(CONFIG.STORAGE_KEY, serialized);
  if (remember) {
    localStorage.setItem(CONFIG.STORAGE_KEY, serialized);
  } else {
    localStorage.removeItem(CONFIG.STORAGE_KEY);
  }
}

export function clearSavedCredentials() {
  sessionStorage.removeItem(CONFIG.STORAGE_KEY);
  localStorage.removeItem(CONFIG.STORAGE_KEY);
}

export async function loadPublicMode() {
  resetToPublicState();
  const res = await apiRequest('publicBootstrap');
  setUserProfile(res.user);
  setAppData(res.data);
  return res.data;
}

export async function login(usuario, clave, remember = false) {
  const res = await apiRequest('login', {}, { usuario: usuario.trim(), clave });
  state.auth = { usuario: res.user.usuario, clave };
  setUserProfile(res.user);
  setAppData(res.data);
  saveCredentials(res.user.usuario, clave, remember);
  return res.user;
}

export async function registerAccount(payload) {
  const res = await apiRequest('registerRequest', payload);
  return res.result;
}

export async function refreshData() {
  if (isAuthenticated()) {
    const res = await apiRequest('bootstrap');
    setUserProfile(res.user);
    setAppData(res.data);
    return res.data;
  }
  return loadPublicMode();
}

export async function logoutToPublic() {
  clearSavedCredentials();
  resetToPublicState();
  await loadPublicMode();
}
