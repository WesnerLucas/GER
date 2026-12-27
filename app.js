/**
 * Punto de entrada principal:
 * - Abre directo en modo acceso libre (sin contraseña, ocultando información sensible).
 * - Si hay una sesión guardada, intenta restaurarla automáticamente.
 * - Coordina navegación, permisos y modales.
 */

import { CONFIG } from './config.js';
import { state, isAdmin, isAuthenticated, can, getPendingUsersCount } from './state.js';
import { login, loadPublicMode, logoutToPublic, refreshData, loadSavedCredentials, clearSavedCredentials } from './auth.js';
import { renderResumen } from './ui-resumen.js';
import { renderListado } from './ui-listado.js';
import { renderBuscador } from './ui-buscador.js';
import { openPersonaModal } from './ui-persona.js';
import { openAuthModal } from './ui-auth-modal.js';
import { renderConfig } from './ui-config.js';
import { formatRoleLabel, getMonthRangeIso, extractIsoFromDisplayDate, showToast, setLoading } from './utils.js';

function updateChrome() {
  const authed = isAuthenticated();
  const admin = isAdmin();
  const pending = admin ? getPendingUsersCount() : 0;

  const pill = document.getElementById('user-pill');
  if (pill) {
    pill.textContent = authed
      ? `${state.user.nombreCompleto || state.user.usuario} · ${formatRoleLabel(state.user.rol)}`
      : 'Acceso público · Solo lectura';
  }

  document.getElementById('btn-open-auth')?.classList.toggle('hidden', authed);
  document.getElementById('btn-logout')?.classList.toggle('hidden', !authed);
  document.getElementById('btn-header-nueva')?.classList.toggle('hidden', !can('editarPersonas'));

  document.querySelectorAll('.admin-only').forEach(el => {
    el.classList.toggle('hidden', !admin);
  });

  // Badge de solicitudes pendientes en el botón Equipo
  document.querySelectorAll('.js-pending-badge').forEach(badge => {
    badge.textContent = pending > 0 ? String(pending) : '';
    badge.classList.toggle('hidden', pending === 0);
  });
}

function navigateTo(viewName) {
  if (viewName === 'config' && !isAdmin()) {
    viewName = 'resumen';
  }
  state.currentView = viewName;

  document.querySelectorAll('.app-view').forEach(v => {
    v.classList.toggle('hidden', v.id !== `view-${viewName}`);
  });

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === viewName);
  });

  renderCurrentView();
}

function openAuth(tab = 'login') {
  openAuthModal(tab, () => {
    updateChrome();
    renderCurrentView();
  });
}

function renderCurrentView() {
  updateChrome();

  switch (state.currentView) {
    case 'resumen':
      renderResumen(
        (filtros) => {
          state.listadoFiltros.estado = filtros.estado || 'TODOS';
          state.listadoFiltros.visitador = filtros.visitador || 'TODOS';
          state.listadoFiltros.clasificacionGer = filtros.clasificacionGer || 'TODOS';
          state.listadoFiltros.texto = '';
          navigateTo('listado');
        },
        (tab) => openAuth(tab),
        () => navigateTo('config')
      );
      break;

    case 'listado':
      renderListado(
        (personaId) => {
          state.selectedPersonaId = personaId;
          state.buscadorTab = 'persona';
          navigateTo('buscador');
        },
        () => openPersonaModal(null, () => {
          state.buscadorTab = 'persona';
          navigateTo('buscador');
        })
      );
      break;

    case 'buscador':
      renderBuscador(
        (persona) => openPersonaModal(persona, () => renderCurrentView()),
        () => renderCurrentView(),
        (tab) => openAuth(tab)
      );
      break;

    case 'config':
      renderConfig(
        () => renderCurrentView(),
        (mode) => {
          state.buscadorTab = 'registros';
          state.visitasFiltros.texto = '';
          state.visitasFiltros.fechaIngresoDesde = '';
          state.visitasFiltros.fechaIngresoHasta = '';
          state.visitasFiltros.estado = 'TODOS';
          state.visitasFiltros.visitador = 'TODOS';
          state.visitasFiltros.clasificacionGer = 'TODOS';
          state.visitasFiltros.categoria = 'TODAS';
          state.visitasFiltros.registradoPor = 'TODOS';

          if (mode === 'thisMonth') {
            const r = getMonthRangeIso(0);
            state.visitasFiltros.fechaVisitaDesde = r.start;
            state.visitasFiltros.fechaVisitaHasta = r.end;
            state.selectedVisitIds = state.historial
              .filter(h => {
                const iso = h.fechaVisitaIso || extractIsoFromDisplayDate(h.fecha);
                return iso && iso >= r.start && iso <= r.end;
              })
              .map(h => Number(h.idHistorial));
          } else {
            state.visitasFiltros.fechaVisitaDesde = '';
            state.visitasFiltros.fechaVisitaHasta = '';
          }
          navigateTo('buscador');
        }
      );
      break;
  }
}

function initEvents() {
  document.querySelectorAll('.js-app-title').forEach(el => { el.textContent = CONFIG.APP_NAME; });
  document.querySelectorAll('.js-app-subtitle').forEach(el => { el.textContent = CONFIG.IGLESIA_SUBTITULO; });

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  document.getElementById('btn-open-auth')?.addEventListener('click', () => openAuth('login'));

  document.getElementById('btn-header-nueva')?.addEventListener('click', () => {
    openPersonaModal(null, () => navigateTo('buscador'));
  });

  document.getElementById('btn-sync')?.addEventListener('click', async () => {
    setLoading(true, 'Actualizando datos desde Drive...');
    try {
      await refreshData();
      renderCurrentView();
      showToast('Datos actualizados.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    setLoading(true, 'Volviendo a modo público...');
    try {
      await logoutToPublic();
      navigateTo('resumen');
      showToast('Sesión cerrada.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') {
      e.target.classList.add('hidden');
    }
  });
}

async function bootApp() {
  const saved = loadSavedCredentials();
  setLoading(true, saved ? 'Restaurando sesión...' : 'Cargando datos...');

  try {
    if (saved) {
      try {
        await login(saved.usuario, saved.clave, Boolean(localStorage.getItem(CONFIG.STORAGE_KEY)));
      } catch {
        clearSavedCredentials();
        await loadPublicMode();
      }
    } else {
      await loadPublicMode();
    }
    navigateTo('resumen');
  } catch (err) {
    updateChrome();
    const resumen = document.getElementById('view-resumen');
    if (resumen) {
      resumen.innerHTML = `
        <div class="card">
          <h3>No se pudo conectar con Google Drive</h3>
          <p class="error-box">${err.message}</p>
          <p class="muted small">Revisá que pegaste tu URL <code>/exec</code> de Apps Script en <code>js/config.js</code> y que la implementación tiene acceso para <strong>Cualquier persona</strong>.</p>
        </div>
      `;
    }
  } finally {
    setLoading(false);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initEvents();
  bootApp();
});
