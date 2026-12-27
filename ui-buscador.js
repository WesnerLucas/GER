/**
 * Vista 3:
 * - Pestaña 1 ("Por persona"): buscador por nombre, ficha, carga de múltiples visitas e historial individual.
 * - Pestaña 2 ("Registro de visitas e informes"): buscador multi-criterio (fecha de visita, fecha de ingreso al sistema,
 *   nombre, estado, visitador, GER, categoría, registrado por) + selección y exportación a Hoja de Cálculo para admin.
 */

import { CONFIG } from './config.js';
import {
  state,
  isAdmin,
  can,
  getPersonaById,
  getHistorialByPersona,
  getVisitsCountByPersona,
  setAppData
} from './state.js';
import { apiRequest } from './api.js';
import {
  escapeHtml,
  normalizeText,
  formatIsoDate,
  extractIsoFromDisplayDate,
  calculateAge,
  getTodayIso,
  getMonthRangeIso,
  getLastDaysRangeIso,
  downloadCsv,
  splitVisitadores,
  getEstadoClass,
  getClasificacionesGer,
  formatGerLabel,
  getGerClass,
  buildWhatsAppUrl,
  buildTelUrl,
  showToast,
  setLoading
} from './utils.js';

export function renderBuscador(onEditPersona, onDataChanged, onOpenAuthModal) {
  const container = document.getElementById('view-buscador');
  if (!container) return;

  const activeTab = state.buscadorTab === 'registros' ? 'registros' : 'persona';
  const totalHistorial = state.historial.length;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Buscador y Registro de Visitas</h2>
        <p class="muted">Cargá múltiples visitas por persona o filtrá el historial completo para armar informes mensuales.</p>
      </div>
    </div>

    <div class="subtabs-bar">
      <button type="button" class="subtab-btn ${activeTab === 'persona' ? 'active' : ''}" data-buscador-tab="persona">
        Por persona (cargar visitas)
      </button>
      <button type="button" class="subtab-btn ${activeTab === 'registros' ? 'active' : ''}" data-buscador-tab="registros">
        Registro de visitas e informes (${totalHistorial})
      </button>
    </div>

    <div id="buscador-tab-body"></div>
  `;

  container.querySelectorAll('[data-buscador-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.buscadorTab = btn.dataset.buscadorTab;
      renderBuscador(onEditPersona, onDataChanged, onOpenAuthModal);
    });
  });

  if (activeTab === 'registros') {
    renderRegistrosVisitasTab(onEditPersona, onDataChanged, onOpenAuthModal);
  } else {
    renderPersonaTab(onEditPersona, onDataChanged, onOpenAuthModal);
  }
}

/* ==========================================================================
 * SUB-PESTAÑA 1: POR PERSONA (MÚLTIPLES VISITAS + HISTORIAL)
 * ========================================================================== */

function renderPersonaTab(onEditPersona, onDataChanged, onOpenAuthModal) {
  const body = document.getElementById('buscador-tab-body');
  if (!body) return;

  const selected = state.selectedPersonaId ? getPersonaById(state.selectedPersonaId) : null;

  body.innerHTML = `
    <div class="card search-card">
      <div class="field">
        <label for="buscador-input">Buscar persona por nombre o apellido</label>
        <input id="buscador-input" type="search" autocomplete="off"
          placeholder="Escribí al menos 2 letras (ej. Vera, Godoy, Claudio)..."
          value="">
      </div>
      <div id="buscador-resultados" class="search-results hidden"></div>
    </div>

    <div id="buscador-detalle"></div>
  `;

  const input = document.getElementById('buscador-input');
  const resultsBox = document.getElementById('buscador-resultados');

  const updateSuggestions = () => {
    const q = normalizeText(input.value);
    if (q.length < 1) {
      resultsBox.classList.add('hidden');
      resultsBox.innerHTML = '';
      return;
    }

    const matches = state.personas
      .filter(p => (isAdmin() || p.activo) && normalizeText(p.nombre).includes(q))
      .slice(0, 15);

    resultsBox.classList.remove('hidden');
    if (matches.length === 0) {
      resultsBox.innerHTML = '<div class="search-empty">Sin coincidencias.</div>';
      return;
    }

    resultsBox.innerHTML = matches.map(p => {
      const vc = getVisitsCountByPersona(p.id);
      return `
        <button type="button" class="search-item" data-id="${p.id}">
          <div>
            <strong>${escapeHtml(p.nombre)}</strong>
            <small class="muted">${escapeHtml(p.categoria)} · ${escapeHtml(formatGerLabel(p.clasificacionGer))}${vc > 0 ? ` · ${vc} ${vc === 1 ? 'visita' : 'visitas'}` : ''}${!p.activo ? ' · Archivado' : ''}</small>
          </div>
          <span class="badge ${getEstadoClass(p.estadoVisita)}">${escapeHtml(p.estadoVisita)}</span>
        </button>
      `;
    }).join('');

    resultsBox.querySelectorAll('.search-item').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedPersonaId = Number(btn.dataset.id);
        input.value = '';
        resultsBox.classList.add('hidden');
        renderSelectedDetail(onEditPersona, onDataChanged, onOpenAuthModal);
      });
    });
  };

  input.addEventListener('input', updateSuggestions);

  if (selected) {
    renderSelectedDetail(onEditPersona, onDataChanged, onOpenAuthModal);
  } else {
    document.getElementById('buscador-detalle').innerHTML = `
      <div class="card empty-state">
        Escribí un nombre arriba o tocá cualquier persona desde el <strong>Listado</strong> para abrir su ficha y cargar visitas.
      </div>
    `;
  }
}

function renderSelectedDetail(onEditPersona, onDataChanged, onOpenAuthModal) {
  const detailEl = document.getElementById('buscador-detalle');
  if (!detailEl) return;

  const p = getPersonaById(state.selectedPersonaId);
  if (!p) {
    detailEl.innerHTML = '<div class="card empty-state">Seleccioná una persona para ver su ficha.</div>';
    return;
  }

  const admin = isAdmin();
  const canContacto = can('verContacto');
  const canObs = can('verObservaciones');
  const canRegVis = can('registrarVisitas');
  const canEditPer = can('editarPersonas');
  const clasificacionesGer = getClasificacionesGer();

  const age = canContacto ? calculateAge(p.nacimiento) : null;
  const waUrl = canContacto ? buildWhatsAppUrl(p.celular) : null;
  const telUrl = canContacto ? buildTelUrl(p.celular) : null;
  const historial = getHistorialByPersona(p.id);

  const currentVis = splitVisitadores(p.visitador);
  const myVis = state.user?.visitadorAsociado || '';
  const visOptionsSet = new Set(state.visitadores.filter(v => v.activo).map(v => v.nombre));
  currentVis.forEach(v => visOptionsSet.add(v));
  if (myVis) visOptionsSet.add(myVis);
  const visOptions = Array.from(visOptionsSet).sort((a, b) => a.localeCompare(b, 'es'));

  // Para nueva visita: preseleccionar el visitador asociado al usuario si existe, o los actuales
  const preselectedVis = myVis ? [myVis] : currentVis;

  detailEl.innerHTML = `
    <div class="card detail-card ${p.activo ? '' : 'person-inactive'}">
      <div class="detail-header">
        <div>
          <div class="detail-badges">
            <span class="tag-cat">${escapeHtml(p.categoria)}</span>
            <span class="badge ${getEstadoClass(p.estadoVisita)}">${escapeHtml(p.estadoVisita)}</span>
            <span class="ger-pill ${getGerClass(p.clasificacionGer)}">${escapeHtml(formatGerLabel(p.clasificacionGer))}</span>
            <span class="tag-visits">${historial.length} ${historial.length === 1 ? 'visita registrada' : 'visitas registradas'}</span>
            ${!p.activo ? '<span class="tag-archived">Archivado</span>' : ''}
          </div>
          <h3>${escapeHtml(p.nombre)}</h3>
          ${p.ultimaActualizacion ? `<p class="muted small">Última actualización: ${escapeHtml(p.ultimaActualizacion)}</p>` : ''}
        </div>
        ${(canEditPer || admin) ? `
          <div class="detail-actions">
            ${canEditPer ? '<button type="button" id="btn-editar-persona" class="btn btn-secondary btn-sm">Editar datos</button>' : ''}
            ${admin ? `<button type="button" id="btn-toggle-activo" class="btn btn-ghost btn-sm">${p.activo ? 'Archivar' : 'Reactivar'}</button>` : ''}
          </div>
        ` : ''}
      </div>

      ${canContacto ? `
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">Clasificación GER</span>
            <strong>${escapeHtml(formatGerLabel(p.clasificacionGer))}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Último(s) visitador(es)</span>
            <strong>${p.visitador ? escapeHtml(p.visitador) : 'Sin asignar'}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Dirección</span>
            <strong>${p.direccion ? escapeHtml(p.direccion) : '—'}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Celular</span>
            <div class="phone-actions">
              <strong>${p.celular ? escapeHtml(p.celular) : '—'}</strong>
              ${telUrl ? `<a href="${telUrl}" class="chip-link">Llamar</a>` : ''}
              ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="chip-link chip-wa">WhatsApp</a>` : ''}
            </div>
          </div>
          <div class="info-item">
            <span class="info-label">Correo electrónico</span>
            <strong>${p.correo ? escapeHtml(p.correo) : '—'}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Fecha de nacimiento</span>
            <strong>${formatIsoDate(p.nacimiento)}${age !== null ? ` (${age} años)` : ''}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Fecha de bautismo</span>
            <strong>${formatIsoDate(p.bautismo)}</strong>
          </div>
        </div>
      ` : `
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">Clasificación GER</span>
            <strong>${escapeHtml(formatGerLabel(p.clasificacionGer))}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Último(s) visitador(es)</span>
            <strong>${p.visitador ? escapeHtml(p.visitador) : 'Sin asignar'}</strong>
          </div>
          <div class="info-item">
            <span class="info-label">Información de contacto</span>
            <span class="muted small">Protegida en acceso público.</span>
            <div style="margin-top:0.35rem;">
              <button type="button" id="btn-ficha-login" class="btn btn-ghost btn-xs">Iniciar sesión</button>
            </div>
          </div>
        </div>
      `}

      ${canObs && p.observacion ? `
        <div class="obs-box">
          <span class="info-label">Última observación en ficha</span>
          <p>${escapeHtml(p.observacion)}</p>
        </div>
      ` : ''}
    </div>

    ${canRegVis ? `
      <form id="form-visita" class="card visit-form">
        <h3>+ Agregar nueva visita a ${escapeHtml(p.nombre)}</h3>
        <p class="muted small" style="margin-top:-0.45rem;margin-bottom:0.85rem;">
          Cada vez que guardás, se suma un nuevo registro en el historial conservando todas las visitas anteriores.
        </p>

        <div class="form-grid">
          <div class="field">
            <label for="visita-estado">Estado de esta visita</label>
            <select id="visita-estado" required>
              ${CONFIG.ESTADOS_VISITA.map(est => `
                <option value="${escapeHtml(est)}" ${(historial.length === 0 ? p.estadoVisita : 'Visitado') === est ? 'selected' : ''}>${escapeHtml(est)}</option>
              `).join('')}
            </select>
          </div>

          <div class="field">
            <label for="visita-ger">Clasificación GER</label>
            <select id="visita-ger">
              <option value="" ${!p.clasificacionGer ? 'selected' : ''}>Sin clasificar</option>
              ${clasificacionesGer.map(cg => `
                <option value="${escapeHtml(cg)}" ${p.clasificacionGer === cg ? 'selected' : ''}>${escapeHtml(cg)}</option>
              `).join('')}
            </select>
          </div>

          <div class="field">
            <label for="visita-fecha">Fecha en que se realizó la visita</label>
            <input id="visita-fecha" type="date" value="${getTodayIso()}" required>
          </div>
        </div>

        <div class="field">
          <label>Visitador(es) <span class="muted small">(podés seleccionar uno o varios)</span></label>
          <div id="visitadores-chips" class="chips-grid">
            ${visOptions.length === 0
              ? '<p class="muted small">No hay visitadores cargados.</p>'
              : visOptions.map(v => {
                  const checked = preselectedVis.includes(v);
                  return `
                    <label class="vis-chip ${checked ? 'selected' : ''}">
                      <input type="checkbox" name="visitadores" value="${escapeHtml(v)}" ${checked ? 'checked' : ''}>
                      <span>${escapeHtml(v)}</span>
                    </label>
                  `;
                }).join('')
            }
          </div>
        </div>

        <div class="field">
          <label for="visita-obs">
            ${canObs
              ? 'Observación de esta visita <span class="muted small">(privada; si la dejás vacía se mantiene la observación anterior en la ficha)</span>'
              : 'Nota de esta visita <span class="muted small">(opcional; queda guardada para el secretario)</span>'
            }
          </label>
          <textarea id="visita-obs" rows="3"
            placeholder="Escribí los detalles, pedidos de oración o comentarios de esta visita..."></textarea>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary">+ Guardar nueva visita en el registro</button>
        </div>
      </form>
    ` : ''}

    <div class="card history-card">
      <h3>Historial de visitas de esta persona (${historial.length})</h3>
      ${historial.length === 0
        ? '<p class="muted">Todavía no hay visitas cargadas en el historial para esta persona.</p>'
        : `<div class="timeline">
            ${historial.map(h => `
              <div class="timeline-item">
                <div class="timeline-top">
                  <div class="detail-badges" style="margin:0;">
                    <span class="badge ${getEstadoClass(h.estadoVisita)}">${escapeHtml(h.estadoVisita)}</span>
                    ${h.clasificacionGer ? `<span class="ger-pill ${getGerClass(h.clasificacionGer)}">${escapeHtml(h.clasificacionGer)}</span>` : ''}
                  </div>
                  <div class="timeline-meta-right">
                    <span class="small"><strong>Visita:</strong> ${escapeHtml(h.fecha || '—')}</span>
                    ${h.fechaIngreso ? `<span class="muted small">· Cargada: ${escapeHtml(h.fechaIngreso)}</span>` : ''}
                    ${admin ? `<button type="button" class="btn btn-danger-ghost btn-xs" data-del-visit="${h.idHistorial}">Eliminar</button>` : ''}
                  </div>
                </div>
                <div class="timeline-body">
                  <div><strong>Visitador(es):</strong> ${h.visitador ? escapeHtml(h.visitador) : 'Sin asignar'}</div>
                  ${canObs && h.observacion ? `<div class="timeline-obs"><strong>Observación:</strong> ${escapeHtml(h.observacion)}</div>` : ''}
                  ${canObs && h.registradoPor ? `<div class="muted small">Registrado por: ${escapeHtml(h.registradoPor)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>`
      }
    </div>
  `;

  document.getElementById('btn-ficha-login')?.addEventListener('click', () => onOpenAuthModal('login'));

  if (canEditPer) {
    document.getElementById('btn-editar-persona')?.addEventListener('click', () => onEditPersona(p));
  }

  if (admin) {
    document.getElementById('btn-toggle-activo')?.addEventListener('click', async () => {
      const nextState = !p.activo;
      const msg = nextState
        ? `¿Reactivar a ${p.nombre}?`
        : `¿Archivar a ${p.nombre}? Dejará de figurar en el listado pero sus datos no se borrarán.`;
      if (!confirm(msg)) return;

      setLoading(true, 'Actualizando registro...');
      try {
        const res = await apiRequest('togglePersonActive', { id: p.id, activo: nextState });
        setAppData(res.data);
        showToast(nextState ? 'Registro reactivado.' : 'Registro archivado.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });

    detailEl.querySelectorAll('[data-del-visit]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idHist = Number(btn.dataset.delVisit);
        if (!confirm(`¿Eliminar este registro de visita (#${idHist}) del historial?`)) return;
        setLoading(true, 'Eliminando registro del historial...');
        try {
          const res = await apiRequest('deleteVisitHistory', { idHistorial: idHist });
          setAppData(res.data);
          showToast('Registro de visita eliminado.', 'info');
          onDataChanged();
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    });
  }

  if (canRegVis) {
    detailEl.querySelectorAll('#visitadores-chips .vis-chip input').forEach(chk => {
      chk.addEventListener('change', () => {
        chk.closest('.vis-chip').classList.toggle('selected', chk.checked);
      });
    });

    document.getElementById('form-visita')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const estadoVisita = document.getElementById('visita-estado').value;
      const clasificacionGer = document.getElementById('visita-ger').value;
      const fechaVisita = document.getElementById('visita-fecha').value;
      const observacion = document.getElementById('visita-obs').value.trim();
      const visitadores = Array.from(
        detailEl.querySelectorAll('input[name="visitadores"]:checked')
      ).map(el => el.value);

      setLoading(true, 'Guardando nueva visita en Drive...');
      try {
        const res = await apiRequest('recordVisit', {
          idPersona: p.id,
          estadoVisita,
          clasificacionGer,
          fechaVisita,
          visitadores,
          observacion
        });
        setAppData(res.data);
        showToast('Nueva visita agregada al registro.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }
}

/* ==========================================================================
 * SUB-PESTAÑA 2: BUSCADOR MULTI-CRITERIO DE VISITAS + EXPORTACIÓN ADMIN
 * ========================================================================== */

function getEnrichedVisits() {
  return state.historial.map(h => {
    const persona = getPersonaById(h.idPersona);
    const fechaVisitaIso = h.fechaVisitaIso || extractIsoFromDisplayDate(h.fecha);
    const fechaIngresoIso = h.fechaIngresoIso || extractIsoFromDisplayDate(h.fechaIngreso);
    const clasificacionGer = h.clasificacionGer || persona?.clasificacionGer || '';
    const categoria = persona?.categoria || 'Miembro';
    return {
      ...h,
      fechaVisitaIso,
      fechaIngresoIso,
      clasificacionGer,
      categoria,
      direccion: persona?.direccion || '',
      celular: persona?.celular || ''
    };
  });
}

function applyVisitsFilters(enrichedVisits, f, canObs) {
  const q = normalizeText(f.texto);
  return enrichedVisits.filter(v => {
    if (f.estado !== 'TODOS' && v.estadoVisita !== f.estado) return false;
    if (f.categoria !== 'TODAS' && v.categoria !== f.categoria) return false;

    if (f.clasificacionGer === 'SIN_CLASIFICAR') {
      if (v.clasificacionGer) return false;
    } else if (f.clasificacionGer !== 'TODOS') {
      if (v.clasificacionGer !== f.clasificacionGer) return false;
    }

    if (f.visitador === 'SIN_ASIGNAR') {
      if (v.visitador) return false;
    } else if (f.visitador !== 'TODOS') {
      if (!splitVisitadores(v.visitador).includes(f.visitador)) return false;
    }

    if (f.registradoPor !== 'TODOS' && v.registradoPor !== f.registradoPor) return false;

    if (f.fechaVisitaDesde) {
      if (!v.fechaVisitaIso || v.fechaVisitaIso < f.fechaVisitaDesde) return false;
    }
    if (f.fechaVisitaHasta) {
      if (!v.fechaVisitaIso || v.fechaVisitaIso > f.fechaVisitaHasta) return false;
    }

    if (f.fechaIngresoDesde) {
      if (!v.fechaIngresoIso || v.fechaIngresoIso < f.fechaIngresoDesde) return false;
    }
    if (f.fechaIngresoHasta) {
      if (!v.fechaIngresoIso || v.fechaIngresoIso > f.fechaIngresoHasta) return false;
    }

    if (q) {
      const hay = normalizeText(
        `${v.nombre} ${v.visitador} ${v.clasificacionGer} ${v.estadoVisita} ${canObs ? v.observacion : ''}`
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderRegistrosVisitasTab(onEditPersona, onDataChanged, onOpenAuthModal) {
  const body = document.getElementById('buscador-tab-body');
  if (!body) return;

  const admin = isAdmin();
  const canObs = can('verObservaciones');
  const f = state.visitasFiltros;
  const clasificacionesGer = getClasificacionesGer();

  const enriched = getEnrichedVisits();

  // Visitadores y registradores disponibles para los filtros
  const visSet = new Set(state.visitadores.map(v => v.nombre));
  const regPorSet = new Set();
  enriched.forEach(v => {
    splitVisitadores(v.visitador).forEach(x => visSet.add(x));
    if (v.registradoPor) regPorSet.add(v.registradoPor);
  });
  const allVisitadores = Array.from(visSet).sort((a, b) => a.localeCompare(b, 'es'));
  const allRegistradores = Array.from(regPorSet).sort((a, b) => a.localeCompare(b, 'es'));

  const defaultReportTitle = `Informe_Visitas_${getTodayIso().slice(0, 7)}`;

  body.innerHTML = `
    <div class="card filters-card">
      <div class="quick-range-bar">
        <span class="small muted"><strong>Período rápido (fecha de visita):</strong></span>
        <button type="button" class="btn btn-ghost btn-xs" data-quick-range="thisMonth">Este mes</button>
        <button type="button" class="btn btn-ghost btn-xs" data-quick-range="prevMonth">Mes anterior</button>
        <button type="button" class="btn btn-ghost btn-xs" data-quick-range="last30">Últimos 30 días</button>
        <button type="button" class="btn btn-ghost btn-xs" data-quick-range="all">Todas las fechas</button>
      </div>

      <div class="filters-grid">
        <div class="field">
          <label for="vf-texto">Nombre / búsqueda libre</label>
          <input id="vf-texto" type="search"
            placeholder="${canObs ? 'Nombre, visitador u observación...' : 'Nombre o visitador...'}"
            value="${escapeHtml(f.texto)}">
        </div>

        <div class="field">
          <label for="vf-vis-desde">Fecha de visita (desde)</label>
          <input id="vf-vis-desde" type="date" value="${escapeHtml(f.fechaVisitaDesde)}">
        </div>

        <div class="field">
          <label for="vf-vis-hasta">Fecha de visita (hasta)</label>
          <input id="vf-vis-hasta" type="date" value="${escapeHtml(f.fechaVisitaHasta)}">
        </div>

        <div class="field">
          <label for="vf-ing-desde">Fecha ingreso al sistema (desde)</label>
          <input id="vf-ing-desde" type="date" value="${escapeHtml(f.fechaIngresoDesde)}">
        </div>

        <div class="field">
          <label for="vf-ing-hasta">Fecha ingreso al sistema (hasta)</label>
          <input id="vf-ing-hasta" type="date" value="${escapeHtml(f.fechaIngresoHasta)}">
        </div>

        <div class="field">
          <label for="vf-estado">Estado de visita</label>
          <select id="vf-estado">
            <option value="TODOS" ${f.estado === 'TODOS' ? 'selected' : ''}>Todos los estados</option>
            ${CONFIG.ESTADOS_VISITA.map(est => `
              <option value="${escapeHtml(est)}" ${f.estado === est ? 'selected' : ''}>${escapeHtml(est)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="vf-visitador">Visitador</label>
          <select id="vf-visitador">
            <option value="TODOS" ${f.visitador === 'TODOS' ? 'selected' : ''}>Todos</option>
            <option value="SIN_ASIGNAR" ${f.visitador === 'SIN_ASIGNAR' ? 'selected' : ''}>Sin visitador asignado</option>
            ${allVisitadores.map(v => `
              <option value="${escapeHtml(v)}" ${f.visitador === v ? 'selected' : ''}>${escapeHtml(v)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="vf-ger">Clasificación GER</label>
          <select id="vf-ger">
            <option value="TODOS" ${f.clasificacionGer === 'TODOS' ? 'selected' : ''}>Todas</option>
            <option value="SIN_CLASIFICAR" ${f.clasificacionGer === 'SIN_CLASIFICAR' ? 'selected' : ''}>Sin clasificar</option>
            ${clasificacionesGer.map(cg => `
              <option value="${escapeHtml(cg)}" ${f.clasificacionGer === cg ? 'selected' : ''}>${escapeHtml(cg)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="vf-categoria">Categoría</label>
          <select id="vf-categoria">
            <option value="TODAS" ${f.categoria === 'TODAS' ? 'selected' : ''}>Todas</option>
            ${CONFIG.CATEGORIAS.map(cat => `
              <option value="${escapeHtml(cat)}" ${f.categoria === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>
            `).join('')}
          </select>
        </div>

        ${canObs ? `
          <div class="field">
            <label for="vf-regpor">Registrado por</label>
            <select id="vf-regpor">
              <option value="TODOS" ${f.registradoPor === 'TODOS' ? 'selected' : ''}>Todos los usuarios</option>
              ${allRegistradores.map(u => `
                <option value="${escapeHtml(u)}" ${f.registradoPor === u ? 'selected' : ''}>${escapeHtml(u)}</option>
              `).join('')}
            </select>
          </div>
        ` : ''}
      </div>

      <div class="filters-footer">
        <span id="vf-count-label" class="muted small"></span>
        <button type="button" id="btn-vf-limpiar" class="btn btn-ghost btn-sm">Limpiar todos los filtros</button>
      </div>
    </div>

    ${admin ? `
      <div class="card export-panel">
        <div class="export-panel-top">
          <div>
            <h3 style="margin-bottom:0.2rem;">Exportación de registros seleccionados (Administrador)</h3>
            <p id="export-selection-status" class="muted small" style="margin:0;"></p>
          </div>
          <div class="export-sel-btns">
            <button type="button" id="btn-sel-todos" class="btn btn-secondary btn-sm">Seleccionar filtrados</button>
            <button type="button" id="btn-sel-ninguno" class="btn btn-ghost btn-sm">Quitar selección</button>
          </div>
        </div>

        <div class="export-actions-row">
          <div class="field" style="margin:0;flex:1;min-width:200px;">
            <label for="export-titulo">Nombre de la hoja de cálculo a generar</label>
            <input id="export-titulo" type="text" value="${escapeHtml(defaultReportTitle)}" placeholder="Ej. Informe_Visitas_Diciembre_2026">
          </div>
          <div class="export-btn-group">
            <button type="button" id="btn-export-gsheet" class="btn btn-primary">Exportar a Google Sheets (Drive)</button>
            <button type="button" id="btn-export-csv" class="btn btn-secondary">Descargar CSV (Excel)</button>
          </div>
        </div>

        <div id="export-result-banner" class="${state.lastExportResult ? '' : 'hidden'}" style="margin-top:0.85rem;">
          ${state.lastExportResult ? `
            <div class="alert-banner alert-success" style="margin:0;">
              <div>
                <strong>Hoja creada en tu Google Drive: ${escapeHtml(state.lastExportResult.title)}</strong>
                <p class="small" style="margin:0.15rem 0 0;">Se exportaron ${state.lastExportResult.count} registros con pestaña de resumen incluida.</p>
              </div>
              <a href="${escapeHtml(state.lastExportResult.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" style="text-decoration:none;">Abrir Hoja de Cálculo</a>
            </div>
          ` : ''}
        </div>
      </div>
    ` : ''}

    <div id="vf-results-list" class="visits-list"></div>
  `;

  let currentFiltered = [];

  const updateSelectionStatus = () => {
    const statusEl = document.getElementById('export-selection-status');
    if (!statusEl) return;
    const totalSel = state.selectedVisitIds.length;
    const selInFiltered = currentFiltered.filter(v => state.selectedVisitIds.includes(v.idHistorial)).length;
    statusEl.textContent = `${totalSel} ${totalSel === 1 ? 'registro seleccionado' : 'registros seleccionados'} (${selInFiltered} en la vista filtrada actual).`;
  };

  const paintResults = () => {
    currentFiltered = applyVisitsFilters(enriched, f, canObs);

    const countEl = document.getElementById('vf-count-label');
    if (countEl) {
      const uniquePeople = new Set(currentFiltered.map(v => v.idPersona)).size;
      countEl.textContent = `Mostrando ${currentFiltered.length} de ${enriched.length} visitas (${uniquePeople} ${uniquePeople === 1 ? 'persona distinta' : 'personas distintas'})`;
    }

    updateSelectionStatus();

    const listEl = document.getElementById('vf-results-list');
    if (!listEl) return;

    if (currentFiltered.length === 0) {
      listEl.innerHTML = '<div class="card empty-state">No hay registros de visitas que coincidan con estos filtros.</div>';
      return;
    }

    const selSet = new Set(state.selectedVisitIds);

    listEl.innerHTML = currentFiltered.map(v => {
      const isChecked = selSet.has(v.idHistorial);
      return `
        <div class="visit-record-card ${isChecked ? 'visit-record-selected' : ''}">
          ${admin ? `
            <label class="visit-check-col" aria-label="Seleccionar visita #${v.idHistorial}">
              <input type="checkbox" class="visit-row-chk" value="${v.idHistorial}" ${isChecked ? 'checked' : ''}>
            </label>
          ` : ''}
          <div class="visit-record-main">
            <div class="visit-record-top">
              <div>
                <button type="button" class="link-person-btn" data-open-persona="${v.idPersona}">
                  ${escapeHtml(v.nombre)}
                </button>
                <div class="person-meta">
                  <span class="tag-cat">${escapeHtml(v.categoria)}</span>
                  <span class="ger-pill ${getGerClass(v.clasificacionGer)}">${escapeHtml(formatGerLabel(v.clasificacionGer))}</span>
                </div>
              </div>
              <span class="badge ${getEstadoClass(v.estadoVisita)}">${escapeHtml(v.estadoVisita)}</span>
            </div>

            <div class="visit-record-meta">
              <span><strong>Fecha visita:</strong> ${escapeHtml(v.fecha || '—')}</span>
              <span><strong>Ingreso sistema:</strong> ${escapeHtml(v.fechaIngreso || 'Sin registro previo')}</span>
              <span><strong>Visitador(es):</strong> ${v.visitador ? escapeHtml(v.visitador) : 'Sin asignar'}</span>
              ${canObs && v.registradoPor ? `<span><strong>Cargó:</strong> ${escapeHtml(v.registradoPor)}</span>` : ''}
            </div>

            ${canObs && v.observacion ? `
              <div class="visit-record-obs">${escapeHtml(v.observacion)}</div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    // Abrir ficha de persona al hacer clic en su nombre
    listEl.querySelectorAll('[data-open-persona]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedPersonaId = Number(btn.dataset.openPersona);
        state.buscadorTab = 'persona';
        renderBuscador(onEditPersona, onDataChanged, onOpenAuthModal);
      });
    });

    // Checkboxes de selección (admin)
    if (admin) {
      listEl.querySelectorAll('.visit-row-chk').forEach(chk => {
        chk.addEventListener('change', () => {
          const id = Number(chk.value);
          if (chk.checked) {
            if (!state.selectedVisitIds.includes(id)) state.selectedVisitIds.push(id);
          } else {
            state.selectedVisitIds = state.selectedVisitIds.filter(x => x !== id);
          }
          chk.closest('.visit-record-card')?.classList.toggle('visit-record-selected', chk.checked);
          updateSelectionStatus();
        });
      });
    }
  };

  paintResults();

  // Atajos rápidos de período
  body.querySelectorAll('[data-quick-range]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.quickRange;
      if (mode === 'thisMonth') {
        const r = getMonthRangeIso(0);
        f.fechaVisitaDesde = r.start;
        f.fechaVisitaHasta = r.end;
      } else if (mode === 'prevMonth') {
        const r = getMonthRangeIso(-1);
        f.fechaVisitaDesde = r.start;
        f.fechaVisitaHasta = r.end;
      } else if (mode === 'last30') {
        const r = getLastDaysRangeIso(30);
        f.fechaVisitaDesde = r.start;
        f.fechaVisitaHasta = r.end;
      } else {
        f.fechaVisitaDesde = '';
        f.fechaVisitaHasta = '';
      }
      document.getElementById('vf-vis-desde').value = f.fechaVisitaDesde;
      document.getElementById('vf-vis-hasta').value = f.fechaVisitaHasta;
      paintResults();
    });
  });

  // Eventos de filtros
  document.getElementById('vf-texto')?.addEventListener('input', (e) => { f.texto = e.target.value; paintResults(); });
  document.getElementById('vf-vis-desde')?.addEventListener('change', (e) => { f.fechaVisitaDesde = e.target.value; paintResults(); });
  document.getElementById('vf-vis-hasta')?.addEventListener('change', (e) => { f.fechaVisitaHasta = e.target.value; paintResults(); });
  document.getElementById('vf-ing-desde')?.addEventListener('change', (e) => { f.fechaIngresoDesde = e.target.value; paintResults(); });
  document.getElementById('vf-ing-hasta')?.addEventListener('change', (e) => { f.fechaIngresoHasta = e.target.value; paintResults(); });
  document.getElementById('vf-estado')?.addEventListener('change', (e) => { f.estado = e.target.value; paintResults(); });
  document.getElementById('vf-visitador')?.addEventListener('change', (e) => { f.visitador = e.target.value; paintResults(); });
  document.getElementById('vf-ger')?.addEventListener('change', (e) => { f.clasificacionGer = e.target.value; paintResults(); });
  document.getElementById('vf-categoria')?.addEventListener('change', (e) => { f.categoria = e.target.value; paintResults(); });
  document.getElementById('vf-regpor')?.addEventListener('change', (e) => { f.registradoPor = e.target.value; paintResults(); });

  document.getElementById('btn-vf-limpiar')?.addEventListener('click', () => {
    f.texto = '';
    f.fechaVisitaDesde = '';
    f.fechaVisitaHasta = '';
    f.fechaIngresoDesde = '';
    f.fechaIngresoHasta = '';
    f.estado = 'TODOS';
    f.visitador = 'TODOS';
    f.clasificacionGer = 'TODOS';
    f.categoria = 'TODAS';
    f.registradoPor = 'TODOS';
    renderRegistrosVisitasTab(onEditPersona, onDataChanged, onOpenAuthModal);
  });

  // Eventos de selección y exportación (Admin)
  if (admin) {
    document.getElementById('btn-sel-todos')?.addEventListener('click', () => {
      const set = new Set(state.selectedVisitIds);
      currentFiltered.forEach(v => set.add(v.idHistorial));
      state.selectedVisitIds = Array.from(set);
      paintResults();
    });

    document.getElementById('btn-sel-ninguno')?.addEventListener('click', () => {
      state.selectedVisitIds = [];
      paintResults();
    });

    document.getElementById('btn-export-gsheet')?.addEventListener('click', async () => {
      if (state.selectedVisitIds.length === 0) {
        showToast('Seleccioná al menos un registro de visita para exportar.', 'error');
        return;
      }
      const titulo = document.getElementById('export-titulo')?.value.trim() || defaultReportTitle;
      setLoading(true, 'Creando Hoja de Cálculo en tu Google Drive...');
      try {
        const res = await apiRequest('exportVisitsToSheet', {
          ids: state.selectedVisitIds,
          titulo
        });
        state.lastExportResult = res.result;
        showToast(`Hoja "${res.result.title}" creada en Drive (${res.result.count} registros).`, 'success');
        renderRegistrosVisitasTab(onEditPersona, onDataChanged, onOpenAuthModal);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });

    document.getElementById('btn-export-csv')?.addEventListener('click', () => {
      if (state.selectedVisitIds.length === 0) {
        showToast('Seleccioná al menos un registro de visita para descargar.', 'error');
        return;
      }
      const selSet = new Set(state.selectedVisitIds);
      const rowsToExport = enriched.filter(v => selSet.has(v.idHistorial));
      const titulo = document.getElementById('export-titulo')?.value.trim() || defaultReportTitle;

      const headers = [
        'ID_Visita', 'Fecha_Visita', 'Fecha_Ingreso_Sistema', 'Nombre',
        'Categoria', 'Clasificacion_GER', 'Estado_Visita', 'Visitador(es)',
        'Observacion', 'Registrado_Por', 'Direccion', 'Celular'
      ];
      const rows = rowsToExport.map(v => [
        v.idHistorial,
        v.fecha,
        v.fechaIngreso,
        v.nombre,
        v.categoria,
        formatGerLabel(v.clasificacionGer),
        v.estadoVisita,
        v.visitador,
        v.observacion,
        v.registradoPor,
        v.direccion,
        v.celular
      ]);

      downloadCsv(titulo, headers, rows);
      showToast(`Archivo "${titulo}.csv" descargado (${rows.length} registros).`, 'success');
    });
  }
}
