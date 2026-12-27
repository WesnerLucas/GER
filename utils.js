/**
 * Utilidades compartidas: formato de fechas, clasificación GER, exportación CSV, búsqueda sin acentos y notificaciones.
 */

import { CONFIG } from './config.js';

export const CLASIFICACIONES_GER_INFO = [
  {
    value: 'Regular frecuente',
    desc: 'Miembros que asisten con regularidad (incluyendo participación en línea y recién bautizados en los últimos 12 meses).'
  },
  {
    value: 'Regular no frecuente',
    desc: 'Miembros que asisten ocasionalmente o tienen movilidad reducida / necesidades especiales.'
  },
  {
    value: 'A transferir / Asiste en otra iglesia adventista',
    desc: 'Quienes asisten a otra congregación adventista o están en proceso de traslado.'
  },
  {
    value: 'A rescatar',
    desc: 'Miembros con quienes se trabaja activamente para reconectar mediante visitas, eventos o proyectos.'
  },
  {
    value: 'Desaparecidos / Paradero desconocido',
    desc: 'Quienes no logran identificarse o con quienes ya no hay contacto.'
  }
];

export function getClasificacionesGer() {
  if (Array.isArray(CONFIG.CLASIFICACIONES_GER) && CONFIG.CLASIFICACIONES_GER.length > 0) {
    return CONFIG.CLASIFICACIONES_GER;
  }
  return CLASIFICACIONES_GER_INFO.map(c => c.value);
}

export function formatGerLabel(clasificacion) {
  const s = String(clasificacion || '').trim();
  return s || 'Sin clasificar';
}

export function getGerClass(clasificacion) {
  switch (String(clasificacion || '').trim()) {
    case 'Regular frecuente': return 'ger-frecuente';
    case 'Regular no frecuente': return 'ger-nofrecuente';
    case 'A transferir / Asiste en otra iglesia adventista': return 'ger-transferir';
    case 'A rescatar': return 'ger-rescatar';
    case 'Desaparecidos / Paradero desconocido': return 'ger-desaparecidos';
    default: return 'ger-sinclasificar';
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeText(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function extractIsoFromDisplayDate(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${String(dmyMatch[2]).padStart(2, '0')}-${String(dmyMatch[1]).padStart(2, '0')}`;
  }
  return '';
}

export function calculateAge(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = (today.getMonth() + 1) - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age < 130 ? age : null;
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthRangeIso(offsetMonths = 0) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const last = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { start: fmt(first), end: fmt(last) };
}

export function getLastDaysRangeIso(days = 30) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

export function downloadCsv(filename, headers, rows) {
  const sep = ';';
  const escapeCell = (val) => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ');
    if (s.includes(sep) || s.includes('"') || s.includes(',')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(sep),
    ...rows.map(r => r.map(escapeCell).join(sep))
  ];
  // BOM UTF-8 para que Excel muestre tildes y eñes correctamente
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 100);
}

export function splitVisitadores(str) {
  return String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function getEstadoClass(estado) {
  switch (estado) {
    case 'Visitado': return 'badge-visitado';
    case 'A visitar': return 'badge-avisitar';
    case 'Visita no realizada': return 'badge-norealizada';
    default: return 'badge-sinvisitar';
  }
}

export function formatRoleLabel(rol) {
  if (rol === 'admin') return 'Admin';
  if (rol === 'visitador') return 'Visitador';
  if (rol === 'visitante') return 'Autorizado';
  return 'Acceso público';
}

export function buildWhatsAppUrl(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 7) return null;

  if (digits.startsWith('540')) {
    digits = '549' + digits.slice(3);
  } else if (digits.startsWith('54') && !digits.startsWith('549') && digits.length === 12) {
    digits = '549' + digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = '549' + digits.slice(1);
  } else if (digits.length === 10) {
    digits = '549' + digits;
  }
  return `https://wa.me/${digits}`;
}

export function buildTelUrl(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return cleaned.length >= 7 ? `tel:${cleaned}` : null;
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 260);
  }, 3600);
}

export function setLoading(visible, text = 'Sincronizando con Drive...') {
  const overlay = document.getElementById('loading-overlay');
  const label = document.getElementById('loading-text');
  if (!overlay) return;
  if (label) label.textContent = text;
  overlay.classList.toggle('hidden', !visible);
}
