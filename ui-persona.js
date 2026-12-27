/**
 * Modal de alta y edición completa de datos de una persona (incluye Clasificación GER).
 */

import { CONFIG } from './config.js';
import { setAppData, state } from './state.js';
import { apiRequest } from './api.js';
import {
  escapeHtml,
  CLASIFICACIONES_GER_INFO,
  getClasificacionesGer,
  showToast,
  setLoading
} from './utils.js';

export function openPersonaModal(persona = null, onSaved = () => {}) {
  const modal = document.getElementById('modal-overlay');
  const content = document.getElementById('modal-content');
  if (!modal || !content) return;

  const isEdit = Boolean(persona);
  const clasificacionesGer = getClasificacionesGer();
  const descMap = {};
  CLASIFICACIONES_GER_INFO.forEach(item => { descMap[item.value] = item.desc; });

  const currentGer = persona?.clasificacionGer || '';

  content.innerHTML = `
    <div class="modal-header">
      <h3>${isEdit ? 'Editar datos personales' : 'Cargar nueva persona'}</h3>
      <button type="button" id="btn-close-modal" class="btn-icon" aria-label="Cerrar">&times;</button>
    </div>

    <form id="form-persona" class="modal-body">
      <div class="form-grid">
        <div class="field">
          <label for="p-nombre">Nombre y Apellido *</label>
          <input id="p-nombre" type="text" required value="${escapeHtml(persona?.nombre || '')}">
        </div>

        <div class="field">
          <label for="p-categoria">Categoría *</label>
          <select id="p-categoria" required>
            ${CONFIG.CATEGORIAS.map(cat => `
              <option value="${escapeHtml(cat)}" ${(persona?.categoria || 'Miembro') === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>
            `).join('')}
          </select>
        </div>

        <div class="field">
          <label for="p-nacimiento">Fecha de nacimiento</label>
          <input id="p-nacimiento" type="date" value="${escapeHtml(persona?.nacimiento || '')}">
        </div>

        <div class="field">
          <label for="p-bautismo">Fecha de bautismo</label>
          <input id="p-bautismo" type="date" value="${escapeHtml(persona?.bautismo || '')}">
        </div>

        <div class="field">
          <label for="p-celular">Celular</label>
          <input id="p-celular" type="tel" placeholder="+54 03755 ..." value="${escapeHtml(persona?.celular || '')}">
        </div>

        <div class="field">
          <label for="p-correo">Correo electrónico</label>
          <input id="p-correo" type="email" placeholder="ejemplo@correo.com" value="${escapeHtml(persona?.correo || '')}">
        </div>
      </div>

      <div class="field">
        <label for="p-ger">Clasificación GER</label>
        <select id="p-ger">
          <option value="" ${!currentGer ? 'selected' : ''}>Sin clasificar</option>
          ${clasificacionesGer.map(cg => `
            <option value="${escapeHtml(cg)}" ${currentGer === cg ? 'selected' : ''}>${escapeHtml(cg)}</option>
          `).join('')}
        </select>
        <small id="p-ger-help" class="muted">${escapeHtml(descMap[currentGer] || 'Seleccioná una clasificación GER según las categorías del sistema ACMS.')}</small>
      </div>

      <div class="field">
        <label for="p-direccion">Dirección</label>
        <input id="p-direccion" type="text" placeholder="Calle, barrio, referencia..." value="${escapeHtml(persona?.direccion || '')}">
      </div>

      <div class="modal-footer">
        <button type="button" id="btn-cancel-modal" class="btn btn-ghost">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear registro'}</button>
      </div>
    </form>
  `;

  modal.classList.remove('hidden');

  const close = () => modal.classList.add('hidden');
  document.getElementById('btn-close-modal')?.addEventListener('click', close);
  document.getElementById('btn-cancel-modal')?.addEventListener('click', close);

  document.getElementById('p-ger')?.addEventListener('change', (e) => {
    const help = document.getElementById('p-ger-help');
    if (help) {
      help.textContent = descMap[e.target.value] || 'Seleccioná una clasificación GER según las categorías del sistema ACMS.';
    }
  });

  document.getElementById('form-persona')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      id: persona ? persona.id : null,
      nombre: document.getElementById('p-nombre').value.trim(),
      categoria: document.getElementById('p-categoria').value,
      clasificacionGer: document.getElementById('p-ger').value,
      nacimiento: document.getElementById('p-nacimiento').value,
      bautismo: document.getElementById('p-bautismo').value,
      celular: document.getElementById('p-celular').value.trim(),
      correo: document.getElementById('p-correo').value.trim(),
      direccion: document.getElementById('p-direccion').value.trim()
    };

    if (!payload.nombre) {
      showToast('El nombre es obligatorio.', 'error');
      return;
    }

    setLoading(true, isEdit ? 'Guardando cambios...' : 'Creando registro...');
    try {
      const res = await apiRequest('savePerson', payload);
      setAppData(res.data);
      if (res.result?.id) {
        state.selectedPersonaId = res.result.id;
      }
      close();
      showToast(isEdit ? 'Datos actualizados correctamente.' : 'Persona agregada a la base.', 'success');
      onSaved(res.result?.id);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });
}
