/**
 * Modal de acceso: permite iniciar sesión o solicitar una nueva cuenta de visitador.
 */

import { state } from './state.js';
import { login, registerAccount } from './auth.js';
import { escapeHtml, showToast, setLoading } from './utils.js';

export function openAuthModal(initialTab = 'login', onLoginSuccess = () => {}) {
  const modal = document.getElementById('modal-overlay');
  const content = document.getElementById('modal-content');
  if (!modal || !content) return;

  const visitadores = state.visitadores.filter(v => v.activo).map(v => v.nombre);

  content.innerHTML = `
    <div class="modal-header">
      <h3>Acceso del equipo</h3>
      <button type="button" id="btn-close-auth-modal" class="btn-icon" aria-label="Cerrar">&times;</button>
    </div>

    <div class="modal-body">
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${initialTab === 'login' ? 'active' : ''}" data-auth-tab="login">Iniciar sesión</button>
        <button type="button" class="tab-btn ${initialTab === 'register' ? 'active' : ''}" data-auth-tab="register">Solicitar cuenta</button>
      </div>

      <!-- TAB 1: LOGIN -->
      <form id="modal-login-form" class="stack-form ${initialTab === 'login' ? '' : 'hidden'}">
        <div class="field">
          <label for="m-login-usuario">Usuario</label>
          <input id="m-login-usuario" type="text" autocomplete="username" placeholder="Tu nombre de usuario" required>
        </div>

        <div class="field">
          <label for="m-login-clave">Clave</label>
          <input id="m-login-clave" type="password" autocomplete="current-password" placeholder="Tu clave" required>
        </div>

        <label class="checkbox-inline" style="margin-bottom:0.85rem;">
          <input id="m-login-remember" type="checkbox" checked>
          Mantener sesión iniciada en este dispositivo
        </label>

        <p id="m-login-error" class="error-box hidden"></p>

        <button type="submit" class="btn btn-primary btn-full">Ingresar</button>
      </form>

      <!-- TAB 2: AUTO-REGISTRO -->
      <form id="modal-register-form" class="stack-form ${initialTab === 'register' ? '' : 'hidden'}">
        <p class="muted small" style="margin-bottom:0.85rem;">
          Creá tu usuario de visitador. Quedará en espera hasta que el administrador apruebe tu acceso y asigne tus permisos.
        </p>

        <div class="field">
          <label for="reg-nombre">Nombre y Apellido *</label>
          <input id="reg-nombre" type="text" list="reg-visitadores-list" placeholder="Ej. Claudio Hein" required>
          <datalist id="reg-visitadores-list">
            ${visitadores.map(v => `<option value="${escapeHtml(v)}"></option>`).join('')}
          </datalist>
        </div>

        <div class="field">
          <label for="reg-usuario">Usuario elegido *</label>
          <input id="reg-usuario" type="text" autocomplete="username"
            placeholder="Sin espacios (ej. claudio.hein)" required>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="reg-clave">Clave *</label>
            <input id="reg-clave" type="password" autocomplete="new-password" minlength="4" placeholder="Mínimo 4 caracteres" required>
          </div>

          <div class="field">
            <label for="reg-clave2">Repetir clave *</label>
            <input id="reg-clave2" type="password" autocomplete="new-password" minlength="4" placeholder="Repetí tu clave" required>
          </div>
        </div>

        <p id="m-reg-error" class="error-box hidden"></p>
        <p id="m-reg-success" class="success-box hidden"></p>

        <button type="submit" class="btn btn-primary btn-full">Enviar solicitud de cuenta</button>
      </form>
    </div>
  `;

  modal.classList.remove('hidden');

  const close = () => modal.classList.add('hidden');
  document.getElementById('btn-close-auth-modal')?.addEventListener('click', close);

  const loginForm = document.getElementById('modal-login-form');
  const regForm = document.getElementById('modal-register-form');

  content.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.authTab;
      content.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.toggle('active', b === btn));
      loginForm.classList.toggle('hidden', tab !== 'login');
      regForm.classList.toggle('hidden', tab !== 'register');
    });
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const usuario = document.getElementById('m-login-usuario').value.trim();
    const clave = document.getElementById('m-login-clave').value;
    const remember = document.getElementById('m-login-remember').checked;
    const errEl = document.getElementById('m-login-error');
    errEl.classList.add('hidden');

    setLoading(true, 'Verificando credenciales...');
    try {
      await login(usuario, clave, remember);
      close();
      showToast(`Bienvenido, ${state.user.nombreCompleto || state.user.usuario}.`, 'success');
      onLoginSuccess();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      setLoading(false);
    }
  });

  regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombreCompleto = document.getElementById('reg-nombre').value.trim();
    const usuario = document.getElementById('reg-usuario').value.trim();
    const clave = document.getElementById('reg-clave').value;
    const clave2 = document.getElementById('reg-clave2').value;
    const errEl = document.getElementById('m-reg-error');
    const okEl = document.getElementById('m-reg-success');

    errEl.classList.add('hidden');
    okEl.classList.add('hidden');

    if (clave !== clave2) {
      errEl.textContent = 'Las claves no coinciden.';
      errEl.classList.remove('hidden');
      return;
    }

    setLoading(true, 'Enviando solicitud...');
    try {
      const result = await registerAccount({
        nombreCompleto,
        visitadorAsociado: nombreCompleto,
        usuario,
        clave
      });
      regForm.reset();
      okEl.textContent = result?.message || 'Solicitud enviada. Esperá la aprobación del administrador.';
      okEl.classList.remove('hidden');
      showToast('Solicitud de cuenta enviada.', 'success');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      setLoading(false);
    }
  });
}
