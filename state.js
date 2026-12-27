/**
 * Estado centralizado en memoria y utilidades de permisos.
 */

const PUBLIC_USER = {
  authenticated: false,
  usuario: 'Visitante',
  nombreCompleto: 'Acceso público',
  rol: 'publico',
  visitadorAsociado: '',
  permisos: {
    verContacto: false,
    verObservaciones: false,
    registrarVisitas: false,
    editarPersonas: false,
    gestionarEquipo: false
  }
};

export const state = {
  auth: null,              // { usuario, clave } solo si inició sesión
  user: { ...PUBLIC_USER, permisos: { ...PUBLIC_USER.permisos } },
  personas: [],
  visitadores: [],
  historial: [],
  usuarios: [],
  syncedAt: '',
  currentView: 'resumen',
  buscadorTab: 'persona',  // 'persona' | 'registros'
  selectedPersonaId: null,
  selectedVisitIds: [],    // IDs de Historial_Visitas seleccionados para exportar (solo admin)
  lastExportResult: null,  // { url, title, count }
  listadoFiltros: {
    texto: '',
    estado: 'TODOS',
    categoria: 'TODAS',
    clasificacionGer: 'TODOS',
    visitador: 'TODOS',
    soloActivos: true
  },
  visitasFiltros: {
    texto: '',
    fechaVisitaDesde: '',
    fechaVisitaHasta: '',
    fechaIngresoDesde: '',
    fechaIngresoHasta: '',
    estado: 'TODOS',
    visitador: 'TODOS',
    clasificacionGer: 'TODOS',
    categoria: 'TODAS',
    registradoPor: 'TODOS'
  }
};

export function isAuthenticated() {
  return Boolean(state.user?.authenticated && state.auth);
}

export function isAdmin() {
  return state.user?.rol === 'admin';
}

export function can(permiso) {
  if (isAdmin()) return true;
  return Boolean(state.user?.permisos?.[permiso]);
}

export function setUserProfile(userObj) {
  if (!userObj) {
    state.user = { ...PUBLIC_USER, permisos: { ...PUBLIC_USER.permisos } };
    return;
  }
  state.user = {
    authenticated: Boolean(userObj.authenticated),
    usuario: userObj.usuario || 'Visitante',
    nombreCompleto: userObj.nombreCompleto || userObj.usuario || 'Acceso público',
    rol: userObj.rol || 'publico',
    visitadorAsociado: userObj.visitadorAsociado || '',
    permisos: {
      verContacto: Boolean(userObj.permisos?.verContacto),
      verObservaciones: Boolean(userObj.permisos?.verObservaciones),
      registrarVisitas: Boolean(userObj.permisos?.registrarVisitas),
      editarPersonas: Boolean(userObj.permisos?.editarPersonas),
      gestionarEquipo: Boolean(userObj.permisos?.gestionarEquipo)
    }
  };
}

export function setAppData(data) {
  state.personas = Array.isArray(data?.personas) ? data.personas : [];
  state.visitadores = Array.isArray(data?.visitadores) ? data.visitadores : [];
  state.historial = Array.isArray(data?.historial) ? data.historial : [];
  state.usuarios = Array.isArray(data?.usuarios) ? data.usuarios : [];
  state.syncedAt = data?.syncedAt || '';

  // Limpiar IDs seleccionados que ya no existan en el historial
  const validSet = new Set(state.historial.map(h => Number(h.idHistorial)));
  state.selectedVisitIds = state.selectedVisitIds.filter(id => validSet.has(Number(id)));
}

export function resetToPublicState() {
  state.auth = null;
  setUserProfile(null);
  state.usuarios = [];
  state.selectedVisitIds = [];
  state.lastExportResult = null;
  state.listadoFiltros.soloActivos = true;
}

export function getPersonaById(id) {
  return state.personas.find(p => Number(p.id) === Number(id)) || null;
}

export function getHistorialByPersona(idPersona) {
  return state.historial.filter(h => Number(h.idPersona) === Number(idPersona));
}

export function getVisitsCountByPersona(idPersona) {
  let count = 0;
  for (let i = 0; i < state.historial.length; i++) {
    if (Number(state.historial[i].idPersona) === Number(idPersona)) count++;
  }
  return count;
}

export function getPendingUsersCount() {
  return state.usuarios.filter(u => u.estadoCuenta === 'PENDIENTE').length;
}
