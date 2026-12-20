/**
 * Capa de comunicación con Google Apps Script.
 * Permite acciones públicas (sin auth) y acciones autenticadas.
 */

import { CONFIG } from './config.js';
import { state } from './state.js';

const PUBLIC_ACTIONS = new Set(['publicBootstrap', 'registerRequest']);

export async function apiRequest(action, data = {}, customAuth = null) {
  if (!CONFIG.API_URL || CONFIG.API_URL.includes('PEGAR_AQUI')) {
    throw new Error('Falta configurar API_URL en el archivo js/config.js.');
  }

  const isPublic = PUBLIC_ACTIONS.has(action);
  const auth = customAuth || (state.auth
    ? { usuario: state.auth.usuario, clave: state.auth.clave }
    : null);

  if (!isPublic && !auth) {
    throw new Error('Iniciá sesión para realizar esta acción.');
  }

  let response;
  try {
    response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action,
        auth: isPublic ? null : auth,
        data
      })
    });
  } catch {
    throw new Error('No se pudo conectar con Google Drive. Verificá tu conexión a internet y la URL de Apps Script.');
  }

  if (!response.ok) {
    throw new Error(`Error HTTP ${response.status} al comunicarse con el servidor.`);
  }

  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error('La respuesta de Apps Script no es JSON válido. Revisá que la implementación tenga acceso para "Cualquier persona".');
  }

  if (!json.ok) {
    const err = new Error(json.error || 'Ocurrió un error al procesar la solicitud.');
    err.code = json.code || 'SERVER_ERROR';
    throw err;
  }

  return json;
}
