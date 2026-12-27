/**
 * Vista 3: Buscador por nombre, ficha detallada según permisos, clasificación GER, registro de visitas e historial.
 */

import { CONFIG } from './config.js';
import { state, isAdmin, can, getPersonaById, getHistorialByPersona, setAppData } from './state.js';
import { apiRequest } from './api.js';
import {
  escapeHtml,
  normalizeText,
  formatIsoDate,
  calculateAge,
  getTodayIso,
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

  const selected = state.selectedPersonaId ? getPersonaById(state.selectedPersonaId) : null;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Buscador y Visitas</h2>
        <p class="muted">Buscá por nombre o apellido para ver el estado${can('registrarVisitas') ? ', actualizar la clasificación GER, registrar visitas y consultar historial' : ', clasificación GER e historial de visitas'}.</p>
      </div>
    </div>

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

    resultsBox.innerHTML = matches.map(p => `
      <button type="button" class="search-item" data-id="${p.id}">
        <div>
          <strong>${escapeHtml(p.nombre)}</strong>
          <small class="muted">${escapeHtml(p.categoria)} · ${escapeHtml(formatGerLabel(p.clasificacionGer))}${!p.activo ? ' · Archivado' : ''}</small>
        </div>
        <span class="badge ${getEstadoClass(p.estadoVisita)}">${escapeHtml(p.estadoVisita)}</span>
      </button>
    `).join('');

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
        Escribí un nombre arriba o tocá cualquier persona desde el <strong>Listado</strong> para abrir su ficha.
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

  const preselectedVis = currentVis.length > 0 ? currentVis : (myVis ? [myVis] : []);

  detailEl.innerHTML = `
    <div class="card detail-card ${p.activo ? '' : 'person-inactive'}">
      <div class="detail-header">
        <div>
          <div class="detail-badges">
            <span class="tag-cat">${escapeHtml(p.categoria)}</span>
            <span class="badge ${getEstadoClass(p.estadoVisita)}">${escapeHtml(p.estadoVisita)}</span>
            <span class="ger-pill ${getGerClass(p.clasificacionGer)}">${escapeHtml(formatGerLabel(p.clasificacionGer))}</span>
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
            <span class="info-label">Visitador(es) actual(es)</span>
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
            <span class="info-label">Visitador(es) actual(es)</span>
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
          <span class="info-label">Observaciones</span>
          <p>${escapeHtml(p.observacion)}</p>
        </div>
      ` : ''}
    </div>

    ${canRegVis ? `
      <form id="form-visita" class="card visit-form">
        <h3>Registrar o actualizar visita</h3>
        <div class="form-grid">
          <div class="field">
            <label for="visita-estado">Estado de visita</label>
            <select id="visita-estado" required>
              ${CONFIG.ESTADOS_VISITA.map(est => `
                <option value="${escapeHtml(est)}" ${p.estadoVisita === est ? 'selected' : ''}>${escapeHtml(est)}</option>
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
            <label for="visita-fecha">Fecha de la visita</label>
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
              ? 'Observación <span class="muted small">(privada: solo usuarios autorizados la ven)</span>'
              : 'Nota de esta visita <span class="muted small">(opcional; queda guardada para el secretario)</span>'
            }
          </label>
          <textarea id="visita-obs" rows="3"
            placeholder="Detalles de la visita, pedidos de oración, motivos, etc...">${canObs ? escapeHtml(p.observacion) : ''}</textarea>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Guardar visita y agregar al historial</button>
        </div>
      </form>
    ` : ''}

    <div class="card history-card">
      <h3>Historial de visitas (${historial.length})</h3>
      ${historial.length === 0
        ? '<p class="muted">Todavía no hay movimientos guardados en el historial para esta persona.</p>'
        : `<div class="timeline">
            ${historial.map(h => `
              <div class="timeline-item">
                <div class="timeline-top">
                  <span class="badge ${getEstadoClass(h.estadoVisita)}">${escapeHtml(h.estadoVisita)}</span>
                  <span class="muted small">${escapeHtml(h.fecha || '—')}</span>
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

      setLoading(true, 'Guardando visita en Drive...');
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
        showToast('Visita guardada y registrada en el historial.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }
}
