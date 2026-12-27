/**
 * Vista 1: Resumen estadístico interactivo (Estados de visita y Clasificación GER).
 */

import { CONFIG } from './config.js';
import { state, isAdmin, isAuthenticated, can, getPendingUsersCount } from './state.js';
import {
  escapeHtml,
  getEstadoClass,
  getClasificacionesGer,
  getGerClass,
  splitVisitadores
} from './utils.js';

export function renderResumen(onNavigateToFilter, onOpenAuthModal, onGoToEquipo) {
  const container = document.getElementById('view-resumen');
  if (!container) return;

  const listadas = state.personas.filter(p => p.activo);
  const total = listadas.length;
  const miembros = listadas.filter(p => p.categoria === 'Miembro').length;
  const noListados = listadas.filter(p => p.categoria === 'No listado').length;
  const archivados = state.personas.length - total;
  const pendingUsers = isAdmin() ? getPendingUsersCount() : 0;

  const countsByEstado = {};
  CONFIG.ESTADOS_VISITA.forEach(e => { countsByEstado[e] = 0; });
  listadas.forEach(p => {
    countsByEstado[p.estadoVisita] = (countsByEstado[p.estadoVisita] || 0) + 1;
  });

  // Conteo por Clasificación GER
  const clasificacionesGer = getClasificacionesGer();
  const countsByGer = {};
  clasificacionesGer.forEach(c => { countsByGer[c] = 0; });
  let sinClasificarGer = 0;
  listadas.forEach(p => {
    const cg = String(p.clasificacionGer || '').trim();
    if (cg && countsByGer[cg] !== undefined) {
      countsByGer[cg]++;
    } else {
      sinClasificarGer++;
    }
  });

  const conCelular = listadas.filter(p => p.celular).length;
  const conDireccion = listadas.filter(p => p.direccion).length;
  const conCorreo = listadas.filter(p => p.correo).length;

  const visitadorMap = {};
  listadas.forEach(p => {
    if (p.estadoVisita !== 'Visitado') return;
    splitVisitadores(p.visitador).forEach(v => {
      visitadorMap[v] = (visitadorMap[v] || 0) + 1;
    });
  });
  const topVisitadores = Object.entries(visitadorMap).sort((a, b) => b[1] - a[1]);

  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Resumen General</h2>
        <p class="muted">Última sincronización: ${escapeHtml(state.syncedAt || '—')}</p>
      </div>
    </div>

    ${pendingUsers > 0 ? `
      <div class="alert-banner alert-warn">
        <div>
          <strong>Tenés ${pendingUsers} ${pendingUsers === 1 ? 'solicitud de usuario pendiente' : 'solicitudes de usuarios pendientes'} de aprobación.</strong>
          <p class="small" style="margin:0.15rem 0 0;">Revisalas en la pestaña Equipo para asignar permisos y aprobarlas.</p>
        </div>
        <button type="button" id="btn-banner-equipo" class="btn btn-primary btn-sm">Revisar ahora</button>
      </div>
    ` : ''}

    ${!isAuthenticated() ? `
      <div class="alert-banner alert-info">
        <div>
          <strong>Modo consulta pública</strong>
          <p class="small" style="margin:0.15rem 0 0;">Podés consultar estados de visita, clasificación GER y visitadores. Los teléfonos, direcciones, fechas y observaciones están protegidos.</p>
        </div>
        <button type="button" id="btn-banner-login" class="btn btn-primary btn-sm">Ingresar / Registrarme</button>
      </div>
    ` : ''}

    <div class="stats-grid">
      <button type="button" class="stat-card stat-clickable" data-filter-estado="TODOS">
        <span class="stat-label">Personas listadas</span>
        <strong class="stat-value">${total}</strong>
        <span class="stat-sub">${miembros} miembros · ${noListados} no listados${isAdmin() && archivados ? ` · ${archivados} arch.` : ''}</span>
      </button>

      ${CONFIG.ESTADOS_VISITA.map(estado => {
        const cant = countsByEstado[estado] || 0;
        const p = pct(cant);
        return `
          <button type="button" class="stat-card stat-clickable" data-filter-estado="${escapeHtml(estado)}">
            <span class="badge ${getEstadoClass(estado)}">${escapeHtml(estado)}</span>
            <strong class="stat-value">${cant}</strong>
            <div class="progress-bar"><div class="progress-fill ${getEstadoClass(estado)}" style="width:${p}%"></div></div>
            <span class="stat-sub">${p}% del total · Tocar para ver</span>
          </button>
        `;
      }).join('')}
    </div>

    <div class="card">
      <h3>Clasificación GER (ACMS)</h3>
      <div class="metric-list">
        ${clasificacionesGer.map(cat => {
          const cant = countsByGer[cat] || 0;
          return `
            <button type="button" class="metric-row metric-row-btn" data-filter-ger="${escapeHtml(cat)}">
              <span class="ger-pill ${getGerClass(cat)}">${escapeHtml(cat)}</span>
              <strong>${cant} (${pct(cant)}%)</strong>
            </button>
          `;
        }).join('')}
        <button type="button" class="metric-row metric-row-btn" data-filter-ger="SIN_CLASIFICAR">
          <span class="ger-pill ger-sinclasificar">Sin clasificar</span>
          <strong>${sinClasificarGer} (${pct(sinClasificarGer)}%)</strong>
        </button>
      </div>
    </div>

    <div class="two-col-grid">
      ${can('verContacto') ? `
        <div class="card">
          <h3>Datos de contacto registrados</h3>
          <div class="metric-list">
            <div class="metric-row">
              <span>Con dirección</span>
              <strong>${conDireccion} / ${total} (${pct(conDireccion)}%)</strong>
            </div>
            <div class="metric-row">
              <span>Con celular</span>
              <strong>${conCelular} / ${total} (${pct(conCelular)}%)</strong>
            </div>
            <div class="metric-row">
              <span>Con correo electrónico</span>
              <strong>${conCorreo} / ${total} (${pct(conCorreo)}%)</strong>
            </div>
            <div class="metric-row">
              <span>Sin celular cargado</span>
              <strong class="text-warn">${total - conCelular}</strong>
            </div>
          </div>
        </div>
      ` : `
        <div class="card">
          <h3>¿Sos parte del equipo de visitas?</h3>
          <p class="muted">Creá tu propia cuenta de visitador y, una vez que el secretario la apruebe, vas a poder acceder a los datos de contacto y registrar tus visitas directamente desde el celular.</p>
          <button type="button" id="btn-card-register" class="btn btn-secondary">Solicitar cuenta de visitador</button>
        </div>
      `}

      <div class="card">
        <h3>Personas visitadas por visitador</h3>
        ${topVisitadores.length === 0
          ? '<p class="muted">Todavía no hay visitas marcadas como "Visitado" con visitador asignado.</p>'
          : `<div class="metric-list">
              ${topVisitadores.map(([nombre, cant]) => `
                <button type="button" class="metric-row metric-row-btn" data-filter-visitador="${escapeHtml(nombre)}">
                  <span>${escapeHtml(nombre)}</span>
                  <strong>${cant} ${cant === 1 ? 'persona' : 'personas'}</strong>
                </button>
              `).join('')}
            </div>`
        }
      </div>
    </div>
  `;

  document.getElementById('btn-banner-login')?.addEventListener('click', () => onOpenAuthModal('login'));
  document.getElementById('btn-card-register')?.addEventListener('click', () => onOpenAuthModal('register'));
  document.getElementById('btn-banner-equipo')?.addEventListener('click', () => onGoToEquipo());

  container.querySelectorAll('[data-filter-estado]').forEach(btn => {
    btn.addEventListener('click', () => {
      onNavigateToFilter({
        estado: btn.dataset.filterEstado,
        visitador: 'TODOS',
        clasificacionGer: 'TODOS'
      });
    });
  });

  container.querySelectorAll('[data-filter-ger]').forEach(btn => {
    btn.addEventListener('click', () => {
      onNavigateToFilter({
        estado: 'TODOS',
        visitador: 'TODOS',
        clasificacionGer: btn.dataset.filterGer
      });
    });
  });

  container.querySelectorAll('[data-filter-visitador]').forEach(btn => {
    btn.addEventListener('click', () => {
      onNavigateToFilter({
        estado: 'Visitado',
        visitador: btn.dataset.filterVisitador,
        clasificacionGer: 'TODOS'
      });
    });
  });
}
