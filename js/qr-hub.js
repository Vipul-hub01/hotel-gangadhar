/**
 * HOTEL GANGADHAR OS — QR CODE HUB CONTROLLER
 * Renders individual, scannable QR codes for all rooms and restaurant tables.
 */
import { store } from './store.js?v=3';
import { generateQRCodeSVG } from './qrcode.js';

let currentFilter = 'all';

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  bindEvents();
});

function initAuth() {
  const isAuth = sessionStorage.getItem('hg_qrhub_auth') === 'true';
  const lockScreen = document.getElementById('qr-lock-screen');
  const hubContent = document.getElementById('qr-hub-content');

  if (isAuth) {
    lockScreen?.classList.add('hidden');
    hubContent?.classList.remove('hidden');
    renderQRCodes();
  } else {
    lockScreen?.classList.remove('hidden');
    hubContent?.classList.add('hidden');
  }

  const form = document.getElementById('qr-pin-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const pin = document.getElementById('qr-pin-input')?.value?.trim();
    const validPins = (store.state.employees || []).map(emp => String(emp.pin));
    // Also accept default master pins
    validPins.push('1111', '2222', '8888', '9999', '7777', '5555', '3333', '1010', '1234');

    if (validPins.includes(pin)) {
      sessionStorage.setItem('hg_qrhub_auth', 'true');
      lockScreen?.classList.add('hidden');
      hubContent?.classList.remove('hidden');
      renderQRCodes();
      showToast('QR Hub Unlocked Successfully', 'success');
    } else {
      showToast('Invalid Staff PIN. Access Denied.', 'error');
      const input = document.getElementById('qr-pin-input');
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  });

  document.getElementById('qr-lock-now-btn')?.addEventListener('click', () => {
    sessionStorage.removeItem('hg_qrhub_auth');
    lockScreen?.classList.remove('hidden');
    hubContent?.classList.add('hidden');
    const input = document.getElementById('qr-pin-input');
    if (input) input.value = '';
    showToast('QR Hub Locked', 'info');
  });
}

function getOriginUrl() {
  const origin = window.location.origin;
  // If loaded via file://, fallback to localhost:3000
  if (!origin || origin === 'null' || origin.startsWith('file')) {
    return 'http://localhost:3000';
  }
  return origin;
}

function renderQRCodes() {
  const container = document.getElementById('qr-cards-container');
  if (!container) return;

  const origin = getOriginUrl();
  const rooms = store.state.rooms;
  const tables = store.state.tables;
  const items = [];

  // 1. Rooms (301-405)
  if (currentFilter === 'all' || currentFilter === 'rooms') {
    rooms.forEach(r => {
      const type = store.state.roomTypes.find(t => t.id === r.typeId);
      const url = `${origin}/room-portal.html?room=${r.roomNo}`;
      const svg = generateQRCodeSVG(url, 180, 4, '#14382B', '#FFFFFF');
      items.push({
        kind: 'room',
        id: r.roomNo,
        title: `Room ${r.roomNo}`,
        subtitle: `${type?.shortName || 'Mountain Room'} • Floor ${r.floor}`,
        badge: '🛏️ Guest Room Portal',
        badgeClass: 'qr-badge-room',
        url,
        svg,
        features: 'Room Service Food • Housekeeping • Towels & Geyser • Live Folio • Express Checkout'
      });
    });
  }

  // 2. Restaurant Tables (T1-T6)
  if (currentFilter === 'all' || currentFilter === 'tables') {
    tables.forEach(t => {
      const url = `${origin}/room-portal.html?table=${t.id}`;
      const svg = generateQRCodeSVG(url, 180, 4, '#14382B', '#FFFFFF');
      items.push({
        kind: 'table',
        id: t.id,
        title: t.name,
        subtitle: `${t.seats} Seater • Restaurant Floor`,
        badge: '🍽️ Dine-In Table QR',
        badgeClass: 'qr-badge-table',
        url,
        svg,
        features: 'Touchless Digital Menu • Half/Full Plate Orders • Sent Straight to KDS Kitchen'
      });
    });
  }

  container.innerHTML = items.map(item => `
    <div class="qr-card" data-qr-kind="${item.kind}" data-qr-id="${item.id}">
      <span class="qr-badge-type ${item.badgeClass}">${item.badge}</span>
      <h3 class="qr-card-title">${item.title}</h3>
      <div class="qr-card-desc">${item.subtitle}</div>

      <div class="qr-svg-wrap">
        ${item.svg}
      </div>

      <div style="font-size:0.76rem;color:#5A6560;margin-bottom:12px;line-height:1.4;">
        ${item.features}
      </div>

      <div class="qr-url-pill" title="${item.url}">${item.url}</div>

      <div class="qr-actions-row no-print">
        <a href="${item.url}" target="_blank" class="btn btn-primary btn-sm">📱 Open</a>
        <button type="button" class="btn btn-outline btn-sm" data-copy-url="${item.url}">📋 Copy</button>
        <button type="button" class="btn btn-outline btn-sm" data-print-card="${item.id}">🖨️ Standee</button>
      </div>
    </div>
  `).join('');
}

function bindEvents() {
  // Filter tabs
  document.querySelectorAll('.qr-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.qr-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.getAttribute('data-filter');
      renderQRCodes();
    });
  });

  // Action clicks inside cards
  document.getElementById('qr-cards-container')?.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('[data-copy-url]');
    if (copyBtn) {
      const url = copyBtn.getAttribute('data-copy-url');
      navigator.clipboard?.writeText(url).then(() => {
        showToast('QR Code URL copied to clipboard!');
      }).catch(() => {
        prompt('Copy QR Code URL:', url);
      });
      return;
    }

    const printBtn = e.target.closest('[data-print-card]');
    if (printBtn) {
      const cardId = printBtn.getAttribute('data-print-card');
      const cardEl = printBtn.closest('.qr-card');
      if (cardEl) {
        // Open isolated print window
        const win = window.open('', '_blank', 'width=600,height=700');
        win.document.write(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>QR Standee - ${cardId} | Hotel Gangadhar</title>
            <link rel="stylesheet" href="css/tokens.css">
            <style>
              body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #faf7f2; }
              .standee { width: 340px; background: #fff; border: 3px solid #14382B; border-radius: 20px; padding: 32px 24px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.1); }
              .logo { font-size: 1.6rem; font-weight: 700; color: #14382B; font-family: serif; margin-bottom: 4px; }
              .sub { font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; color: #838E89; margin-bottom: 20px; }
              .qr-box { padding: 12px; background: #fff; border: 1px solid #ddd; border-radius: 12px; display: inline-block; margin-bottom: 20px; }
              .hint { font-size: 0.95rem; font-weight: 600; color: #14382B; margin-bottom: 6px; }
              .wifi { font-size: 0.78rem; color: #5A6560; background: #f8f6f1; padding: 6px 12px; border-radius: 999px; display: inline-block; }
            </style>
          </head>
          <body>
            <div class="standee">
              <div class="logo">HOTEL GANGADHAR</div>
              <div class="sub">Tadoli • Chamba • HP</div>
              <h2 style="font-size:1.8rem;color:#14382B;margin:0 0 14px;">${cardEl.querySelector('.qr-card-title').textContent}</h2>
              <div class="qr-box">${cardEl.querySelector('.qr-svg-wrap').innerHTML}</div>
              <div class="hint">Scan with your phone camera</div>
              <p style="font-size:0.85rem;color:#5A6560;margin:0 0 16px;">View Digital Menu • Order Food • 24/7 Room Services</p>
              <div class="wifi">📶 Free Wi-Fi: <strong>Hotel_Gangadhar_Guest</strong></div>
            </div>
            <script>window.onload = () => { window.print(); };</script>
          </body>
          </html>
        `);
        win.document.close();
      }
    }
  });
}
