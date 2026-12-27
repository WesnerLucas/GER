/**
 * Vista 4: Gestión de Solicitudes pendientes, Permisos de Usuarios y Visitadores (solo Administrador).
 */

import { state, isAdmin, setAppData } from './state.js';
import { apiRequest } from './api.js';
import { saveCredentials } from './auth.js';
import { CONFIG } from './config.js';
import { escapeHtml, formatRoleLabel, getMonthRangeIso, extractIsoFromDisplayDate, showToast, setLoading } from './utils.js';

export function renderConfig(onDataChanged, onOpenExportReport = () => {}) {
  const container = document.getElementById('view-config');
  if (!container) return;

  if (!isAdmin()) {
    container.innerHTML = '<div class="card empty-state">Esta sección está disponible solo para administradores.</div>';
    return;
  }

  const pendientes = state.usuarios.filter(u => u.estadoCuenta === 'PENDIENTE');
  const gestionados = state.usuarios.filter(u => u.estadoCuenta !== 'PENDIENTE');
  const visNombres = state.visitadores.map(v => v.nombre);
  const thisMonth = getMonthRangeIso(0);
  const visitasEsteMes = state.historial.filter(h => {
    const iso = h.fechaVisitaIso || extractIsoFromDisplayDate(h.fecha);
    return iso && iso >= thisMonth.start && iso <= thisMonth.end;
  });

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Panel de Administrador · Equipo e Informes</h2>
        <p class="muted">Exportá informes mensuales, aprobá cuentas de visitadores y administrá permisos sin tocar Drive.</p>
      </div>
    </div>

    <!-- ACCESO DIRECTO A INFORMES Y EXPORTACIÓN -->
    <div class="card export-shortcut-card">
      <div class="export-panel-top">
        <div>
          <h3 style="margin-bottom:0.2rem;">Informes mensuales y exportación a Hoja de Cálculo</h3>
          <p class="muted small" style="margin:0;">
            Visitas con fecha de este mes: <strong>${visitasEsteMes.length}</strong> · Total en historial: <strong>${state.historial.length}</strong>
          </p>
        </div>
        <div class="export-btn-group">
          <button type="button" id="btn-admin-export-mes" class="btn btn-primary btn-sm">Seleccionar visitas de este mes y exportar</button>
          <button type="button" id="btn-admin-export-todo" class="btn btn-secondary btn-sm">Buscador completo de visitas</button>
        </div>
      </div>
    </div>

    <!-- SOLICITUDES PENDIENTES -->
    ${pendientes.length > 0 ? `
      <div class="card pending-section">
        <h3>Solicitudes pendientes de aprobación (${pendientes.length})</h3>
        <div class="pending-list">
          ${pendientes.map((u, idx) => `
            <div class="pending-card" data-pending-user="${escapeHtml(u.usuario)}">
              <div class="pending-top">
                <div>
                  <strong>${escapeHtml(u.nombreCompleto || u.usuario)}</strong>
                  <span class="muted small"> · Usuario: <code>${escapeHtml(u.usuario)}</code></span>
                </div>
                <span class="badge badge-avisitar">Pendiente</span>
              </div>

              <div class="form-grid" style="margin-top:0.65rem;">
                <div class="field">
                  <label>Rol a asignar</label>
                  <select class="pend-rol">
                    <option value="visitador" selected>Visitador</option>
                    <option value="visitante">Visitante autorizado</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
                <div class="field">
                  <label>Nombre en lista de Visitadores</label>
                  <input type="text" class="pend-vis" list="vis-datalist" value="${escapeHtml(u.visitadorAsociado || u.nombreCompleto || '')}" placeholder="Ej. Claudio Hein">
                </div>
              </div>

              <div class="perms-grid">
                <label class="checkbox-inline"><input type="checkbox" class="pend-p-contacto" checked> Ver contacto y fechas</label>
                <label class="checkbox-inline"><input type="checkbox" class="pend-p-visitas" checked> Registrar visitas</label>
                <label class="checkbox-inline"><input type="checkbox" class="pend-p-obs"> Ver observaciones</label>
                <label class="checkbox-inline"><input type="checkbox" class="pend-p-personas"> Cargar/editar personas</label>
                <label class="checkbox-inline"><input type="checkbox" class="pend-add-vis" checked> Sumar a lista de Visitadores si no existe</label>
              </div>

              <div class="pending-actions">
                <button type="button" class="btn btn-primary btn-sm" data-approve-idx="${idx}">Aprobar cuenta</button>
                <button type="button" class="btn btn-danger-ghost btn-sm" data-reject-user="${escapeHtml(u.usuario)}">Rechazar</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <datalist id="vis-datalist">
      ${visNombres.map(v => `<option value="${escapeHtml(v)}"></option>`).join('')}
    </datalist>

    <div class="two-col-grid">
      <!-- VISITADORES -->
      <div class="card">
        <h3>Lista de Visitadores (${state.visitadores.length})</h3>
        <form id="form-add-visitador" class="inline-form">
          <input id="nuevo-visitador-nombre" type="text" placeholder="Nombre y apellido del visitador" required>
          <button type="submit" class="btn btn-primary">Agregar</button>
        </form>

        <div class="manage-list">
          ${state.visitadores.length === 0
            ? '<p class="muted">No hay visitadores cargados.</p>'
            : state.visitadores.map(v => `
              <div class="manage-item ${v.activo ? '' : 'item-disabled'}">
                <div>
                  <strong>${escapeHtml(v.nombre)}</strong>
                  <span class="small muted">${v.activo ? ' · Activo' : ' · Inactivo'}</span>
                </div>
                <div class="manage-actions">
                  <button type="button" class="btn btn-ghost btn-xs" data-edit-vis="${v.id}" data-nombre="${escapeHtml(v.nombre)}">Renombrar</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-toggle-vis="${v.id}" data-next="${v.activo ? '0' : '1'}">
                    ${v.activo ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
            `).join('')
          }
        </div>
      </div>

      <!-- USUARIOS APROBADOS / CREAR MANUAL -->
      <div class="card">
        <h3>Usuarios registrados (${gestionados.length})</h3>
        <form id="form-add-usuario" class="stack-form">
          <div class="form-grid">
            <div class="field">
              <label for="u-nombre-completo">Nombre y Apellido</label>
              <input id="u-nombre-completo" type="text" placeholder="Ej. Marcelo Vera" required>
            </div>
            <div class="field">
              <label for="u-usuario">Usuario</label>
              <input id="u-usuario" type="text" placeholder="ej. marcelo.vera" required>
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="u-clave">Clave</label>
              <input id="u-clave" type="password" placeholder="Mínimo 4 caracteres" required minlength="4">
            </div>
            <div class="field">
              <label for="u-rol">Rol</label>
              <select id="u-rol">
                <option value="visitador">Visitador</option>
                <option value="visitante">Visitante autorizado</option>
                <option value="admin">Administrador (control total)</option>
              </select>
            </div>
          </div>

          <div id="u-permisos-box" class="perms-grid">
            <label class="checkbox-inline"><input type="checkbox" id="u-p-contacto" checked> Ver contacto y fechas</label>
            <label class="checkbox-inline"><input type="checkbox" id="u-p-visitas" checked> Registrar visitas</label>
            <label class="checkbox-inline"><input type="checkbox" id="u-p-obs"> Ver observaciones</label>
            <label class="checkbox-inline"><input type="checkbox" id="u-p-personas"> Cargar/editar personas</label>
          </div>

          <div style="margin:0.65rem 0 1rem;">
            <button type="submit" class="btn btn-primary btn-sm">Crear usuario directamente</button>
          </div>
        </form>

        <div class="manage-list">
          ${gestionados.map(u => `
            <div class="manage-item manage-item-col ${u.activo ? '' : 'item-disabled'}">
              <div class="manage-item-head">
                <div>
                  <strong>${escapeHtml(u.nombreCompleto || u.usuario)}</strong>
                  <span class="muted small">(${escapeHtml(u.usuario)})</span>
                  <span class="tag-cat">${escapeHtml(formatRoleLabel(u.rol))}</span>
                  ${!u.activo ? `<span class="tag-archived">${escapeHtml(u.estadoCuenta === 'RECHAZADO' ? 'Rechazado' : 'Inactivo')}</span>` : ''}
                </div>
                <div class="manage-actions">
                  <button type="button" class="btn btn-ghost btn-xs" data-edit-user="${escapeHtml(u.usuario)}">Permisos</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-pass-user="${escapeHtml(u.usuario)}">Clave</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-toggle-user="${escapeHtml(u.usuario)}" data-next="${u.activo ? '0' : '1'}">
                    ${u.activo ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
              <div class="perm-tags">
                ${u.rol === 'admin'
                  ? '<span class="perm-pill">Control total</span>'
                  : `
                    ${u.permisos.verContacto ? '<span class="perm-pill">Contacto</span>' : ''}
                    ${u.permisos.registrarVisitas ? '<span class="perm-pill">Registrar visitas</span>' : ''}
                    ${u.permisos.verObservaciones ? '<span class="perm-pill">Observaciones</span>' : ''}
                    ${u.permisos.editarPersonas ? '<span class="perm-pill">Editar personas</span>' : ''}
                    ${u.visitadorAsociado ? `<span class="perm-pill perm-pill-muted">Visitador: ${escapeHtml(u.visitadorAsociado)}</span>` : ''}
                  `
                }
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-admin-export-mes')?.addEventListener('click', () => {
    onOpenExportReport('thisMonth');
  });
  document.getElementById('btn-admin-export-todo')?.addEventListener('click', () => {
    onOpenExportReport('all');
  });

  // Ajustar casillas sugeridas al cambiar rol en el alta manual
  const rolSelect = document.getElementById('u-rol');
  const permBox = document.getElementById('u-permisos-box');
  rolSelect?.addEventListener('change', () => {
    const rol = rolSelect.value;
    permBox.classList.toggle('hidden', rol === 'admin');
    if (rol === 'visitante') {
      document.getElementById('u-p-contacto').checked = true;
      document.getElementById('u-p-visitas').checked = false;
      document.getElementById('u-p-obs').checked = false;
      document.getElementById('u-p-personas').checked = false;
    } else if (rol === 'visitador') {
      document.getElementById('u-p-contacto').checked = true;
      document.getElementById('u-p-visitas').checked = true;
      document.getElementById('u-p-obs').checked = false;
      document.getElementById('u-p-personas').checked = false;
    }
  });

  // Aprobar solicitudes pendientes
  container.querySelectorAll('[data-approve-idx]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const card = btn.closest('.pending-card');
      const usuario = card.dataset.pendingUser;
      const rol = card.querySelector('.pend-rol').value;
      const visitadorAsociado = card.querySelector('.pend-vis').value.trim();
      const agregarAVisitadores = card.querySelector('.pend-add-vis').checked;
      const permisos = {
        verContacto: card.querySelector('.pend-p-contacto').checked,
        registrarVisitas: card.querySelector('.pend-p-visitas').checked,
        verObservaciones: card.querySelector('.pend-p-obs').checked,
        editarPersonas: card.querySelector('.pend-p-personas').checked
      };

      setLoading(true, `Aprobando a ${usuario}...`);
      try {
        const res = await apiRequest('approveUser', {
          usuario,
          rol,
          visitadorAsociado,
          agregarAVisitadores,
          permisos
        });
        setAppData(res.data);
        showToast(`Cuenta "${usuario}" aprobada.`, 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });

  // Rechazar solicitudes pendientes
  container.querySelectorAll('[data-reject-user]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const usuario = btn.dataset.rejectUser;
      if (!confirm(`¿Rechazar y eliminar la solicitud de "${usuario}"?`)) return;

      setLoading(true, 'Rechazando solicitud...');
      try {
        const res = await apiRequest('rejectUser', { usuario });
        setAppData(res.data);
        showToast(`Solicitud de "${usuario}" rechazada.`, 'info');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });

  // Visitadores
  document.getElementById('form-add-visitador')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('nuevo-visitador-nombre');
    const nombre = input.value.trim();
    if (!nombre) return;

    setLoading(true, 'Agregando visitador...');
    try {
      const res = await apiRequest('saveVisitor', { nombre });
      setAppData(res.data);
      input.value = '';
      showToast('Visitador agregado.', 'success');
      onDataChanged();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });

  container.querySelectorAll('[data-edit-vis]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nuevo = prompt('Nuevo nombre del visitador:', btn.dataset.nombre);
      if (!nuevo || !nuevo.trim() || nuevo.trim() === btn.dataset.nombre) return;

      setLoading(true, 'Renombrando visitador...');
      try {
        const res = await apiRequest('saveVisitor', { id: Number(btn.dataset.editVis), nombre: nuevo.trim() });
        setAppData(res.data);
        showToast('Visitador actualizado.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });

  container.querySelectorAll('[data-toggle-vis]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const activo = btn.dataset.next === '1';
      setLoading(true, 'Actualizando visitador...');
      try {
        const res = await apiRequest('toggleVisitorActive', { id: Number(btn.dataset.toggleVis), activo });
        setAppData(res.data);
        showToast(activo ? 'Visitador activado.' : 'Visitador desactivado.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });

  // Crear usuario manualmente
  document.getElementById('form-add-usuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombreCompleto = document.getElementById('u-nombre-completo').value.trim();
    const usuario = document.getElementById('u-usuario').value.trim();
    const clave = document.getElementById('u-clave').value.trim();
    const rol = document.getElementById('u-rol').value;
    const permisos = {
      verContacto: document.getElementById('u-p-contacto').checked,
      registrarVisitas: document.getElementById('u-p-visitas').checked,
      verObservaciones: document.getElementById('u-p-obs').checked,
      editarPersonas: document.getElementById('u-p-personas').checked
    };

    setLoading(true, 'Creando usuario...');
    try {
      const res = await apiRequest('saveUser', {
        usuario,
        clave,
        nombreCompleto,
        visitadorAsociado: rol === 'visitador' ? nombreCompleto : '',
        crearVisitador: rol === 'visitador',
        rol,
        permisos,
        isEdit: false
      });
      setAppData(res.data);
      showToast(`Usuario "${usuario}" creado.`, 'success');
      onDataChanged();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });

  // Editar permisos de un usuario existente (modal)
  container.querySelectorAll('[data-edit-user]').forEach(btn => {
    btn.addEventListener('click', () => {
      const u = state.usuarios.find(x => x.usuario === btn.dataset.editUser);
      if (u) openEditUserModal(u, onDataChanged);
    });
  });

  // Cambiar clave
  container.querySelectorAll('[data-pass-user]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const u = state.usuarios.find(x => x.usuario === btn.dataset.passUser);
      if (!u) return;
      const nuevaClave = prompt(`Ingresá la nueva clave para "${u.usuario}" (mínimo 4 caracteres):`);
      if (!nuevaClave) return;
      if (nuevaClave.trim().length < 4) {
        showToast('La clave debe tener al menos 4 caracteres.', 'error');
        return;
      }

      setLoading(true, 'Actualizando clave...');
      try {
        const res = await apiRequest('saveUser', {
          usuario: u.usuario,
          clave: nuevaClave.trim(),
          rol: u.rol,
          permisos: u.permisos,
          isEdit: true
        });
        if (state.auth && state.auth.usuario.toLowerCase() === u.usuario.toLowerCase()) {
          state.auth.clave = nuevaClave.trim();
          saveCredentials(state.auth.usuario, state.auth.clave, Boolean(localStorage.getItem(CONFIG.STORAGE_KEY)));
        }
        setAppData(res.data);
        showToast('Clave actualizada correctamente.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });

  // Activar/Desactivar usuario
  container.querySelectorAll('[data-toggle-user]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const usuario = btn.dataset.toggleUser;
      const activo = btn.dataset.next === '1';
      setLoading(true, 'Actualizando usuario...');
      try {
        const res = await apiRequest('toggleUserActive', { usuario, activo });
        setAppData(res.data);
        showToast(activo ? 'Usuario activado.' : 'Usuario desactivado.', 'success');
        onDataChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  });
}

function openEditUserModal(u, onDataChanged) {
  const modal = document.getElementById('modal-overlay');
  const content = document.getElementById('modal-content');
  if (!modal || !content) return;

  content.innerHTML = `
    <div class="modal-header">
      <h3>Permisos de ${escapeHtml(u.usuario)}</h3>
      <button type="button" id="btn-close-u-modal" class="btn-icon" aria-label="Cerrar">&times;</button>
    </div>

    <form id="form-edit-user" class="modal-body">
      <div class="form-grid">
        <div class="field">
          <label for="eu-nombre">Nombre y Apellido</label>
          <input id="eu-nombre" type="text" value="${escapeHtml(u.nombreCompleto || '')}">
        </div>
        <div class="field">
          <label for="eu-rol">Rol</label>
          <select id="eu-rol">
            <option value="visitador" ${u.rol === 'visitador' ? 'selected' : ''}>Visitador</option>
            <option value="visitante" ${u.rol === 'visitante' ? 'selected' : ''}>Visitante autorizado</option>
            <option value="admin" ${u.rol === 'admin' ? 'selected' : ''}>Administrador</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="eu-vis">Visitador asociado (se preselecciona al registrar visitas)</label>
        <input id="eu-vis" type="text" list="vis-datalist" value="${escapeHtml(u.visitadorAsociado || '')}" placeholder="Opcional">
      </div>

      <div id="eu-perms-box" class="perms-grid ${u.rol === 'admin' ? 'hidden' : ''}">
        <label class="checkbox-inline"><input type="checkbox" id="eu-p-contacto" ${u.permisos.verContacto ? 'checked' : ''}> Ver contacto y fechas</label>
        <label class="checkbox-inline"><input type="checkbox" id="eu-p-visitas" ${u.permisos.registrarVisitas ? 'checked' : ''}> Registrar visitas</label>
        <label class="checkbox-inline"><input type="checkbox" id="eu-p-obs" ${u.permisos.verObservaciones ? 'checked' : ''}> Ver observaciones</label>
        <label class="checkbox-inline"><input type="checkbox" id="eu-p-personas" ${u.permisos.editarPersonas ? 'checked' : ''}> Cargar/editar personas</label>
      </div>

      <div class="modal-footer">
        <button type="button" id="btn-cancel-u-modal" class="btn btn-ghost">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar permisos</button>
      </div>
    </form>
  `;

  modal.classList.remove('hidden');
  const close = () => modal.classList.add('hidden');
  document.getElementById('btn-close-u-modal')?.addEventListener('click', close);
  document.getElementById('btn-cancel-u-modal')?.addEventListener('click', close);

  const rolSel = document.getElementById('eu-rol');
  const permsBox = document.getElementById('eu-perms-box');
  rolSel?.addEventListener('change', () => {
    permsBox.classList.toggle('hidden', rolSel.value === 'admin');
  });

  document.getElementById('form-edit-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rol = rolSel.value;
    const payload = {
      usuario: u.usuario,
      nombreCompleto: document.getElementById('eu-nombre').value.trim(),
      visitadorAsociado: document.getElementById('eu-vis').value.trim(),
      rol,
      permisos: {
        verContacto: document.getElementById('eu-p-contacto').checked,
        registrarVisitas: document.getElementById('eu-p-visitas').checked,
        verObservaciones: document.getElementById('eu-p-obs').checked,
        editarPersonas: document.getElementById('eu-p-personas').checked
      },
      isEdit: true
    };

    setLoading(true, 'Guardando permisos...');
    try {
      const res = await apiRequest('saveUser', payload);
      setAppData(res.data);
      close();
      showToast('Permisos actualizados.', 'success');
      onDataChanged();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });
}
