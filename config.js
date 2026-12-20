/**
 * Configuración general de la aplicación.
 * REEMPLAZÁ el valor de API_URL por el enlace de tu Aplicación Web de Google Apps Script.
 */
export const CONFIG = {
  APP_NAME: 'Visitas de Iglesia',
  IGLESIA_SUBTITULO: 'Kilómetro 204 · Grupo de Visitas',
  API_URL: 'https://script.google.com/macros/s/AKfycbw420ofdVtEqWKD5mEeZUOOd9tTFk0C62oDoyOxlIEpKMqMGK1YhSwYDqhOS2hhCApd/exec',
  ESTADOS_VISITA: [
    'A visitar',
    'Visitado',
    'Visita no realizada',
    'Sin visitar'
  ],
  CATEGORIAS: ['Miembro', 'No listado'],
  STORAGE_KEY: 'iglesia_visitas_session_v2'
};
