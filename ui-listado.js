/**
 * Vista 2: Listado general con filtros combinados por estado, categoría, clasificación GER, visitador y búsqueda.
 */

import { CONFIG } from './config.js';
import { state, isAdmin, can, getVisitsCountByPersona } from './state.js';
import {
  escapeHtml,
  normalizeText,
  getEstadoClass,
  getClasificacionesGer,
  formatGerLabel,
  getGerClass,
  splitVisitadores
} from './utils.js';

export function renderListado(onSelectPersona, onOpenNewPersona) {
  const container = document.getElementById('view-listado');
  if (!container) return;

  const f = state.listadoFiltros;
  const showContact = can('verContacto');
  const clasificacionesGer = getClasificacionesGer();

  const visitadorSet = new Set(state.visitadores.map(v => v.nombre));
  state.personas.forEach(p => splitVisitadores(p.visitador).forEach(v => visitadorSet.add(v)));
  const allVisitadores = Array.from(visitadorSet).sort((a, b) => a.localeCompare(b, 'es'));

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Listado de Personas</h2>
        <p class="muted" id="listado-count-label"></p>
      </div>
      ${can('editarPersonas') ? '<button type="button" id="btn-listado-nueva" class="btn btn-primary">+ Nueva persona</button>' : ''}
    </div>

    <div class="card filters-card">
      <div class="filters-grid">
        <div class="field">
          <label for="filtro-texto">Buscar en listado</label>
          <input id="filtro-texto" type="search"
            placeholder="${showContact ? 'Nombre, dirección o celular...' : 'Nombre o visitador...'}"
            value="${escapeHtml(f.texto)}">
        </div>

        <div class="field">
          <label for="filtro-estado">Estado de visita</label>
          <select id="filtro-estado">
            <option value="TODOS" ${f.estado === 'TODOS' ? 'selected' : ''}>Todos los estados</option>
            ${CONFIG.ESTADOS_VISITA.map(est => `
              <option value="${escapeHtml(est)}" ${f.estado === est ? 'selected' : ''}>${escapeHtml(est)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="filtro-ger">Clasificación GER</label>
          <select id="filtro-ger">
            <option value="TODOS" ${f.clasificacionGer === 'TODOS' ? 'selected' : ''}>Todas las clasificaciones</option>
            <option value="SIN_CLASIFICAR" ${f.clasificacionGer === 'SIN_CLASIFICAR' ? 'selected' : ''}>Sin clasificar</option>
            ${clasificacionesGer.map(cg => `
              <option value="${escapeHtml(cg)}" ${f.clasificacionGer === cg ? 'selected' : ''}>${escapeHtml(cg)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="filtro-categoria">Categoría</label>
          <select id="filtro-categoria">
            <option value="TODAS" ${f.categoria === 'TODAS' ? 'selected' : ''}>Todas</option>
            ${CONFIG.CATEGORIAS.map(cat => `
              <option value="${escapeHtml(cat)}" ${f.categoria === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="filtro-visitador">Visitador</label>
          <select id="filtro-visitador">
            <option value="TODOS" ${f.visitador === 'TODOS' ? 'selected' : ''}>Todos</option>
            <option value="SIN_ASIGNAR" ${f.visitador === 'SIN_ASIGNAR' ? 'selected' : ''}>Sin visitador asignado</option>
            ${allVisitadores.map(v => `
              <option value="${escapeHtml(v)}" ${f.visitador === v ? 'selected' : ''}>${escapeHtml(v)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <div class="filters-footer">
        ${isAdmin() ? `
          <label class="checkbox-inline">
            <input type="checkbox" id="filtro-solo-activos" ${f.soloActivos ? 'checked' : ''}>
            Ocultar registros archivados
          </label>
        ` : '<span></span>'}
        <button type="button" id="btn-limpiar-filtros" class="btn btn-ghost btn-sm">Limpiar filtros</button>
      </div>
    </div>

    <div id="listado-items" class="person-list"></div>
  `;

  const paintList = () => {
    const q = normalizeText(f.texto);
    const filtradas = state.personas.filter(p => {
      if (f.soloActivos && !p.activo) return false;
      if (f.estado !== 'TODOS' && p.estadoVisita !== f.estado) return false;
      if (f.categoria !== 'TODAS' && p.categoria !== f.categoria) return false;

      if (f.clasificacionGer === 'SIN_CLASIFICAR') {
        if (p.clasificacionGer) return false;
      } else if (f.clasificacionGer !== 'TODOS') {
        if (p.clasificacionGer !== f.clasificacionGer) return false;
      }

      if (f.visitador === 'SIN_ASIGNAR') {
        if (p.visitador) return false;
      } else if (f.visitador !== 'TODOS') {
        const list = splitVisitadores(p.visitador);
        if (!list.includes(f.visitador)) return false;
      }

      if (q) {
        const haystack = normalizeText(`${p.nombre} ${p.direccion} ${p.celular} ${p.visitador} ${p.clasificacionGer || ''}`);
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const countLabel = document.getElementById('listado-count-label');
    if (countLabel) {
      countLabel.textContent = `Mostrando ${filtradas.length} de ${state.personas.length} registros`;
    }

    const listEl = document.getElementById('listado-items');
    if (!listEl) return;

    if (filtradas.length === 0) {
      listEl.innerHTML = '<div class="card empty-state">No hay personas que coincidan con los filtros seleccionados.</div>';
      return;
    }

    listEl.innerHTML = filtradas.map(p => `
      <button type="button" class="person-card ${p.activo ? '' : 'person-inactive'}" data-id="${p.id}">
        <div class="person-card-top">
          <div>
            <strong class="person-name">${escapeHtml(p.nombre)}</strong>
            <div class="person-meta">
              <span class="tag-cat">${escapeHtml(p.categoria)}</span>
              <span class="ger-pill ${getGerClass(p.clasificacionGer)}">${escapeHtml(formatGerLabel(p.clasificacionGer))}</span>
              ${(() => { const vc = getVisitsCountByPersona(p.id); return vc > 0 ? `<span class="tag-visits">${vc} ${vc === 1 ? 'visita' : 'visitas'}</span>` : ''; })()}
              ${!p.activo ? '<span class="tag-archived">Archivado</span>' : ''}
              ${p.visitador ? `<span>· Visitador: <strong>${escapeHtml(p.visitador)}</strong></span>` : ''}
            </div>
          </div>
          <span class="badge ${getEstadoClass(p.estadoVisita)}">${escapeHtml(p.estadoVisita)}</span>
        </div>
        ${showContact ? `
          <div class="person-card-bottom">
            <span>${p.direccion ? escapeHtml(p.direccion) : '<em class="muted">Sin dirección</em>'}</span>
            <span>${p.celular ? escapeHtml(p.celular) : '<em class="muted">Sin celular</em>'}</span>
          </div>
        ` : ''}
      </button>
    `).join('');

    listEl.querySelectorAll('.person-card').forEach(card => {
      card.addEventListener('click', () => onSelectPersona(Number(card.dataset.id)));
    });
  };

  paintList();

  document.getElementById('filtro-texto')?.addEventListener('input', (e) => {
    f.texto = e.target.value;
    paintList();
  });
  document.getElementById('filtro-estado')?.addEventListener('change', (e) => {
    f.estado = e.target.value;
    paintList();
  });
  document.getElementById('filtro-ger')?.addEventListener('change', (e) => {
    f.clasificacionGer = e.target.value;
    paintList();
  });
  document.getElementById('filtro-categoria')?.addEventListener('change', (e) => {
    f.categoria = e.target.value;
    paintList();
  });
  document.getElementById('filtro-visitador')?.addEventListener('change', (e) => {
    f.visitador = e.target.value;
    paintList();
  });
  document.getElementById('filtro-solo-activos')?.addEventListener('change', (e) => {
    f.soloActivos = e.target.checked;
    paintList();
  });
  document.getElementById('btn-limpiar-filtros')?.addEventListener('click', () => {
    f.texto = '';
    f.estado = 'TODOS';
    f.categoria = 'TODAS';
    f.clasificacionGer = 'TODOS';
    f.visitador = 'TODOS';
    f.soloActivos = true;
    renderListado(onSelectPersona, onOpenNewPersona);
  });
  document.getElementById('btn-listado-nueva')?.addEventListener('click', () => onOpenNewPersona());
}
