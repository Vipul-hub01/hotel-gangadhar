/**
 * HOTEL GANGADHAR OS — STAFF OPERATIONS CONTROLLER (S1 – S12)
 */
import { store, todayStr, nowISO, ROLE_DEFAULT_PERMISSIONS } from './store.js?v=3';
import { calculateStayQuote, calculateOrderTotals, computeFolioSummary, formatINR, getDishPricing } from './tariff-engine.js';
import {
  renderRoomsAndCategoriesEditor,
  renderRestaurantAndTablesEditor,
  renderInventoryAndSuppliersEditor
} from './config-manager.js';
import { printBookingInvoice, printOrderReceipt } from './invoice-printer.js';

let currentStaff = null;
let activeView = 'dashboard';
let kdsSoundEnabled = true;
let lastKnownOrderCount = store.state.orders.length;

// POS State
let posMode = 'Dine-In';
let posTableId = 'T1';
let posRoomNo = '301';
let posCart = [];
let posHeldOrders = [];
let posDiscountPct = 0;
let posSelectedCategory = 'All';
let posActiveSubView = 'tables'; // Direct Table Management by default!
let mgmtSelectedTableId = 'T3';
let mgmtTableFilter = 'All';
let mgmtServerFilter = 'All';
let mgmtGstEnabled = true;
let posClockInterval = null;

const ROLE_DEFAULT_VIEW = {
  'Receptionist': 'dashboard',
  'Manager': 'dashboard',
  'Restaurant Manager': 'pos',
  'Cashier': 'pos',
  'Waiter': 'pos',
  'Chef': 'kds',
  'Kitchen': 'kds',
  'Housekeeping': 'housekeeping',
  'Restaurant Staff': 'pos',
  'Maintenance': 'maintenance',
  'Accountant': 'closing'
};

const ROLE_ALLOWED_VIEWS = {
  'Receptionist': ['dashboard', 'reservations', 'rooms', 'frontdesk', 'requests', 'closing'],
  'Manager': ['dashboard', 'reservations', 'rooms', 'frontdesk', 'pos', 'kds', 'housekeeping', 'requests', 'maintenance', 'inventory', 'shifts', 'closing', 'manage_config'],
  'Restaurant Manager': ['pos', 'kds', 'shifts', 'inventory', 'manage_config', 'closing'],
  'Cashier': ['pos', 'closing'],
  'Waiter': ['pos', 'requests'],
  'Chef': ['kds', 'inventory'],
  'Kitchen': ['kds', 'inventory'],
  'Housekeeping': ['housekeeping', 'rooms', 'requests'],
  'Restaurant Staff': ['pos', 'kds', 'requests'],
  'Maintenance': ['maintenance', 'rooms'],
  'Accountant': ['closing', 'reservations', 'inventory', 'shifts']
};

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function playKdsChime() {
  if (!kdsSoundEnabled) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch (e) { /* audio blocked until user gesture */ }
}

// =========================================================================
// INVENTORY DEDUCTION & REVERSAL (S6 / S9)
// =========================================================================
function adjustInventoryForOrder(order, direction = -1) {
  // direction: -1 deduct on kitchen accept; +1 reverse on cancellation
  order.items.forEach(line => {
    const menuItem = store.state.menuItems.find(m => m.id === line.itemId);
    if (!menuItem || !menuItem.recipe) return;
    menuItem.recipe.forEach(ing => {
      const inv = store.state.inventory.find(i => i.id === ing.invId);
      if (inv) {
        inv.stock = Math.max(0, Number((inv.stock + direction * ing.qty * line.qty).toFixed(2)));
        if (inv.stock <= inv.minStock && direction < 0) {
          store.pushNotification('Manager', `Low Stock Alert: ${inv.name} (${inv.stock} ${inv.unit} left)`);
        }
      }
    });
  });
}

// =========================================================================
// INITIALIZATION & S1 LOGIN
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  populateLoginSelect();
  bindGlobalEvents();

  if (window.location.hash === '#kds') {
    const chef = store.state.employees.find(e => e.role === 'Kitchen');
    if (chef) loginAs(chef);
  }

  store.subscribe((state, meta) => {
    if (state.orders.length > lastKnownOrderCount) {
      playKdsChime();
      showToast('🔔 New Kitchen Order Received!', 'warn');
    }
    lastKnownOrderCount = state.orders.length;
    if (currentStaff) {
      const latestEmp = state.employees.find(e => e.id === currentStaff.id);
      if (latestEmp) {
        currentStaff = latestEmp;
        applyStaffPermissions(latestEmp);
      }
      updateSidebarBadges();
      renderActiveView();
    }
  });
});

function populateLoginSelect() {
  const sel = document.getElementById('login-employee-select');
  if (!sel) return;
  sel.innerHTML = store.state.employees.filter(e => e.active).map(e =>
    `<option value="${e.id}">${e.name} — ${e.role} (PIN: ${e.pin})</option>`
  ).join('');
  sel.addEventListener('change', () => {
    const emp = store.state.employees.find(e => e.id === sel.value);
    if (emp) document.getElementById('login-pin').value = emp.pin;
  });
}

function applyStaffPermissions(emp) {
  const allowed = emp.permissions || ROLE_DEFAULT_PERMISSIONS[emp.role] || ['dashboard'];
  document.querySelectorAll('#staff-sidebar-nav .nav-item').forEach(btn => {
    const v = btn.getAttribute('data-view');
    btn.classList.toggle('hidden', !allowed.includes(v));
  });
}

function loginAs(emp) {
  currentStaff = emp;
  document.getElementById('staff-login-screen').classList.add('hidden');
  document.getElementById('staff-app-shell').classList.remove('hidden');
  document.getElementById('staff-mobile-nav').classList.remove('hidden');
  document.getElementById('active-staff-badge').textContent = `${emp.name} (${emp.role})`;
  document.getElementById('sidebar-role-label').textContent = emp.role;

  applyStaffPermissions(emp);

  activeView = ROLE_DEFAULT_VIEW[emp.role] || 'dashboard';
  store.logAudit(emp.name, emp.role, 'STAFF_LOGIN', `Signed into Staff OS as ${emp.role}`);
  store.save({ action: 'STAFF_LOGIN' });
  switchView(activeView);
}

function switchView(view) {
  activeView = view;
  document.querySelectorAll('#staff-sidebar-nav .nav-item').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-view') === view);
  });
  const titles = {
    dashboard: 'S2 • Reception Dashboard & Live Room Board',
    reservations: 'S3 • Reservation Management & OTA Reconciliation',
    rooms: 'S2 • 10-Room Live Visual Board',
    frontdesk: 'S4 • Check-In & Checkout Desk',
    pos: 'S5 • Restaurant POS & Table Management',
    kds: 'S6 • Kitchen Display System (KDS)',
    housekeeping: 'S7 • Housekeeping Management',
    requests: 'S8 • Guest Request & Service Desk',
    maintenance: 'S10 • Maintenance Management',
    inventory: 'S9 • Inventory & Stock Management',
    shifts: 'S11 • Staff Attendance & Shifts',
    closing: 'S12 • Shift Reports & Cash Closing',
    manage_config: 'Manager Customization • Rooms, Tables, Menu & Inventory'
  };
  document.getElementById('staff-view-title').textContent = titles[view] || 'Staff Portal';
  updateSidebarBadges();
  renderActiveView();
}

function updateSidebarBadges() {
  const s = store.state;
  const setCnt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
  setCnt('cnt-res', s.bookings.filter(b => ['Pending', 'Confirmed', 'CheckedIn'].includes(b.status)).length);
  setCnt('cnt-kds', s.orders.filter(o => ['New', 'Accepted', 'Preparing'].includes(o.status)).length);
  setCnt('cnt-hk', s.housekeepingTasks.filter(t => t.status !== 'Completed').length);
  setCnt('cnt-sr', s.serviceRequests.filter(r => r.status !== 'Completed').length);
  setCnt('cnt-mt', s.maintenanceTickets.filter(m => m.status !== 'Resolved').length);
}

function renderActiveView() {
  const container = document.getElementById('staff-view-container');
  if (!container) return;
  container.classList.remove('view-transition-in');
  void container.offsetWidth; // force DOM reflow for transition animation
  container.classList.add('view-transition-in');
  switch (activeView) {
    case 'dashboard': renderDashboard(container); break;
    case 'reservations': renderReservations(container); break;
    case 'rooms': renderRoomBoardPanel(container); break;
    case 'frontdesk': renderFrontDesk(container); break;
    case 'pos': renderPOS(container); break;
    case 'kds': renderKDS(container); break;
    case 'housekeeping': renderHousekeeping(container); break;
    case 'requests': renderServiceRequests(container); break;
    case 'maintenance': renderMaintenance(container); break;
    case 'inventory': renderInventory(container); break;
    case 'shifts': renderShifts(container); break;
    case 'closing': renderShiftClosing(container); break;
    case 'manage_config': renderManagerConfig(container); break;
  }
}

let mgrCfgTab = 'rooms';
function renderManagerConfig(el) {
  el.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
      <button type="button" class="btn btn-sm ${mgrCfgTab === 'rooms' ? 'btn-primary' : 'btn-outline'}" data-mcfg="rooms">🛏️ Rooms & Categories</button>
      <button type="button" class="btn btn-sm ${mgrCfgTab === 'restaurant' ? 'btn-primary' : 'btn-outline'}" data-mcfg="restaurant">🍽️ Tables & Kitchen Menu</button>
      <button type="button" class="btn btn-sm ${mgrCfgTab === 'inventory' ? 'btn-primary' : 'btn-outline'}" data-mcfg="inventory">📦 Inventory Items</button>
    </div>
    <div id="mgr-cfg-body"></div>
  `;
  el.querySelectorAll('[data-mcfg]').forEach(b => b.addEventListener('click', () => {
    mgrCfgTab = b.getAttribute('data-mcfg');
    renderManagerConfig(el);
  }));
  const body = el.querySelector('#mgr-cfg-body');
  if (mgrCfgTab === 'rooms') renderRoomsAndCategoriesEditor(body, currentStaff.name, currentStaff.role, showToast);
  else if (mgrCfgTab === 'restaurant') renderRestaurantAndTablesEditor(body, currentStaff.name, currentStaff.role, showToast);
  else renderInventoryAndSuppliersEditor(body, currentStaff.name, currentStaff.role, showToast);
}

// =========================================================================
// S2: RECEPTION DASHBOARD & 10-ROOM VISUAL BOARD
// =========================================================================
function renderDashboard(el) {
  const s = store.state;
  const today = todayStr(0);
  const arrivals = s.bookings.filter(b => b.checkIn === today && ['Pending', 'Confirmed'].includes(b.status)).length;
  const departures = s.bookings.filter(b => b.checkOut === today && b.status === 'CheckedIn').length;
  const occupied = s.rooms.filter(r => r.status === 'Occupied').length;
  const available = s.rooms.filter(r => r.status === 'Available').length;
  const pendingRes = s.bookings.filter(b => b.status === 'Pending').length;
  const expectedPayments = s.bookings
    .filter(b => ['Confirmed', 'CheckedIn'].includes(b.status))
    .reduce((sum, b) => sum + computeFolioSummary(b).balanceDue, 0);

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Today's Arrivals</div><div class="kpi-val">${arrivals}</div><div class="kpi-sub">Pending Check-ins</div></div>
      <div class="kpi-card"><div class="kpi-label">Today's Departures</div><div class="kpi-val">${departures}</div><div class="kpi-sub">Pending Checkouts</div></div>
      <div class="kpi-card"><div class="kpi-label">Occupied Rooms</div><div class="kpi-val">${occupied} / ${s.rooms.length}</div><div class="kpi-sub">Live occupancy</div></div>
      <div class="kpi-card"><div class="kpi-label">Available Rooms</div><div class="kpi-val">${available}</div><div class="kpi-sub">Inspected & Ready</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Bookings</div><div class="kpi-val">${pendingRes}</div><div class="kpi-sub">Awaiting confirmation</div></div>
      <div class="kpi-card"><div class="kpi-label">Expected Payments</div><div class="kpi-val">${formatINR(expectedPayments)}</div><div class="kpi-sub">Open folio balances</div></div>
    </div>
    <div id="dash-room-board"></div>
    <div class="panel-card">
      <div class="panel-head"><h3>Recent Notifications & Live Activity</h3></div>
      ${s.notifications.slice(0, 6).map(n => `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed var(--border);font-size:0.85rem;">
          <span><span class="badge badge-info">${n.target}</span> ${n.message}</span>
          <small style="color:var(--text-muted);">${new Date(n.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
        </div>
      `).join('')}
    </div>
  `;
  renderRoomBoardPanel(document.getElementById('dash-room-board'));
}

function renderRoomBoardPanel(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>Live 10-Room Allocation Board (Click room for quick action)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:0.75rem;">
          <span class="badge badge-ok">Available</span>
          <span class="badge badge-danger">Occupied</span>
          <span class="badge badge-info">Reserved</span>
          <span class="badge badge-warn">Dirty / Cleaning</span>
          <span class="badge badge-neutral">Maintenance</span>
        </div>
      </div>
      <div class="room-board-grid">
        ${s.rooms.map(r => {
          const type = s.roomTypes.find(t => t.id === r.typeId);
          const activeB = s.bookings.find(b => b.roomNo === r.roomNo && ['CheckedIn', 'Confirmed'].includes(b.status));
          const badgeCls = r.status === 'Available' ? 'badge-ok' : r.status === 'Occupied' ? 'badge-danger' : r.status === 'Reserved' ? 'badge-info' : r.status === 'Dirty' || r.status === 'Cleaning' ? 'badge-warn' : 'badge-neutral';
          return `
            <div class="room-tile st-${r.status}" data-room-tile="${r.roomNo}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:1.05rem;">Room ${r.roomNo}</strong>
                <span class="badge ${badgeCls}">${r.status}</span>
              </div>
              <div style="font-size:0.78rem;color:var(--text-muted);">Floor ${r.floor} • ${type?.shortName}</div>
              <div style="font-size:0.8rem;font-weight:600;color:var(--forest);min-height:18px;">${activeB ? activeB.guestName : r.notes}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);">HK: ${r.hkStatus} • QR: ${r.qrToken}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  el.querySelectorAll('[data-room-tile]').forEach(tile => {
    tile.addEventListener('click', () => openRoomQuickModal(tile.getAttribute('data-room-tile')));
  });
}

function openRoomQuickModal(roomNo) {
  const r = store.state.rooms.find(x => x.roomNo === roomNo);
  const booking = store.state.bookings.find(b => b.roomNo === roomNo && ['CheckedIn', 'Confirmed', 'Pending'].includes(b.status));
  const body = document.getElementById('staff-modal-body');
  document.getElementById('staff-modal-title').textContent = `Room ${roomNo} Management`;
  body.innerHTML = `
    <p><strong>Status:</strong> ${r.status} • <strong>Housekeeping:</strong> ${r.hkStatus} • <strong>QR Token:</strong> <code>${r.qrToken}</code></p>
    ${booking ? `<div class="panel-card" style="background:var(--ivory);">
      <strong>Active Booking: ${booking.id} (${booking.guestName})</strong><br>
      <small>${booking.checkIn} → ${booking.checkOut} • Status: ${booking.status} • Balance: ${formatINR(computeFolioSummary(booking).balanceDue)}</small>
    </div>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
      <a href="room-portal.html?room=${roomNo}&token=${r.qrToken}" target="_blank" class="btn btn-gold btn-sm">📱 Open Room QR Portal</a>
      ${booking && booking.status === 'Confirmed' ? `<button type="button" class="btn btn-primary btn-sm" id="qm-checkin">Check In Guest</button>` : ''}
      ${booking && booking.status === 'CheckedIn' ? `<button type="button" class="btn btn-danger btn-sm" id="qm-checkout">Open Checkout & Folio</button>` : ''}
      <button type="button" class="btn btn-outline btn-sm" id="qm-mark-clean">Mark Inspected / Available</button>
      <button type="button" class="btn btn-outline btn-sm" id="qm-mark-maint">Toggle Maintenance</button>
    </div>
  `;
  document.getElementById('staff-modal').classList.remove('hidden');

  document.getElementById('qm-checkin')?.addEventListener('click', () => {
    document.getElementById('staff-modal').classList.add('hidden');
    openCheckInModal(booking.id);
  });
  document.getElementById('qm-checkout')?.addEventListener('click', () => {
    document.getElementById('staff-modal').classList.add('hidden');
    openCheckoutModal(booking.id);
  });
  document.getElementById('qm-mark-clean')?.addEventListener('click', () => {
    r.status = 'Available';
    r.hkStatus = 'Inspected';
    store.logAudit(currentStaff.name, currentStaff.role, 'ROOM_READY', `Marked Room ${roomNo} Available & Inspected`);
    store.save({ action: 'ROOM_READY' });
    document.getElementById('staff-modal').classList.add('hidden');
    showToast(`Room ${roomNo} is now Available & Inspected.`);
  });
  document.getElementById('qm-mark-maint')?.addEventListener('click', () => {
    r.status = r.status === 'Maintenance' ? 'Available' : 'Maintenance';
    store.logAudit(currentStaff.name, currentStaff.role, 'ROOM_MAINT', `Set Room ${roomNo} to ${r.status}`);
    store.save({ action: 'ROOM_MAINT' });
    document.getElementById('staff-modal').classList.add('hidden');
  });
}

// =========================================================================
// S3: RESERVATION MANAGEMENT & WALK-IN
// =========================================================================
function renderReservations(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>All Reservations (Direct, Walk-in, WhatsApp & OTA)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="res-add-btn">+ New / OTA / Walk-In Booking</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Booking ID</th><th>Guest</th><th>Room</th><th>Dates</th><th>Source</th><th>Status</th><th>Balance</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${s.bookings.map(b => {
              const bal = computeFolioSummary(b).balanceDue;
              return `
                <tr>
                  <td><strong>${b.id}</strong></td>
                  <td>${b.guestName}<br><small style="color:var(--text-muted);">${b.mobile}</small></td>
                  <td>Room ${b.roomNo}</td>
                  <td>${b.checkIn} → ${b.checkOut} (${b.nights}N)</td>
                  <td><span class="badge badge-neutral">${b.source}</span></td>
                  <td><span class="badge ${b.status === 'CheckedIn' ? 'badge-ok' : b.status === 'Confirmed' ? 'badge-info' : b.status === 'Cancelled' ? 'badge-danger' : 'badge-warn'}">${b.status}</span></td>
                  <td><strong>${formatINR(bal)}</strong></td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${['Pending', 'Confirmed'].includes(b.status) ? `<button type="button" class="btn btn-primary btn-sm" data-act-checkin="${b.id}">Check In</button>` : ''}
                    ${b.status === 'CheckedIn' ? `<button type="button" class="btn btn-gold btn-sm" data-act-checkout="${b.id}">Checkout</button>` : ''}
                    <button type="button" class="btn btn-outline btn-sm" data-act-print="${b.id}" title="Print A4 Tax Invoice or 80mm Thermal Receipt">🖨️ Bill</button>
                    ${['Pending', 'Confirmed'].includes(b.status) ? `<button type="button" class="btn btn-danger btn-sm" data-act-cancel="${b.id}">Cancel</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('res-add-btn')?.addEventListener('click', openWalkInModal);
  el.querySelectorAll('[data-act-checkin]').forEach(btn => btn.addEventListener('click', () => openCheckInModal(btn.getAttribute('data-act-checkin'))));
  el.querySelectorAll('[data-act-checkout]').forEach(btn => btn.addEventListener('click', () => openCheckoutModal(btn.getAttribute('data-act-checkout'))));
  el.querySelectorAll('[data-act-print]').forEach(btn => btn.addEventListener('click', () => printBookingInvoice(btn.getAttribute('data-act-print'))));
  el.querySelectorAll('[data-act-cancel]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-act-cancel');
    const b = store.state.bookings.find(x => x.id === id);
    if (!b || !confirm(`Cancel ${id}?`)) return;
    b.status = 'Cancelled';
    const rm = store.state.rooms.find(r => r.roomNo === b.roomNo);
    if (rm && rm.status === 'Reserved') rm.status = 'Available';
    store.logAudit(currentStaff.name, currentStaff.role, 'CANCEL_BOOKING', `Cancelled ${id}`);
    store.save({ action: 'CANCEL_BOOKING' });
  }));
}

function openWalkInModal() {
  const avail = store.getAvailableRooms('all', todayStr(0), todayStr(1));
  const body = document.getElementById('staff-modal-body');
  document.getElementById('staff-modal-title').textContent = 'New Walk-In / Phone / OTA Reservation';
  body.innerHTML = `
    <form id="walkin-form" style="display:grid;gap:12px;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Guest Name *</label><input id="wi-name" class="field-input" style="width:100%;" required></div>
        <div><label>Mobile *</label><input id="wi-mobile" class="field-input" style="width:100%;" required></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
        <div><label>Check-In</label><input type="date" id="wi-ci" class="field-input" style="width:100%;" value="${todayStr(0)}" required></div>
        <div><label>Check-Out</label><input type="date" id="wi-co" class="field-input" style="width:100%;" value="${todayStr(1)}" required></div>
        <div><label>Source</label>
          <select id="wi-src" class="field-input" style="width:100%;">
            <option>Walk-in</option><option>Phone</option><option>WhatsApp</option><option>Booking.com</option><option>Agoda</option>
          </select>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Assign Available Room</label>
          <select id="wi-room" class="field-input" style="width:100%;">
            ${avail.map(r => `<option value="${r.roomNo}">Room ${r.roomNo} (${r.typeId})</option>`).join('')}
          </select>
        </div>
        <div><label>Advance Paid (₹)</label><input type="number" id="wi-adv" class="field-input" style="width:100%;" value="0"></div>
      </div>
      <button type="submit" class="btn btn-primary" ${avail.length === 0 ? 'disabled' : ''}>Create Reservation</button>
    </form>
  `;
  document.getElementById('staff-modal').classList.remove('hidden');

  document.getElementById('walkin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const roomNo = document.getElementById('wi-room').value;
    const room = store.state.rooms.find(r => r.roomNo === roomNo);
    const ci = document.getElementById('wi-ci').value;
    const co = document.getElementById('wi-co').value;
    const adv = Number(document.getElementById('wi-adv').value) || 0;
    const quote = calculateStayQuote(store.state, { roomTypeId: room.typeId, checkIn: ci, checkOut: co, adults: 2 });

    store.state.meta.bookingCounter += 1;
    const id = `HG-${store.state.meta.bookingCounter}`;
    const folio = [
      { id: 'f-' + Date.now() + '-1', date: todayStr(0), type: 'Room', desc: `${quote.roomType.name} (${roomNo}) × ${quote.nights}N`, amount: quote.roomBaseTotal, paid: false },
      { id: 'f-' + Date.now() + '-2', date: todayStr(0), type: 'Tax', desc: 'GST (12%)', amount: quote.tax, paid: false }
    ];
    if (adv > 0) folio.push({ id: 'f-' + Date.now() + '-3', date: todayStr(0), type: 'Payment', desc: 'Advance at Desk', amount: -adv, paid: true });

    store.state.bookings.unshift({
      id, roomNo, roomTypeId: room.typeId,
      guestName: document.getElementById('wi-name').value.trim(),
      mobile: document.getElementById('wi-mobile').value.trim(),
      email: '', adults: 2, children: 0, checkIn: ci, checkOut: co, nights: quote.nights,
      source: document.getElementById('wi-src').value,
      status: 'Confirmed', arrivalTime: 'Walk-in',
      extras: { breakfast: false, extraBed: false, earlyCheckIn: false, lateCheckOut: false },
      pricing: { roomSubtotal: quote.roomBaseTotal, extrasSubtotal: 0, discount: 0, tax: quote.tax, grandTotal: quote.grandTotal },
      paidAmount: adv, paymentMethod: 'Cash', couponCode: '', notes: 'Created by Staff',
      registration: { completed: false }, folio, createdAt: nowISO()
    });
    if (ci === todayStr(0)) room.status = 'Reserved';
    store.logAudit(currentStaff.name, currentStaff.role, 'NEW_BOOKING', `Created ${id} (${roomNo}) via ${document.getElementById('wi-src').value}`);
    store.save({ action: 'NEW_BOOKING' });
    document.getElementById('staff-modal').classList.add('hidden');
    showToast(`Reservation ${id} created for Room ${roomNo}.`);
  });
}

// =========================================================================
// S4: CHECK-IN & CHECKOUT DESK
// =========================================================================
function renderFrontDesk(el) {
  const s = store.state;
  const checkIns = s.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status));
  const inHouse = s.bookings.filter(b => b.status === 'CheckedIn');
  el.innerHTML = `
    <div class="pos-grid">
      <div class="panel-card">
        <div class="panel-head"><h3>Pending Check-Ins (${checkIns.length})</h3></div>
        ${checkIns.map(b => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
            <div><strong>${b.guestName}</strong> (${b.id})<br><small>Room ${b.roomNo} • ${b.checkIn} → ${b.checkOut}</small></div>
            <button type="button" class="btn btn-primary btn-sm" data-fd-ci="${b.id}">Verify & Check In</button>
          </div>
        `).join('') || '<p style="color:var(--text-muted);">No pending check-ins.</p>'}
      </div>
      <div class="panel-card">
        <div class="panel-head"><h3>In-House Guests (${inHouse.length})</h3></div>
        ${inHouse.map(b => {
          const bal = computeFolioSummary(b).balanceDue;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
              <div><strong>Room ${b.roomNo} — ${b.guestName}</strong><br><small>Balance: ${formatINR(bal)}</small></div>
              <button type="button" class="btn btn-gold btn-sm" data-fd-co="${b.id}">Folio & Checkout</button>
            </div>
          `;
        }).join('') || '<p style="color:var(--text-muted);">No in-house guests.</p>'}
      </div>
    </div>
  `;
  el.querySelectorAll('[data-fd-ci]').forEach(btn => btn.addEventListener('click', () => openCheckInModal(btn.getAttribute('data-fd-ci'))));
  el.querySelectorAll('[data-fd-co]').forEach(btn => btn.addEventListener('click', () => openCheckoutModal(btn.getAttribute('data-fd-co'))));
}

function openCheckInModal(bookingId) {
  const b = store.state.bookings.find(x => x.id === bookingId);
  if (!b) return;
  const reg = b.registration || {};
  document.getElementById('staff-modal-title').textContent = `Check-In Desk • ${b.id} (Room ${b.roomNo})`;
  document.getElementById('staff-modal-body').innerHTML = `
    <form id="fd-checkin-form" style="display:grid;gap:12px;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>ID Type</label><input id="ci-idtype" class="field-input" style="width:100%;" value="${reg.idType || 'Aadhaar Card'}" required></div>
        <div><label>ID Number *</label><input id="ci-idnum" class="field-input" style="width:100%;" value="${reg.idNumber || ''}" required></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Vehicle Reg. No.</label><input id="ci-veh" class="field-input" style="width:100%;" value="${reg.vehicleNo || ''}"></div>
        <div><label>Collect Advance Now (₹)</label><input type="number" id="ci-pay" class="field-input" style="width:100%;" value="0"></div>
      </div>
      <button type="submit" class="btn btn-primary">Complete Check-In & Activate Room ${b.roomNo} QR</button>
    </form>
  `;
  document.getElementById('staff-modal').classList.remove('hidden');

  document.getElementById('fd-checkin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const pay = Number(document.getElementById('ci-pay').value) || 0;
    b.registration = {
      completed: true,
      idType: document.getElementById('ci-idtype').value,
      idNumber: document.getElementById('ci-idnum').value,
      vehicleNo: document.getElementById('ci-veh').value,
      nationality: reg.nationality || 'Indian',
      address: reg.address || '',
      verifiedBy: currentStaff.name,
      consent: true
    };
    if (pay > 0) {
      b.paidAmount += pay;
      b.folio.push({ id: 'f-' + Date.now(), date: todayStr(0), type: 'Payment', desc: 'Check-In Advance Collected', amount: -pay, paid: true });
    }
    b.status = 'CheckedIn';
    const rm = store.state.rooms.find(r => r.roomNo === b.roomNo);
    if (rm) rm.status = 'Occupied';
    store.logAudit(currentStaff.name, currentStaff.role, 'CHECK_IN', `Checked in ${b.guestName} to Room ${b.roomNo}`);
    store.save({ action: 'CHECK_IN' });
    document.getElementById('staff-modal').classList.add('hidden');
    showToast(`Room ${b.roomNo} Checked In & QR Portal Activated!`);
  });
}

function openCheckoutModal(bookingId) {
  const b = store.state.bookings.find(x => x.id === bookingId);
  if (!b) return;
  const folio = computeFolioSummary(b);
  document.getElementById('staff-modal-title').textContent = `Unified Guest Folio & Checkout • ${b.id}`;
  document.getElementById('staff-modal-body').innerHTML = `
    <div style="margin-bottom:12px;">
      <strong>${b.guestName}</strong> • Room ${b.roomNo} • ${b.checkIn} → ${b.checkOut}
    </div>
    <div style="max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--r-sm);padding:10px;margin-bottom:12px;">
      ${b.folio.map(f => `
        <div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed var(--border);font-size:0.85rem;">
          <span>[${f.type}] ${f.desc}</span>
          <strong>${f.amount < 0 ? '-' : ''}${formatINR(Math.abs(f.amount))}</strong>
        </div>
      `).join('')}
    </div>
    <div style="display:flex;justify-content:space-between;font-size:1.1rem;font-weight:700;margin-bottom:14px;">
      <span>Balance Due:</span>
      <span style="color:${folio.balanceDue > 0 ? 'var(--danger)' : 'var(--ok)'};">${formatINR(folio.balanceDue)}</span>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">
      ${folio.balanceDue > 0 ? `
        <select id="co-pay-method" class="field-input"><option>UPI</option><option>Cash</option><option>Card</option></select>
        <button type="button" class="btn btn-gold btn-sm" id="co-collect-btn">Collect ${formatINR(folio.balanceDue)}</button>
      ` : ''}
      <button type="button" class="btn btn-outline btn-sm" id="co-print-invoice-btn">🖨️ Print Receipt (A4 / Thermal)</button>
      <button type="button" class="btn btn-primary btn-sm" id="co-finalize-btn" ${folio.balanceDue > 0 ? 'disabled title="Collect balance first"' : ''}>Finalize Checkout & Send to Housekeeping</button>
    </div>
  `;
  document.getElementById('staff-modal').classList.remove('hidden');

  document.getElementById('co-print-invoice-btn')?.addEventListener('click', () => {
    printBookingInvoice(b.id);
  });

  document.getElementById('co-collect-btn')?.addEventListener('click', () => {
    const method = document.getElementById('co-pay-method').value;
    b.folio.push({ id: 'f-' + Date.now(), date: todayStr(0), type: 'Payment', desc: `Final Settlement (${method})`, amount: -folio.balanceDue, paid: true });
    b.paidAmount += folio.balanceDue;
    store.logAudit(currentStaff.name, currentStaff.role, 'PAYMENT_COLLECTED', `Collected ${formatINR(folio.balanceDue)} via ${method} for ${b.id}`);
    store.save({ action: 'PAYMENT_COLLECTED' });
    openCheckoutModal(b.id);
  });

  document.getElementById('co-finalize-btn')?.addEventListener('click', () => {
    b.status = 'CheckedOut';
    const rm = store.state.rooms.find(r => r.roomNo === b.roomNo);
    if (rm) {
      rm.status = 'Dirty';
      rm.hkStatus = 'Dirty';
    }
    store.state.housekeepingTasks.unshift({
      id: 'HK-' + Date.now(), roomNo: b.roomNo, type: 'Checkout Cleaning', priority: 'High',
      assignedTo: 'Sunita Devi', status: 'Pending', dueTime: 'Immediate',
      checklist: { bathroom: false, bedsheet: false, towels: false, toiletries: false, inspection: false },
      notes: `Auto-created on checkout of ${b.id}`, supervisorApproved: false
    });
    store.pushNotification('Housekeeping', `Room ${b.roomNo} Checked Out → Checkout Cleaning Task Created`);
    store.logAudit(currentStaff.name, currentStaff.role, 'CHECK_OUT', `Checked out ${b.id} (Room ${b.roomNo})`);
    store.save({ action: 'CHECK_OUT' });
    document.getElementById('staff-modal').classList.add('hidden');
    showToast(`Checked out ${b.id}! Room ${b.roomNo} sent to Housekeeping.`);
  });
}

// =========================================================================
// S5: RESTAURANT POS & TABLE MANAGEMENT
// =========================================================================
function renderPOS(el) {
  const s = store.state;

  if (posActiveSubView === 'billing') {
    renderPOSBilling(el, s);
  } else if (posActiveSubView === 'orders') {
    renderPOSOrders(el, s);
  } else if (posActiveSubView === 'staff') {
    renderPOSStaff(el, s);
  } else {
    // DIRECT TABLE MANAGEMENT (INTERMEDIATE DASHBOARD REMOVED)
    renderPOSTables(el, s);
  }
}

// =========================================================================
// 1. RESTAURANT POS DASHBOARD (MATCHING OFFICIAL TERMINAL LAYOUT)
// =========================================================================
function renderPOSDashboard(el, s) {
  const today = todayStr(0);
  const todaysOrders = s.orders.filter(o => o.createdAt && o.createdAt.startsWith(today));
  const settledOrders = todaysOrders.filter(o => o.paymentStatus === 'Paid' || o.paymentStatus === 'Room Bill');
  const todaySales = settledOrders.reduce((sum, o) => sum + (o.total || 0), 0);

  const totalTablesCount = s.tables.length;
  const occupiedTables = s.tables.filter(t => t.status === 'Occupied');
  const occupiedCount = occupiedTables.length;
  const availableCount = totalTablesCount - occupiedCount;

  const recentBills = [...s.orders].filter(o => o.paymentStatus === 'Paid' || o.status === 'Completed').slice(0, 3);
  if (recentBills.length === 0 && s.orders.length > 0) {
    recentBills.push(...s.orders.slice(0, 3));
  }
  const lastBill = recentBills[0] || null;

  // Format dynamic greeting & live date
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good Morning!' : hour < 17 ? 'Good Afternoon!' : 'Good Evening!';
  const dateStr = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  el.innerHTML = `
    <div class="pos-terminal-dark tab-content-animate">
      <!-- Top Header Row -->
      <div class="pos-dark-header">
        <div class="pos-greeting-col">
          <div class="pos-sun-icon">☀️</div>
          <div>
            <h2 class="pos-greeting-title">${greeting}</h2>
            <div class="pos-greeting-sub">Have a great day at Hotel Gangadhar Kitchen & Restaurant</div>
          </div>
        </div>

        <div class="pos-header-pills">
          <span class="pos-meta-pill">📅 ${dateStr}</span>
          <span class="pos-meta-pill" id="pos-live-clock">🕒 ${timeStr}</span>
          <span class="pos-meta-pill sync-pill"><span class="pos-sync-dot"></span> Live Sync</span>
          <button type="button" class="pos-header-btn" id="pos-nav-reservations">📅 Reservations</button>
          <span class="pos-meta-pill">🛎️ Online</span>
          <button type="button" class="pos-header-btn btn-gold-pill" id="pos-nav-operations">⚙️ Operations</button>
        </div>
      </div>

      <!-- Welcome Toast Notification Banner -->
      <div class="pos-toast-banner">
        <span>🔔</span>
        <span>Welcome to Hotel Gangadhar Restaurant POS Terminal • Live Dining & KOT Engine</span>
      </div>

      <!-- 4 KPI Stat Cards Row -->
      <div class="pos-kpi-grid">
        <div class="pos-kpi-card accent-gold">
          <div class="pos-kpi-top">
            <span class="pos-kpi-icon">🍴</span>
            <span class="pos-kpi-badge">↑ 0%</span>
          </div>
          <div>
            <div class="pos-kpi-val">${formatINR(todaySales)}</div>
            <div class="pos-kpi-title">Today's Sales</div>
          </div>
        </div>

        <div class="pos-kpi-card">
          <div class="pos-kpi-top">
            <span class="pos-kpi-icon">👥</span>
          </div>
          <div>
            <div class="pos-kpi-val">${occupiedCount}</div>
            <div class="pos-kpi-title">Occupied Tables</div>
          </div>
        </div>

        <div class="pos-kpi-card accent-emerald">
          <div class="pos-kpi-top">
            <span class="pos-kpi-icon">🪑</span>
          </div>
          <div>
            <div class="pos-kpi-val">${availableCount}</div>
            <div class="pos-kpi-title">Available Tables</div>
          </div>
        </div>

        <div class="pos-kpi-card accent-gold" id="pos-card-last-bill" style="cursor:pointer;" title="Click to view/print receipt">
          <div class="pos-kpi-top">
            <span class="pos-kpi-icon">🧾</span>
            <span style="color:#E58B20;font-weight:700;font-size:0.8rem;">→</span>
          </div>
          <div>
            <div class="pos-kpi-val">${lastBill ? formatINR(lastBill.total) : '₹0'}</div>
            <div class="pos-kpi-title">Last Bill (${lastBill ? `#INV-${String(lastBill.kotNo || 1).padStart(2, '0')}` : 'None'})</div>
          </div>
        </div>
      </div>

      <!-- Main Center Body Grid -->
      <div class="pos-terminal-body">
        <!-- Center-Left Panel: Live Dining Hall Status -->
        <div class="pos-dining-hall-panel">
          <div class="pos-panel-title-row">
            <div class="pos-panel-heading">
              <span>🪑</span>
              <span>Live Dining Hall Status</span>
              <span class="pos-panel-sub">(${totalTablesCount} Active Dining Tables)</span>
            </div>
            <button type="button" class="pos-header-btn" id="pos-btn-goto-tables">🪑 Go to Table Management →</button>
          </div>

          <div class="pos-12-tables-grid">
            ${s.tables.map(t => {
              const isOccupied = t.status === 'Occupied';
              const isBilled = t.status === 'Billed';
              const activeOrder = isOccupied ? s.orders.find(o => o.tableId === t.id && o.status !== 'Completed') : null;
              const statusClass = isOccupied ? 'occupied' : isBilled ? 'billed' : 'available';
              return `
                <div class="pos-table-card ${statusClass}" data-table-id="${t.id}">
                  <span class="pos-table-dot"></span>
                  <div class="pos-table-icon">🪑</div>
                  <div class="pos-table-num">${t.id}</div>
                  <div class="pos-table-capacity">(${t.seats}p)</div>
                  ${activeOrder ? `
                    <div class="pos-table-bill-amt">${formatINR(activeOrder.total)}</div>
                  ` : ''}
                  <div class="pos-table-waiter">${t.assignedWaiter ? t.assignedWaiter.split(' ')[0] : 'Open'}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Right Side Panel: New Order + Recent Bills -->
        <div class="pos-right-col">
          <button type="button" class="pos-main-order-btn" id="pos-btn-new-order">
            <span>+ +</span>
            <span>New Order / Add Dish</span>
          </button>

          <button type="button" class="pos-view-orders-btn" id="pos-btn-all-orders">
            <span>📋</span>
            <span>View All Orders & Bills</span>
          </button>

          <!-- Recent Bills Card (Last 3) -->
          <div class="pos-recent-bills-card">
            <div class="pos-recent-head">
              <div class="pos-recent-title">
                <span>🕒</span>
                <span>Recent Bills (Last 3)</span>
              </div>
              <span class="pos-view-all-link" id="pos-recent-view-all">View All →</span>
            </div>

            <div class="pos-recent-list">
              ${recentBills.map(b => {
                const isUPI = b.paymentMethod === 'UPI';
                const time = b.settledAt || b.createdAt || '';
                const timeFormatted = time ? new Date(time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'Just now';
                const firstDish = b.items && b.items[0] ? b.items[0].name : 'Kitchen Order';
                const targetText = b.tableId ? `Table ${b.tableId.replace('T', '')}` : b.roomNo ? `Room ${b.roomNo}` : 'Takeaway Pickup';
                return `
                  <div class="pos-recent-item" data-print-order-id="${b.id}" title="Click to Print A4 / Thermal Receipt">
                    <div class="pos-recent-item-left">
                      <div class="pos-recent-icon">${b.tableId ? '🪑' : b.roomNo ? '🛏️' : '🛍️'}</div>
                      <div>
                        <div class="pos-recent-num">#INV-${String(b.kotNo || 1).padStart(2, '0')} ${firstDish.substring(0, 16)}...</div>
                        <div class="pos-recent-meta">${targetText} • <strong>${formatINR(b.total)}</strong></div>
                      </div>
                    </div>
                    <div class="pos-recent-item-right">
                      <div class="pos-recent-time">${timeFormatted}</div>
                      <span class="pos-recent-badge ${isUPI ? 'upi' : ''}">${isUPI ? 'UPI PAID' : 'CASH PAID'}</span>
                    </div>
                  </div>
                `;
              }).join('') || '<div style="color:#71827A;font-size:0.8rem;text-align:center;padding:12px;">No bills recorded yet today.</div>'}
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Quick Actions Bar -->
      <div class="pos-bottom-footer">
        <div class="pos-quick-actions-row">
          <span class="pos-quick-label">⚡ QUICK ACTIONS:</span>
          <button type="button" class="pos-quick-btn" id="qa-reports">📊 View Reports</button>
          <button type="button" class="pos-quick-btn" id="qa-menu">🍽️ Manage Menu</button>
          <button type="button" class="pos-quick-btn active" id="qa-billing">🧾 Walkin Billing</button>
          <button type="button" class="pos-quick-btn" id="qa-staff">👥 Staff Roster (Cashier, Waiter, Chef)</button>
          <button type="button" class="pos-quick-btn" id="qa-settings">⚙️ Settings</button>
        </div>

        <div class="pos-today-total-box">
          <span style="font-size:1.3rem;">🛒</span>
          <div>
            <span class="pos-today-label">TOTAL TODAY:</span>
            <span class="pos-today-val">${formatINR(todaySales)}</span>
            <span style="font-size:0.75rem;color:#8C9993;">(${settledOrders.length} bills)</span>
          </div>
        </div>
      </div>
    </div>
  `;

  // Start live clock update
  if (posClockInterval) clearInterval(posClockInterval);
  posClockInterval = setInterval(() => {
    const clockEl = document.getElementById('pos-live-clock');
    if (clockEl) {
      clockEl.textContent = `🕒 ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
    }
  }, 1000);

  // Table click event
  el.querySelectorAll('[data-table-id]').forEach(card => {
    card.addEventListener('click', () => {
      const tId = card.getAttribute('data-table-id');
      const table = s.tables.find(t => t.id === tId);
      if (table && table.status === 'Occupied') {
        const order = s.orders.find(o => o.tableId === tId && o.status !== 'Completed');
        if (order) {
          openTableRunningBillModal(order);
          return;
        }
      }
      posTableId = tId;
      posMode = 'Dine-In';
      posActiveSubView = 'billing';
      renderPOS(el);
    });
  });

  // Action buttons
  document.getElementById('pos-btn-new-order')?.addEventListener('click', () => {
    posActiveSubView = 'billing';
    renderPOS(el);
  });
  document.getElementById('qa-billing')?.addEventListener('click', () => {
    posActiveSubView = 'billing';
    renderPOS(el);
  });
  document.getElementById('pos-btn-all-orders')?.addEventListener('click', () => {
    posActiveSubView = 'orders';
    renderPOS(el);
  });
  document.getElementById('pos-recent-view-all')?.addEventListener('click', () => {
    posActiveSubView = 'orders';
    renderPOS(el);
  });
  document.getElementById('pos-btn-goto-tables')?.addEventListener('click', () => {
    posActiveSubView = 'tables';
    renderPOS(el);
  });
  document.getElementById('qa-staff')?.addEventListener('click', () => {
    posActiveSubView = 'staff';
    renderPOS(el);
  });
  document.getElementById('pos-nav-operations')?.addEventListener('click', () => {
    posActiveSubView = 'staff';
    renderPOS(el);
  });
  document.getElementById('qa-menu')?.addEventListener('click', () => {
    renderActiveView('manage_config');
  });
  document.getElementById('qa-reports')?.addEventListener('click', () => {
    renderActiveView('closing');
  });
  document.getElementById('qa-settings')?.addEventListener('click', () => {
    renderActiveView('manage_config');
  });
  document.getElementById('pos-nav-reservations')?.addEventListener('click', () => {
    renderActiveView('reservations');
  });

  // Recent bills click to reprint
  el.querySelectorAll('[data-print-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const oId = btn.getAttribute('data-print-order-id');
      printOrderReceipt(oId);
    });
  });

  document.getElementById('pos-card-last-bill')?.addEventListener('click', () => {
    if (lastBill) printOrderReceipt(lastBill.id);
  });
}

// =========================================================================
// 2. RESTAURANT MANAGER STAFF MANAGEMENT (CASHIER, WAITER, CHEF)
// =========================================================================
function renderPOSStaff(el, s) {
  const restaurantStaff = s.employees.filter(e =>
    ['Restaurant Manager', 'Cashier', 'Waiter', 'Chef', 'Kitchen', 'Restaurant Staff'].includes(e.role)
  );

  el.innerHTML = `
    <div class="pos-terminal-dark tab-content-animate">
      <div class="pos-dark-header">
        <div style="display:flex;align-items:center;gap:12px;">
          <button type="button" class="pos-header-btn" id="pos-staff-back-btn">← Back to Table Management</button>
          <h2 class="pos-greeting-title" style="margin:0;font-size:1.35rem;">👥 Restaurant Staff Roster & Station Control</h2>
        </div>
        <button type="button" class="pos-header-btn btn-gold-pill" id="pos-add-staff-btn">+ Add Restaurant Staff</button>
      </div>

      <div class="pos-staff-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <h3 style="margin:0;color:#FFFFFF;font-size:1.1rem;">Manage Cashiers, Waiters & Kitchen Chefs</h3>
            <p style="margin:4px 0 0;font-size:0.8rem;color:#8C9993;">Assign table zones, stations, active shift hours, and monitor live status.</p>
          </div>
          <div style="display:flex;gap:6px;">
            <span class="badge badge-ok">🟢 On Duty</span>
            <span class="badge badge-warn">🟡 On Break</span>
            <span class="badge" style="background:#374151;color:#9CA3AF;">⚪ Off Duty</span>
          </div>
        </div>

        <div class="pos-staff-grid">
          ${restaurantStaff.map(emp => {
            const isDuty = emp.status === 'On Duty';
            const isBreak = emp.status === 'On Break';
            const statusColor = isDuty ? '#10B981' : isBreak ? '#F59E0B' : '#9CA3AF';
            const assigned = emp.assignedTables && emp.assignedTables.length ? `Tables: ${emp.assignedTables.join(', ')}` : emp.assignedStation || emp.assignedSection || 'General Restaurant Area';
            return `
              <div class="pos-staff-card" data-emp-card="${emp.id}">
                <div class="pos-staff-card-header">
                  <div>
                    <div class="pos-staff-name">${emp.name}</div>
                    <div style="font-size:0.75rem;color:#8C9993;margin-top:2px;">📱 +91 ${emp.mobile} • PIN: ****</div>
                  </div>
                  <span class="pos-staff-role-badge">${emp.role}</span>
                </div>

                <div class="pos-staff-info-line">
                  <span>Shift:</span>
                  <strong style="color:#FFFFFF;">${emp.shift || 'Full Day'}</strong>
                </div>

                <div class="pos-staff-info-line">
                  <span>Assignment:</span>
                  <strong style="color:#E58B20;">${assigned}</strong>
                </div>

                <div class="pos-staff-info-line" style="border-top:1px dashed rgba(255,255,255,0.1);padding-top:6px;margin-top:2px;">
                  <span>Duty Status:</span>
                  <strong style="color:${statusColor};">● ${emp.status || 'On Duty'}</strong>
                </div>

                <div class="pos-staff-actions">
                  <button type="button" class="pos-staff-btn" data-toggle-status="${emp.id}">
                    ${isDuty ? '☕ Break' : isBreak ? '🟢 Clock In' : '🟢 Clock In'}
                  </button>
                  <button type="button" class="pos-staff-btn" data-edit-emp="${emp.id}">✏️ Edit</button>
                  <button type="button" class="pos-staff-btn danger" data-del-emp="${emp.id}">🗑️</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('pos-staff-back-btn')?.addEventListener('click', () => {
    posActiveSubView = 'tables';
    renderPOS(el);
  });

  document.getElementById('pos-add-staff-btn')?.addEventListener('click', () => {
    openStaffEditModal(null, el);
  });

  el.querySelectorAll('[data-toggle-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const empId = btn.getAttribute('data-toggle-status');
      const emp = s.employees.find(e => e.id === empId);
      if (!emp) return;
      if (emp.status === 'On Duty') emp.status = 'On Break';
      else if (emp.status === 'On Break') emp.status = 'On Duty';
      else emp.status = 'On Duty';
      store.save({ action: 'STAFF_STATUS_UPDATE' });
      renderPOSStaff(el, s);
      showToast(`${emp.name} is now ${emp.status}`);
    });
  });

  el.querySelectorAll('[data-edit-emp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const empId = btn.getAttribute('data-edit-emp');
      const emp = s.employees.find(e => e.id === empId);
      if (emp) openStaffEditModal(emp, el);
    });
  });

  el.querySelectorAll('[data-del-emp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const empId = btn.getAttribute('data-del-emp');
      const emp = s.employees.find(e => e.id === empId);
      if (!emp) return;
      if (confirm(`Remove ${emp.name} (${emp.role}) from Restaurant staff?`)) {
        s.employees = s.employees.filter(e => e.id !== empId);
        store.save({ action: 'STAFF_REMOVED' });
        renderPOSStaff(el, s);
        showToast(`${emp.name} removed from roster.`);
      }
    });
  });
}

// Modal for adding or editing Cashier, Waiter, Chef
function openStaffEditModal(existingEmp = null, containerEl) {
  const isEdit = !!existingEmp;
  const modal = document.getElementById('staff-modal');
  const modalTitle = document.getElementById('staff-modal-title');
  const modalBody = document.getElementById('staff-modal-body');
  if (!modal || !modalBody) return;

  modalTitle.textContent = isEdit ? `Edit Restaurant Staff: ${existingEmp.name}` : `+ Add Restaurant Staff Member`;

  modalBody.innerHTML = `
    <form id="restaurant-staff-form" style="display:grid;gap:14px;">
      <div class="form-grid-2">
        <div class="field-group">
          <label>Full Name *</label>
          <input type="text" id="rs-name" class="field-input" value="${existingEmp ? existingEmp.name : ''}" placeholder="e.g. Rahul Negi" required>
        </div>
        <div class="field-group">
          <label>Role in Restaurant *</label>
          <select id="rs-role" class="field-input">
            <option value="Waiter" ${existingEmp?.role === 'Waiter' ? 'selected' : ''}>🍽️ Waiter / Steward</option>
            <option value="Cashier" ${existingEmp?.role === 'Cashier' ? 'selected' : ''}>💵 Cashier / Billing Operator</option>
            <option value="Chef" ${existingEmp?.role === 'Chef' || existingEmp?.role === 'Kitchen' ? 'selected' : ''}>👨‍🍳 Chef / Kitchen Cook</option>
            <option value="Restaurant Manager" ${existingEmp?.role === 'Restaurant Manager' ? 'selected' : ''}>👔 Restaurant Manager</option>
          </select>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="field-group">
          <label>Mobile Number *</label>
          <input type="tel" id="rs-mobile" class="field-input" value="${existingEmp ? existingEmp.mobile : ''}" placeholder="10-digit mobile number" required>
        </div>
        <div class="field-group">
          <label>Login PIN (4 Digits) *</label>
          <input type="password" id="rs-pin" class="field-input" value="${existingEmp ? existingEmp.pin : '1234'}" placeholder="4-digit PIN" maxlength="6" required>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="field-group">
          <label>Working Shift</label>
          <select id="rs-shift" class="field-input">
            <option value="Lunch & Dinner (11 AM – 11 PM)">Lunch & Dinner (11 AM – 11 PM)</option>
            <option value="Morning (7 AM – 3 PM)">Morning Shift (7 AM – 3 PM)</option>
            <option value="Evening (3 PM – 11 PM)">Evening Shift (3 PM – 11 PM)</option>
            <option value="Full Day (8 AM – 10 PM)">Full Day (8 AM – 10 PM)</option>
          </select>
        </div>
        <div class="field-group">
          <label>Assigned Zone / Tables / Station</label>
          <input type="text" id="rs-station" class="field-input" value="${existingEmp ? (existingEmp.assignedTables ? existingEmp.assignedTables.join(', ') : existingEmp.assignedStation || '') : 'T1, T2, T3, T4'}" placeholder="e.g. T1, T2, T3 or Billing Counter 1">
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:10px;">
        <button type="button" class="btn btn-outline" id="rs-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Update Staff Member' : 'Save New Staff Member'}</button>
      </div>
    </form>
  `;

  modal.classList.remove('hidden');

  document.getElementById('rs-cancel-btn')?.addEventListener('click', () => modal.classList.add('hidden'));

  document.getElementById('restaurant-staff-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('rs-name').value.trim();
    const role = document.getElementById('rs-role').value;
    const mobile = document.getElementById('rs-mobile').value.trim();
    const pin = document.getElementById('rs-pin').value.trim();
    const shift = document.getElementById('rs-shift').value;
    const station = document.getElementById('rs-station').value.trim();

    if (!name || mobile.length < 10 || !pin) {
      showToast('Please enter full name, valid mobile and PIN.', 'warn');
      return;
    }

    const assignedTables = role === 'Waiter' && station ? station.split(',').map(x => x.trim().toUpperCase()).filter(Boolean) : [];

    if (isEdit) {
      existingEmp.name = name;
      existingEmp.role = role;
      existingEmp.mobile = mobile;
      existingEmp.pin = pin;
      existingEmp.shift = shift;
      existingEmp.assignedStation = station;
      existingEmp.assignedTables = assignedTables;
      showToast(`Updated ${name} (${role})`);
    } else {
      const newId = `emp-${Date.now()}`;
      store.state.employees.push({
        id: newId,
        name,
        role,
        mobile,
        pin,
        shift,
        salary: 15000,
        status: 'On Duty',
        lastCheckIn: todayStr(0) + ' ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        assignedStation: station,
        assignedTables,
        active: true
      });
      showToast(`Added ${name} as ${role}!`);
    }

    store.save({ action: 'STAFF_SAVED' });
    modal.classList.add('hidden');
    renderPOSStaff(containerEl, store.state);
  });
}

// Modal for viewing occupied table running bill
function openTableRunningBillModal(order) {
  const modal = document.getElementById('staff-modal');
  const modalTitle = document.getElementById('staff-modal-title');
  const modalBody = document.getElementById('staff-modal-body');
  if (!modal || !modalBody) return;

  modalTitle.textContent = `Table ${order.tableId} • Active Bill & Running Order`;

  modalBody.innerHTML = `
    <div style="font-size:0.9rem;">
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:10px;margin-bottom:12px;">
        <div>
          <strong>KOT #${order.kotNo}</strong> (${order.status})
          <div style="font-size:0.75rem;color:var(--text-muted);">Placed: ${order.createdAt ? new Date(order.createdAt).toLocaleTimeString() : 'Recently'}</div>
        </div>
        <div style="text-align:right;">
          <span class="badge ${order.status === 'Preparing' ? 'badge-warn' : 'badge-ok'}">${order.status}</span>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <thead>
          <tr style="border-bottom:1px solid var(--border);font-size:0.78rem;color:var(--text-muted);text-align:left;">
            <th>ITEM</th>
            <th style="text-align:center;">QTY</th>
            <th style="text-align:right;">PRICE</th>
            <th style="text-align:right;">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${order.items.map(it => `
            <tr style="border-bottom:1px dashed var(--border);font-size:0.86rem;padding:6px 0;">
              <td style="padding:6px 0;"><strong>${it.name}</strong> ${it.notes ? `<small>(${it.notes})</small>` : ''}</td>
              <td style="text-align:center;">${it.qty}</td>
              <td style="text-align:right;">${formatINR(it.price)}</td>
              <td style="text-align:right;"><strong>${formatINR(it.price * it.qty)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="border-top:1px solid var(--border);padding-top:10px;font-size:0.9rem;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal:</span><strong>${formatINR(order.subtotal)}</strong></div>
        <div style="display:flex;justify-content:space-between;"><span>GST (5%):</span><span>${formatINR(order.tax)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:1.15rem;font-weight:700;color:var(--forest);margin-top:6px;">
          <span>Current Bill Total:</span><span>${formatINR(order.total)}</span>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px;">
        <button type="button" class="btn btn-outline" id="t-add-more-btn">+ Add More Items</button>
        <button type="button" class="btn btn-gold" id="t-print-bill-btn">🖨️ Print Bill (A4/Thermal)</button>
        <button type="button" class="btn btn-primary" id="t-settle-cash-btn" style="grid-column:span 2;">💵 Settle Bill & Free Table (${formatINR(order.total)})</button>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');

  document.getElementById('t-print-bill-btn')?.addEventListener('click', () => {
    printOrderReceipt(order.id);
  });

  document.getElementById('t-add-more-btn')?.addEventListener('click', () => {
    modal.classList.add('hidden');
    posTableId = order.tableId;
    posActiveSubView = 'billing';
    const mainEl = document.getElementById('staff-view-container');
    if (mainEl) renderPOS(mainEl);
  });

  document.getElementById('t-settle-cash-btn')?.addEventListener('click', () => {
    order.paymentStatus = 'Paid';
    order.paymentMethod = 'Cash/UPI';
    order.status = 'Completed';
    order.settledAt = nowISO();
    const tbl = store.state.tables.find(t => t.id === order.tableId);
    if (tbl) tbl.status = 'Available';
    store.save({ action: 'BILL_SETTLED' });
    modal.classList.add('hidden');
    showToast(`Table ${order.tableId} bill settled successfully!`);
    const mainEl = document.getElementById('staff-view-container');
    if (mainEl) renderPOS(mainEl);
    printOrderReceipt(order.id);
  });
}

// =========================================================================
// 3. WALKIN BILLING & FAST TOUCH MENU VIEW
// =========================================================================
function renderPOSBilling(el, s) {
  const totals = calculateOrderTotals(s, posCart, posDiscountPct);
  const inHouseRooms = s.bookings.filter(b => b.status === 'CheckedIn');
  const categories = ['All', ...new Set(s.menuItems.map(m => m.category))];
  const filteredDishes = s.menuItems.filter(m => m.available && (posSelectedCategory === 'All' || m.category === posSelectedCategory));

  el.innerHTML = `
    <div class="pos-grid tab-content-animate">
      <div>
        <div class="panel-card">
          <div class="panel-head" style="flex-wrap:wrap;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" class="btn btn-outline btn-sm" id="pos-billing-back-btn">← Back to Table Management</button>
              <h3 style="margin:0;">Take Order / Walkin Billing</h3>
            </div>
            <select id="pos-mode-sel" class="field-input" style="font-weight:600;min-width:180px;">
              <option value="Dine-In" ${posMode === 'Dine-In' ? 'selected' : ''}>🍽️ Dine-In Table</option>
              <option value="Room Service" ${posMode === 'Room Service' ? 'selected' : ''}>🛏️ Room Service (Charge Folio)</option>
              <option value="Takeaway" ${posMode === 'Takeaway' ? 'selected' : ''}>🥡 Takeaway / Walk-In</option>
            </select>
          </div>

          ${posMode === 'Dine-In' ? `
            <div class="pos-tables-grid">
              ${s.tables.map(t => `
                <button type="button" class="pos-table-btn ${posTableId === t.id ? 'selected' : ''}" data-pos-table="${t.id}">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:1.05rem;color:var(--forest);">🪑 ${t.id}</strong>
                    <span class="badge ${t.status === 'Available' ? 'badge-ok' : 'badge-warn'}" style="font-size:0.7rem;">${t.status}</span>
                  </div>
                  <div style="font-size:0.75rem;color:var(--text-muted);">${t.seats} Seats • ${t.assignedWaiter ? t.assignedWaiter.split(' ')[0] : 'Open'}</div>
                </button>
              `).join('')}
            </div>
          ` : posMode === 'Room Service' ? `
            <select id="pos-room-sel" class="field-input" style="margin-bottom:14px;width:100%;">
              ${inHouseRooms.map(b => `<option value="${b.roomNo}" ${posRoomNo === b.roomNo ? 'selected' : ''}>Room ${b.roomNo} — ${b.guestName} (${b.id})</option>`).join('') || '<option value="">No Checked-In Rooms</option>'}
            </select>
          ` : `<p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">🥡 Walk-in / Takeaway counter order.</p>`}

          <!-- Category Filter Pills -->
          <div class="pos-category-row">
            ${categories.map(cat => `
              <button type="button" class="pos-cat-pill ${posSelectedCategory === cat ? 'active' : ''}" data-pos-cat="${cat}">
                ${cat === 'All' ? '✨ All Dishes' : cat}
              </button>
            `).join('')}
          </div>

          <!-- Dishes Grid -->
          <div class="pos-menu-grid">
            ${filteredDishes.flatMap(m => {
              if (m.pricingMode === 'plate' && Array.isArray(m.variants) && m.variants.length) {
                return m.variants.map((v, vIdx) => {
                  const vp = getDishPricing(m, vIdx);
                  return `
                    <button type="button" class="pos-item-btn" data-pos-add="${m.id}:${vIdx}">
                      <div class="pos-item-top">
                        <span class="pos-diet-dot ${m.veg ? 'veg' : 'non-veg'}" title="${m.veg ? 'Veg' : 'Non-Veg'}"></span>
                        <span class="pos-price-pill">${formatINR(vp.finalPrice)}</span>
                      </div>
                      <strong style="font-size:0.86rem;color:var(--forest);">${m.name} (${v.label})</strong>
                      <div style="font-size:0.72rem;color:var(--text-muted);display:flex;justify-content:space-between;align-items:center;">
                        <span>${m.category}</span>
                        <span style="color:#C59B4A;font-weight:700;">+ Add</span>
                      </div>
                    </button>
                  `;
                });
              }
              const p = getDishPricing(m, 0);
              return [`
                <button type="button" class="pos-item-btn" data-pos-add="${m.id}:0">
                  <div class="pos-item-top">
                    <span class="pos-diet-dot ${m.veg ? 'veg' : 'non-veg'}" title="${m.veg ? 'Veg' : 'Non-Veg'}"></span>
                    <span class="pos-price-pill">${formatINR(p.finalPrice)}</span>
                  </div>
                  <strong style="font-size:0.88rem;color:var(--forest);">${m.name}</strong>
                  <div style="font-size:0.72rem;color:var(--text-muted);display:flex;justify-content:space-between;align-items:center;">
                    <span>${m.category}${p.discountPct > 0 ? ` (${p.discountPct}% OFF)` : ''}</span>
                    <span style="color:#C59B4A;font-weight:700;">+ Add</span>
                  </div>
                </button>
              `];
            }).join('')}
          </div>
        </div>
      </div>

      <div class="pos-cart-panel">
        <div class="panel-head">
          <h3 style="margin:0;">Active KOT / Ticket</h3>
          <span class="badge badge-info">${posMode} ${posMode === 'Dine-In' ? posTableId : posMode === 'Room Service' ? 'Rm ' + posRoomNo : ''}</span>
        </div>

        <div style="min-height:160px;max-height:300px;overflow-y:auto;padding-right:2px;">
          ${posCart.map((c, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px dashed var(--border);font-size:0.85rem;">
              <span style="font-weight:600;max-width:140px;line-height:1.2;">${c.name}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="pos-stepper-btn" data-pos-dec="${idx}" title="Decrease">-</button>
                <span style="font-weight:700;font-size:0.88rem;min-width:16px;text-align:center;">${c.qty}</span>
                <button type="button" class="pos-stepper-btn" data-pos-inc="${idx}" title="Increase">+</button>
                <strong style="min-width:62px;text-align:right;">${formatINR(c.price * c.qty)}</strong>
              </div>
            </div>
          `).join('') || '<p style="color:var(--text-muted);font-size:0.85rem;padding:24px 0;text-align:center;">Tap menu dishes on left to add.</p>'}
        </div>

        <div style="margin:12px 0;display:flex;gap:8px;align-items:center;">
          <label style="font-size:0.8rem;color:var(--text-muted);">Discount %:</label>
          <input type="number" id="pos-disc-input" class="field-input" value="${posDiscountPct}" min="0" max="50" style="width:70px;padding:4px 8px;">
        </div>

        <div style="border-top:1px solid var(--border-strong);padding-top:10px;font-size:0.88rem;">
          <div style="display:flex;justify-content:space-between;color:var(--text-muted);"><span>Subtotal</span><span>${formatINR(totals.subtotal)}</span></div>
          ${totals.discount > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--ok);"><span>Discount</span><span>-${formatINR(totals.discount)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;color:var(--text-muted);"><span>GST (${s.settings.restaurantGstPct}%)</span><span>${formatINR(totals.tax)}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:1.2rem;font-weight:700;margin-top:6px;color:var(--forest);"><span>Total</span><span>${formatINR(totals.total)}</span></div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px;">
          <button type="button" class="btn btn-primary btn-sm" id="pos-send-kot">🔥 Send KOT</button>
          <button type="button" class="btn btn-outline btn-sm" id="pos-hold-btn">⏸ Hold</button>
          <button type="button" class="btn btn-gold btn-sm" id="pos-pay-cash">💵 Settle Cash/UPI</button>
          <button type="button" class="btn btn-outline btn-sm" id="pos-print-bill-btn">🖨️ Print Receipt</button>
        </div>

        ${posHeldOrders.length > 0 ? `
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border);">
            <strong style="font-size:0.8rem;">Held Orders (${posHeldOrders.length}):</strong>
            ${posHeldOrders.map((h, i) => `<button type="button" class="btn btn-outline btn-sm" data-pos-resume="${i}" style="margin:4px;">Resume (${h.items.length} items)</button>`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  document.getElementById('pos-billing-back-btn')?.addEventListener('click', () => {
    posActiveSubView = 'tables';
    renderPOS(el);
  });

  document.getElementById('pos-mode-sel')?.addEventListener('change', (e) => { posMode = e.target.value; renderPOSBilling(el, s); });
  document.getElementById('pos-room-sel')?.addEventListener('change', (e) => { posRoomNo = e.target.value; });
  document.getElementById('pos-disc-input')?.addEventListener('change', (e) => { posDiscountPct = Number(e.target.value) || 0; renderPOSBilling(el, s); });

  el.querySelectorAll('[data-pos-cat]').forEach(b => b.addEventListener('click', () => {
    posSelectedCategory = b.getAttribute('data-pos-cat');
    renderPOSBilling(el, s);
  }));

  el.querySelectorAll('[data-pos-table]').forEach(b => b.addEventListener('click', () => {
    posTableId = b.getAttribute('data-pos-table');
    renderPOSBilling(el, s);
  }));

  el.querySelectorAll('[data-pos-add]').forEach(b => b.addEventListener('click', () => {
    const [mId, vIdxStr] = b.getAttribute('data-pos-add').split(':');
    const item = store.state.menuItems.find(m => m.id === mId);
    if (!item) return;
    const p = getDishPricing(item, Number(vIdxStr) || 0);
    const label = p.hasVariants ? `${item.name} (${p.portionLabel})` : item.name;
    const ex = posCart.find(c => c.itemId === item.id && c.name === label);
    if (ex) ex.qty += 1; else posCart.push({ itemId: item.id, name: label, price: p.finalPrice, qty: 1 });
    renderPOSBilling(el, s);
  }));

  el.querySelectorAll('[data-pos-inc]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-pos-inc'));
    posCart[i].qty += 1;
    renderPOSBilling(el, s);
  }));

  el.querySelectorAll('[data-pos-dec]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-pos-dec'));
    posCart[i].qty -= 1;
    if (posCart[i].qty <= 0) posCart.splice(i, 1);
    renderPOSBilling(el, s);
  }));

  document.getElementById('pos-hold-btn')?.addEventListener('click', () => {
    if (!posCart.length) return;
    posHeldOrders.push({ mode: posMode, tableId: posTableId, items: [...posCart] });
    posCart = [];
    renderPOSBilling(el, s);
    showToast('Order placed on Hold.');
  });

  el.querySelectorAll('[data-pos-resume]').forEach(b => b.addEventListener('click', () => {
    const h = posHeldOrders.splice(Number(b.getAttribute('data-pos-resume')), 1)[0];
    if (h) { posCart = h.items; posMode = h.mode; posTableId = h.tableId; renderPOSBilling(el, s); }
  }));

  const submitPosOrder = (paidMethod = null) => {
    if (!posCart.length) return showToast('Cart is empty.', 'warn');
    const t = calculateOrderTotals(store.state, posCart, posDiscountPct);
    store.state.meta.kotCounter += 1;
    const kotNo = store.state.meta.kotCounter;
    const orderId = `ORD-${kotNo}`;
    let booking = null;
    if (posMode === 'Room Service') {
      booking = store.state.bookings.find(b => b.roomNo === posRoomNo && b.status === 'CheckedIn');
      if (!booking) return showToast('Selected room is not checked in.', 'danger');
    }
    const order = {
      id: orderId, kotNo, mode: posMode,
      tableId: posMode === 'Dine-In' ? posTableId : null,
      roomNo: posMode === 'Room Service' ? posRoomNo : null,
      bookingId: booking ? booking.id : null,
      customerName: booking ? booking.guestName : 'POS Guest',
      items: posCart.map(c => ({ itemId: c.itemId, name: c.name, qty: c.qty, price: c.price, notes: '', ready: false })),
      subtotal: t.subtotal, discount: t.discount, tax: t.tax, total: t.total,
      status: 'New',
      paymentStatus: posMode === 'Room Service' ? 'Room Bill' : (paidMethod ? 'Paid' : 'Pending'),
      paymentMethod: posMode === 'Room Service' ? 'Room Folio' : paidMethod,
      inventoryDeducted: false,
      createdAt: nowISO(),
      settledAt: paidMethod ? nowISO() : null
    };
    store.state.orders.unshift(order);
    if (booking) {
      booking.folio.push({ id: 'f-' + Date.now(), date: todayStr(0), type: 'Room Service', desc: `POS KOT #${kotNo}`, amount: t.total, paid: false });
    }
    if (posMode === 'Dine-In') {
      const tbl = store.state.tables.find(x => x.id === posTableId);
      if (tbl) tbl.status = paidMethod ? 'Available' : 'Occupied';
    }
    store.logAudit(currentStaff.name, currentStaff.role, 'POS_ORDER', `KOT #${kotNo} • ${formatINR(t.total)}`);
    store.save({ action: 'NEW_FOOD_ORDER' });
    posCart = []; posDiscountPct = 0;
    showToast(`KOT #${kotNo} sent to Kitchen Display!`);

    if (paidMethod) {
      printOrderReceipt(order.id);
      posActiveSubView = 'tables';
      renderPOS(el);
    } else {
      renderPOSBilling(el, s);
    }
  };

  document.getElementById('pos-send-kot')?.addEventListener('click', () => submitPosOrder(null));
  document.getElementById('pos-pay-cash')?.addEventListener('click', () => submitPosOrder('Cash/UPI'));
  document.getElementById('pos-print-bill-btn')?.addEventListener('click', () => {
    if (posCart.length > 0) {
      submitPosOrder(null);
      const latestOrder = store.state.orders[0];
      if (latestOrder) printOrderReceipt(latestOrder.id);
    } else {
      const activeOrder = store.state.orders.find(o => o.tableId === posTableId && o.status !== 'Completed') || store.state.orders[0];
      if (activeOrder) printOrderReceipt(activeOrder.id);
      else showToast('No active orders to print. Add items to cart.', 'warn');
    }
  });
}

// =========================================================================
// 4. ADVANCED DUAL-COLUMN TABLE MANAGEMENT VIEW (MATCHING USER SCREENSHOT)
// =========================================================================
function renderPOSTables(el, s) {
  const waiters = s.employees.filter(e => e.role === 'Waiter' || e.role === 'Restaurant Staff');

  // Ensure valid selected table
  if (!s.tables.some(t => t.id === mgmtSelectedTableId)) {
    mgmtSelectedTableId = s.tables[0]?.id || 'T1';
  }
  const selectedTable = s.tables.find(t => t.id === mgmtSelectedTableId) || s.tables[0];

  // Find active order for selected table (if any)
  let activeOrder = s.orders.find(o => o.tableId === mgmtSelectedTableId && o.status !== 'Completed' && o.paymentStatus !== 'Paid');

  // Filter tables
  let displayedTables = [...s.tables];
  if (mgmtTableFilter === 'Available') {
    displayedTables = displayedTables.filter(t => t.status === 'Available');
  } else if (mgmtTableFilter === 'Dining') {
    displayedTables = displayedTables.filter(t => t.status === 'Dining' || t.status === 'Occupied');
  } else if (mgmtTableFilter === 'Billed') {
    displayedTables = displayedTables.filter(t => t.status === 'Billed');
  } else if (mgmtTableFilter === 'Reserved') {
    displayedTables = displayedTables.filter(t => t.status === 'Reserved');
  }

  if (mgmtServerFilter !== 'All') {
    displayedTables = displayedTables.filter(t => t.assignedWaiter === mgmtServerFilter);
  }

  // Count breakdown
  const freeCount = s.tables.filter(t => t.status === 'Available').length;
  const diningCount = s.tables.filter(t => t.status === 'Dining' || t.status === 'Occupied').length;
  const billedCount = s.tables.filter(t => t.status === 'Billed').length;
  const resCount = s.tables.filter(t => t.status === 'Reserved').length;

  // Header Time
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good Morning!' : hour < 17 ? 'Good Afternoon!' : 'Good Evening!';
  const dateStr = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  // Calculation for right panel items
  const items = activeOrder ? activeOrder.items : [];
  const itemCount = items.reduce((sum, it) => sum + it.qty, 0);
  const subtotal = items.reduce((sum, it) => sum + (it.price * it.qty), 0);
  const tax = mgmtGstEnabled ? Math.round(subtotal * 0.05) : 0;
  const grandTotal = subtotal + tax;

  // Plant SVG icon for corners
  const plantSVG = `
    <svg width="44" height="44" viewBox="0 0 48 48" fill="none">
      <path d="M16 28L18 42C18 43.1 18.9 44 20 44H28C29.1 44 30 43.1 30 42L32 28H16Z" fill="#C59B4A" opacity="0.6"/>
      <ellipse cx="24" cy="28" rx="8" ry="2.5" fill="#875A10"/>
      <path d="M24 27C21 21 13 19 10 21C8 23 11 28 20 27" fill="#10B981" opacity="0.85"/>
      <path d="M24 27C27 21 35 19 38 21C40 23 37 28 28 27" fill="#10B981" opacity="0.85"/>
      <path d="M24 27C22 17 17 11 20 9C23 7 26 15 24 27" fill="#059669"/>
      <path d="M24 27C26 17 31 11 28 9C25 7 22 15 24 27" fill="#10B981"/>
      <path d="M24 27C24 14 22 6 24 4C26 6 24 14 24 27" fill="#34D399"/>
    </svg>
  `;

  // Dining table SVG icon
  const tableSVG = `
    <svg width="34" height="24" viewBox="0 0 34 24" fill="none" style="margin-bottom:6px;">
      <rect x="2" y="4" width="30" height="4.5" rx="2" fill="#10B981"/>
      <line x1="6" y1="8.5" x2="4" y2="20" stroke="#10B981" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="28" y1="8.5" x2="30" y2="20" stroke="#10B981" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="13" y1="8.5" x2="12" y2="18" stroke="#10B981" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="21" y1="8.5" x2="22" y2="18" stroke="#10B981" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  `;

  el.innerHTML = `
    <div class="pos-table-mgmt-fullscreen tab-content-animate">
      <!-- LEFT/CENTER AREA: Top Header + Dining Tables Canvas -->
      <div class="pos-center-area">
        <!-- Top Header Row -->
        <div class="pos-dark-header">
          <div class="pos-greeting-col">
            <div class="pos-sun-icon">☀️</div>
            <div>
              <h2 class="pos-greeting-title">${greeting}</h2>
              <div class="pos-greeting-sub">Have a great day at Hotel Gangadhar Kitchen & Restaurant</div>
            </div>
          </div>

          <div class="pos-header-pills">
            <span class="pos-meta-pill">📅 ${dateStr}</span>
            <span class="pos-meta-pill" id="pos-live-clock-staff-mgmt">🕒 ${timeStr}</span>
            <span class="pos-meta-pill sync-pill"><span class="pos-sync-dot"></span> Live Sync</span>
            <button type="button" class="pos-header-btn" id="pos-nav-reservations-tbl">📅 Reservations</button>
            <span class="pos-meta-pill">🛎️ Online</span>
            <button type="button" class="pos-header-btn btn-gold-pill" id="pos-nav-operations-tbl">⚙️ Operations</button>
          </div>
        </div>

        <!-- Dining Tables Canvas with Corner Plants -->
        <div class="pos-table-canvas-wrap">
          <!-- 4 Corner Decorative Potted Plants -->
          <div class="pos-corner-plant tl">${plantSVG}</div>
          <div class="pos-corner-plant tr">${plantSVG}</div>
          <div class="pos-corner-plant bl">${plantSVG}</div>
          <div class="pos-corner-plant br">${plantSVG}</div>

          <!-- Card Subheader -->
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;position:relative;z-index:2;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.3rem;">🪑</span>
              <h3 style="margin:0;font-size:1.2rem;color:#FAF7F2;font-weight:700;">Dining Tables (12 Tables)</h3>
            </div>

            <div style="display:flex;align-items:center;gap:10px;">
              <div style="display:flex;background:#17201C;border-radius:10px;padding:2px;border:1px solid rgba(255,255,255,0.08);">
                <button type="button" class="btn btn-sm" style="padding:4px 8px;background:rgba(255,255,255,0.08);color:#FFF;border:none;border-radius:6px;cursor:pointer;">▦</button>
                <button type="button" class="btn btn-sm" style="padding:4px 8px;background:transparent;color:#8C9993;border:none;border-radius:6px;cursor:pointer;">☰</button>
              </div>

              <select id="mgmt-server-filter-staff" class="field-input pos-dark-input" style="padding:6px 12px;font-size:0.8rem;border-radius:10px;">
                <option value="All" ${mgmtServerFilter === 'All' ? 'selected' : ''}>👤 All Servers</option>
                ${waiters.map(w => `<option value="${w.name}" ${mgmtServerFilter === w.name ? 'selected' : ''}>👤 ${w.name}</option>`).join('')}
              </select>
            </div>
          </div>

          <!-- Filter Pills & Status Counts Row -->
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;position:relative;z-index:2;border-bottom:1px solid rgba(255,255,255,0.06);padding-bottom:14px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'All' ? 'selected' : ''}" data-staff-tbl-filter="All">All</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Available' ? 'selected' : ''}" data-staff-tbl-filter="Available">Available</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Dining' ? 'selected' : ''}" data-staff-tbl-filter="Dining">Dining</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Billed' ? 'selected' : ''}" data-staff-tbl-filter="Billed">Billed</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Reserved' ? 'selected' : ''}" data-staff-tbl-filter="Reserved">Reserved</button>
            </div>

            <div style="display:flex;gap:12px;font-size:0.78rem;font-weight:600;">
              <span style="color:#10B981;">🟢 Free: ${freeCount}</span>
              <span style="color:#EF4444;">🔴 Dining: ${diningCount}</span>
              <span style="color:#3B82F6;">🔵 Billed: ${billedCount}</span>
              <span style="color:#F59E0B;">🟠 Res: ${resCount}</span>
            </div>
          </div>

          <!-- 12 Tables Interactive Canvas -->
          <div class="pos-mgmt-tables-grid">
            ${s.tables.map(t => {
              const isSelected = t.id === mgmtSelectedTableId;
              const status = (t.status === 'Occupied' || t.status === 'Dining') ? 'dining' : t.status.toLowerCase();
              const dotClass = status === 'available' ? 'green' : status === 'dining' ? 'red' : status === 'billed' ? 'blue' : 'orange';
              const capacity = t.seats === 2 ? '(2-4)' : t.seats === 4 ? '(4-6)' : t.seats === 6 ? '(6p)' : t.seats === 8 ? '(8p)' : '(10p)';

              return `
                <div class="pos-mgmt-table-card status-${status} ${isSelected ? 'selected' : ''}" data-staff-select-table="${t.id}" title="Table ${t.id} (${t.status})">
                  <span class="pos-mgmt-dot ${dotClass}"></span>
                  ${tableSVG}
                  <div style="font-size:1.15rem;font-weight:800;color:#FFF;line-height:1.2;">${t.id}</div>
                  <div style="font-size:0.72rem;color:#8C9993;margin-top:2px;">${capacity}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN: Table Order, Items & Billing Panel (Full Height from Top to Bottom) -->
      <div class="pos-table-order-panel">
          <!-- Table Panel Header -->
          <div class="table-panel-header">
            <div>
              <h3 class="table-panel-title">TABLE ${selectedTable.id.replace('T', '')}</h3>
              <div class="table-panel-sub">Capacity: ${selectedTable.seats} Guests • ${itemCount} items in order</div>
            </div>
            <label class="table-gst-check">
              <input type="checkbox" id="mgmt-gst-toggle-staff" ${mgmtGstEnabled ? 'checked' : ''}>
              <span>5% GST</span>
            </label>
          </div>

          <!-- Server & Guests Controls -->
          <div class="table-meta-row">
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👤 Server</label>
              <select id="mgmt-table-server-sel-staff" class="field-input pos-dark-input" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;">
                <option value="">Unassigned</option>
                ${waiters.map(w => `<option value="${w.name}" ${selectedTable.assignedWaiter === w.name ? 'selected' : ''}>${w.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👥 Guests</label>
              <div class="table-stepper">
                <button type="button" class="table-step-btn" id="guest-step-minus-staff">−</button>
                <span id="guest-step-val-staff" style="flex:1;text-align:center;font-weight:700;font-size:0.8rem;color:#FFF;">${selectedTable.guestCount || selectedTable.seats}</span>
                <button type="button" class="table-step-btn" id="guest-step-plus-staff">+</button>
              </div>
            </div>
          </div>

          <!-- Guest Contact Input Fields -->
          <div class="table-meta-row">
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👤 Guest</label>
              <input type="text" id="mgmt-guest-name-input-staff" class="field-input pos-dark-input" placeholder="Customer Name" value="${selectedTable.guestName || ''}" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;box-sizing:border-box;">
            </div>
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">📞 Mobile</label>
              <input type="tel" id="mgmt-guest-mobile-input-staff" class="field-input pos-dark-input" placeholder="10 Digits" value="${selectedTable.guestMobile || ''}" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;box-sizing:border-box;">
            </div>
          </div>

          <!-- Action Buttons Row: Transfer, Merge, Split Bill -->
          <div class="table-action-btn-row">
            <button type="button" class="table-act-pill" id="mgmt-act-transfer-staff">🔁 Transfer</button>
            <button type="button" class="table-act-pill" id="mgmt-act-merge-staff">👥 Merge</button>
            <button type="button" class="table-act-pill" id="mgmt-act-split-staff">✂️ Split Bill</button>
          </div>

          <!-- Table Status Tabs (Available, Dining, Billed, Reserved) -->
          <div class="table-status-tabs-row">
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Available' ? 'active-Available' : ''}" data-staff-set-status="Available">Available</button>
            <button type="button" class="table-status-tab-btn ${(selectedTable.status === 'Dining' || selectedTable.status === 'Occupied') ? 'active-Dining' : ''}" data-staff-set-status="Dining">Dining</button>
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Billed' ? 'active-Billed' : ''}" data-staff-set-status="Billed">Billed</button>
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Reserved' ? 'active-Reserved' : ''}" data-staff-set-status="Reserved">Reserved</button>
          </div>

          <!-- Special Cooking Request Banner (Compact 1-Line Strip) -->
          <div class="table-special-req-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div style="display:flex;align-items:center;gap:6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">
                <span style="font-size:0.68rem;font-weight:700;color:#E58B20;letter-spacing:0.04em;">🍴 SPECIAL REQUEST:</span>
                <span style="font-size:0.72rem;color:#8C9993;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" id="mgmt-cooking-req-text-staff">${selectedTable.specialRequest || 'None. Tap Edit to add.'}</span>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="mgmt-edit-cooking-req-staff" style="padding:1px 6px;font-size:0.68rem;border-color:rgba(229,139,32,0.4);color:#E58B20;flex-shrink:0;">✏️ Edit</button>
            </div>
          </div>

          <!-- Order Items List / Empty State -->
          <div class="table-items-scroll-box" id="mgmt-order-items-box-staff">
            ${items.length === 0 ? `
              <div class="table-empty-box">
                <div class="table-empty-icon">🍴</div>
                <strong style="color:#FAF7F2;font-size:0.95rem;margin-bottom:4px;">Table is Empty</strong>
                <span style="font-size:0.78rem;color:#8C9993;">Scan Table QR or tap "Add Items" to take orders.</span>
              </div>
            ` : `
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${items.map(it => `
                  <div class="table-order-dish-row">
                    <div style="flex:1;">
                      <div style="color:#FFF;font-weight:600;font-size:0.86rem;">${it.name}</div>
                      <div style="font-size:0.75rem;color:#8C9993;">${formatINR(it.price)} each</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <button type="button" class="table-step-btn" data-staff-item-minus="${it.id}">−</button>
                      <span style="font-weight:700;font-size:0.85rem;color:#FFF;min-width:18px;text-align:center;">${it.qty}</span>
                      <button type="button" class="table-step-btn" data-staff-item-plus="${it.id}">+</button>
                    </div>
                    <div style="font-weight:700;color:#FBBF24;font-size:0.88rem;min-width:60px;text-align:right;">
                      ${formatINR(it.price * it.qty)}
                    </div>
                    <button type="button" data-staff-item-del="${it.id}" style="background:none;border:none;color:#EF4444;cursor:pointer;padding:4px;font-size:0.9rem;" title="Remove dish">🗑️</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <!-- Bottom Summary & Action Controls -->
          <div class="table-panel-bottom-dock">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:#8C9993;">
                <span>Subtotal:</span>
                <span>${formatINR(subtotal)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:#8C9993;margin-top:1px;">
                <span>GST (5%):</span>
                <span>${formatINR(tax)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:1.05rem;font-weight:800;color:#FFF;margin-top:4px;border-top:1px solid rgba(255,255,255,0.08);padding-top:4px;">
                <span>Grand Total</span>
                <span style="color:#FBBF24;">${formatINR(grandTotal)}</span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="table-bottom-btns-row">
              <button type="button" class="table-btn-add-items" id="mgmt-btn-add-dishes-staff">
                <span>+</span>
                <span>Add Items</span>
              </button>
              <button type="button" class="table-btn-print-kot" id="mgmt-btn-print-kot-staff" ${items.length === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
                <span>🖨️</span>
                <span>Print KOT</span>
              </button>
            </div>

            <button type="button" class="table-btn-settle-green" id="mgmt-btn-settle-staff" ${items.length === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
              <span>💳</span>
              <span>Settle & Bill</span>
            </button>
          </div>
        </div>
      </div>
  `;

  // Top header button bindings
  document.getElementById('pos-nav-reservations-tbl')?.addEventListener('click', () => switchStaffView('reservations'));
  document.getElementById('pos-nav-operations-tbl')?.addEventListener('click', () => {
    posActiveSubView = 'staff';
    renderPOS(el);
  });

  // Table selection
  el.querySelectorAll('[data-staff-select-table]').forEach(card => {
    card.addEventListener('click', () => {
      mgmtSelectedTableId = card.getAttribute('data-staff-select-table');
      renderPOSTables(el, s);
    });
  });

  // Filters
  el.querySelectorAll('[data-staff-tbl-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      mgmtTableFilter = btn.getAttribute('data-staff-tbl-filter');
      renderPOSTables(el, s);
    });
  });

  document.getElementById('mgmt-server-filter-staff')?.addEventListener('change', (e) => {
    mgmtServerFilter = e.target.value;
    renderPOSTables(el, s);
  });

  // Status changes
  el.querySelectorAll('[data-staff-set-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const newStatus = btn.getAttribute('data-staff-set-status');
      selectedTable.status = newStatus;
      store.save({ action: 'TABLE_STATUS_CHANGED' });
      showToast(`Table ${selectedTable.id} marked as ${newStatus}`, 'info');
      renderPOSTables(el, s);
    });
  });

  // Server assignment
  document.getElementById('mgmt-table-server-sel-staff')?.addEventListener('change', (e) => {
    selectedTable.assignedWaiter = e.target.value || null;
    store.save({ action: 'TABLE_WAITER_ASSIGNED' });
    showToast(`Table ${selectedTable.id} assigned to ${e.target.value || 'None'}`);
  });

  // Guests count stepper
  document.getElementById('guest-step-plus-staff')?.addEventListener('click', () => {
    selectedTable.guestCount = (selectedTable.guestCount || selectedTable.seats) + 1;
    store.save({ action: 'TABLE_GUESTS_UPDATED' });
    document.getElementById('guest-step-val-staff').textContent = selectedTable.guestCount;
  });
  document.getElementById('guest-step-minus-staff')?.addEventListener('click', () => {
    const cur = selectedTable.guestCount || selectedTable.seats;
    if (cur > 1) {
      selectedTable.guestCount = cur - 1;
      store.save({ action: 'TABLE_GUESTS_UPDATED' });
      document.getElementById('guest-step-val-staff').textContent = selectedTable.guestCount;
    }
  });

  // Guest inputs
  document.getElementById('mgmt-guest-name-input-staff')?.addEventListener('change', (e) => {
    selectedTable.guestName = e.target.value.trim();
    store.save({ action: 'TABLE_GUEST_NAME_UPDATED' });
  });
  document.getElementById('mgmt-guest-mobile-input-staff')?.addEventListener('change', (e) => {
    selectedTable.guestMobile = e.target.value.trim();
    store.save({ action: 'TABLE_GUEST_MOBILE_UPDATED' });
  });

  // GST toggle
  document.getElementById('mgmt-gst-toggle-staff')?.addEventListener('change', (e) => {
    mgmtGstEnabled = e.target.checked;
    renderPOSTables(el, s);
  });

  // Special request
  document.getElementById('mgmt-edit-cooking-req-staff')?.addEventListener('click', () => {
    const existing = selectedTable.specialRequest || '';
    const note = prompt(`Enter special cooking instructions for Table ${selectedTable.id}:`, existing);
    if (note !== null) {
      selectedTable.specialRequest = note.trim();
      store.save({ action: 'TABLE_COOKING_REQ_UPDATED' });
      document.getElementById('mgmt-cooking-req-text-staff').textContent = note.trim() || 'No special cooking requests. Tap Edit to add.';
      showToast('Special cooking request saved', 'success');
    }
  });

  // Add items modal
  document.getElementById('mgmt-btn-add-dishes-staff')?.addEventListener('click', () => {
    openDishPickerForStaffTable(selectedTable.id, el);
  });

  // Item quantity steppers
  el.querySelectorAll('[data-staff-item-plus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-staff-item-plus');
      if (activeOrder) {
        const it = activeOrder.items.find(x => x.id === dishId);
        if (it) {
          it.qty += 1;
          const sub = activeOrder.items.reduce((sum, x) => sum + (x.price * x.qty), 0);
          activeOrder.subtotal = sub;
          activeOrder.tax = mgmtGstEnabled ? Math.round(sub * 0.05) : 0;
          activeOrder.total = activeOrder.subtotal + activeOrder.tax;
          store.save({ action: 'TABLE_ORDER_QTY_INC' });
          renderPOSTables(el, s);
        }
      }
    });
  });

  el.querySelectorAll('[data-staff-item-minus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-staff-item-minus');
      if (activeOrder) {
        const it = activeOrder.items.find(x => x.id === dishId);
        if (it) {
          if (it.qty > 1) {
            it.qty -= 1;
          } else {
            activeOrder.items = activeOrder.items.filter(x => x.id !== dishId);
          }
          const sub = activeOrder.items.reduce((sum, x) => sum + (x.price * x.qty), 0);
          activeOrder.subtotal = sub;
          activeOrder.tax = mgmtGstEnabled ? Math.round(sub * 0.05) : 0;
          activeOrder.total = activeOrder.subtotal + activeOrder.tax;
          store.save({ action: 'TABLE_ORDER_QTY_DEC' });
          renderPOSTables(el, s);
        }
      }
    });
  });

  el.querySelectorAll('[data-staff-item-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-staff-item-del');
      if (activeOrder) {
        activeOrder.items = activeOrder.items.filter(x => x.id !== dishId);
        const sub = activeOrder.items.reduce((sum, x) => sum + (x.price * x.qty), 0);
        activeOrder.subtotal = sub;
        activeOrder.tax = mgmtGstEnabled ? Math.round(sub * 0.05) : 0;
        activeOrder.total = activeOrder.subtotal + activeOrder.tax;
        store.save({ action: 'TABLE_ORDER_ITEM_REMOVED' });
        renderPOSTables(el, s);
      }
    });
  });

  // Print KOT
  document.getElementById('mgmt-btn-print-kot-staff')?.addEventListener('click', () => {
    if (activeOrder) {
      printOrderReceipt(activeOrder.id);
    } else {
      showToast('No active order items to print KOT', 'info');
    }
  });

  // Settle & Bill
  document.getElementById('mgmt-btn-settle-staff')?.addEventListener('click', () => {
    if (activeOrder) {
      openTableRunningBillModal(activeOrder);
    }
  });

  // Transfer Table
  document.getElementById('mgmt-act-transfer-staff')?.addEventListener('click', () => {
    const availableTables = s.tables.filter(t => t.id !== selectedTable.id && t.status === 'Available');
    if (availableTables.length === 0) {
      showToast('No other available tables to transfer to', 'error');
      return;
    }
    const targetId = prompt(`Transfer Table ${selectedTable.id} order to which table? (${availableTables.map(t => t.id).join(', ')})`, availableTables[0].id);
    if (targetId && s.tables.some(t => t.id === targetId.toUpperCase())) {
      const dest = s.tables.find(t => t.id === targetId.toUpperCase());
      dest.status = selectedTable.status;
      dest.assignedWaiter = selectedTable.assignedWaiter;
      dest.guestName = selectedTable.guestName;
      dest.guestMobile = selectedTable.guestMobile;
      dest.specialRequest = selectedTable.specialRequest;
      if (activeOrder) {
        activeOrder.tableId = dest.id;
        dest.currentOrderId = activeOrder.id;
      }
      selectedTable.status = 'Available';
      selectedTable.currentOrderId = null;
      selectedTable.guestName = null;
      selectedTable.guestMobile = null;
      selectedTable.specialRequest = null;
      mgmtSelectedTableId = dest.id;
      store.save({ action: 'TABLE_TRANSFERRED' });
      showToast(`Order transferred from Table ${selectedTable.id} to Table ${dest.id}!`, 'success');
      renderPOSTables(el, s);
    }
  });

  // Merge Table
  document.getElementById('mgmt-act-merge-staff')?.addEventListener('click', () => {
    const otherTablesWithOrders = s.tables.filter(t => t.id !== selectedTable.id && s.orders.some(o => o.tableId === t.id && o.status !== 'Completed'));
    if (otherTablesWithOrders.length === 0) {
      showToast('No other occupied tables available to merge', 'info');
      return;
    }
    const sourceId = prompt(`Merge which table into Table ${selectedTable.id}? (${otherTablesWithOrders.map(t => t.id).join(', ')})`);
    if (sourceId) {
      const sourceOrder = s.orders.find(o => o.tableId === sourceId.toUpperCase() && o.status !== 'Completed');
      if (sourceOrder) {
        if (!activeOrder) {
          sourceOrder.tableId = selectedTable.id;
          selectedTable.currentOrderId = sourceOrder.id;
          selectedTable.status = 'Dining';
        } else {
          sourceOrder.items.forEach(srcIt => {
            const existing = activeOrder.items.find(x => x.id === srcIt.id);
            if (existing) existing.qty += srcIt.qty;
            else activeOrder.items.push(srcIt);
          });
          const sub = activeOrder.items.reduce((sum, x) => sum + (x.price * x.qty), 0);
          activeOrder.subtotal = sub;
          activeOrder.tax = mgmtGstEnabled ? Math.round(sub * 0.05) : 0;
          activeOrder.total = activeOrder.subtotal + activeOrder.tax;
          sourceOrder.status = 'Completed';
          sourceOrder.paymentStatus = 'Paid';
        }
        const srcTable = s.tables.find(t => t.id === sourceId.toUpperCase());
        if (srcTable) srcTable.status = 'Available';
        store.save({ action: 'TABLES_MERGED' });
        showToast(`Merged Table ${sourceId.toUpperCase()} into Table ${selectedTable.id}!`, 'success');
        renderPOSTables(el, s);
      }
    }
  });

  // Split Bill
  document.getElementById('mgmt-act-split-staff')?.addEventListener('click', () => {
    if (!activeOrder || activeOrder.items.length === 0) {
      showToast('No active bill to split on this table', 'info');
      return;
    }
    const splitCount = parseInt(prompt(`Split Bill of ${formatINR(grandTotal)} into how many equal parts?`, '2') || '0', 10);
    if (splitCount > 1) {
      const perPerson = Math.round(grandTotal / splitCount);
      alert(`Bill Split: ${splitCount} Guests × ${formatINR(perPerson)} each.`);
    }
  });
}

function openDishPickerForStaffTable(tableId, parentEl) {
  const modal = document.getElementById('staff-modal');
  const title = document.getElementById('staff-modal-title');
  const body = document.getElementById('staff-modal-body');
  if (!modal || !body) return;

  const s = store.state;
  if (title) title.textContent = `🍽️ Add Dishes to Table ${tableId} Order`;

  const categories = ['All', ...new Set(s.menu.map(d => d.category))];
  let catFilter = 'All';

  const renderPickerContent = () => {
    const dishes = catFilter === 'All' ? s.menu : s.menu.filter(d => d.category === catFilter);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;color:#FAF7F2;">
        <!-- Category Filter Pills -->
        <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;">
          ${categories.map(c => `
            <button type="button" class="staff-quick-pill ${catFilter === c ? 'selected' : ''}" data-staff-cat-pick="${c}" style="white-space:nowrap;">
              ${c}
            </button>
          `).join('')}
        </div>

        <!-- Dishes Grid -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(210px, 1fr));gap:10px;max-height:440px;overflow-y:auto;padding-right:4px;">
          ${dishes.map(d => `
            <div style="background:#151D18;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                  <strong style="font-size:0.92rem;color:#FFF;">${d.name}</strong>
                  <span style="font-size:0.75rem;">${d.veg ? '🟢' : '🔴'}</span>
                </div>
                <div style="font-size:0.75rem;color:#8C9993;margin-top:2px;">${d.category}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
                <span style="font-size:0.95rem;font-weight:700;color:#FBBF24;">${formatINR(d.price)}</span>
                <button type="button" class="btn btn-gold btn-sm" data-staff-add-dish-id="${d.id}" style="padding:4px 10px;font-size:0.78rem;font-weight:700;">
                  + Add
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;justify-content:flex-end;margin-top:6px;border-top:1px solid rgba(255,255,255,0.08);padding-top:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="staff-picker-done-btn">Done Adding Dishes</button>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-staff-cat-pick]').forEach(b => {
      b.addEventListener('click', () => {
        catFilter = b.getAttribute('data-staff-cat-pick');
        renderPickerContent();
      });
    });

    body.querySelectorAll('[data-staff-add-dish-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dishId = btn.getAttribute('data-staff-add-dish-id');
        const dish = s.menu.find(m => m.id === dishId);
        if (!dish) return;

        let order = s.orders.find(o => o.tableId === tableId && o.status !== 'Completed' && o.paymentStatus !== 'Paid');
        if (!order) {
          order = {
            id: `ORD-${Date.now().toString().slice(-4)}`,
            kotNo: s.orders.length > 0 ? Math.max(...s.orders.map(o => o.kotNo || 100)) + 1 : 101,
            mode: 'Dine-In',
            tableId: tableId,
            items: [{ id: dish.id, name: dish.name, price: dish.price, qty: 1 }],
            subtotal: dish.price,
            tax: mgmtGstEnabled ? Math.round(dish.price * 0.05) : 0,
            total: dish.price + (mgmtGstEnabled ? Math.round(dish.price * 0.05) : 0),
            status: 'New',
            paymentStatus: 'Unpaid',
            createdAt: nowISO()
          };
          s.orders.unshift(order);
          const table = s.tables.find(t => t.id === tableId);
          if (table) {
            table.status = 'Dining';
            table.currentOrderId = order.id;
          }
        } else {
          const existing = order.items.find(x => x.id === dish.id);
          if (existing) {
            existing.qty += 1;
          } else {
            order.items.push({ id: dish.id, name: dish.name, price: dish.price, qty: 1 });
          }
          const sub = order.items.reduce((sum, x) => sum + (x.price * x.qty), 0);
          order.subtotal = sub;
          order.tax = mgmtGstEnabled ? Math.round(sub * 0.05) : 0;
          order.total = order.subtotal + order.tax;
          const table = s.tables.find(t => t.id === tableId);
          if (table && table.status === 'Available') table.status = 'Dining';
        }

        store.save({ action: 'TABLE_ITEM_ADDED' });
        showToast(`Added ${dish.name} to Table ${tableId}`, 'success');
      });
    });

    document.getElementById('staff-picker-done-btn')?.addEventListener('click', () => {
      modal.classList.add('hidden');
      renderPOSTables(parentEl, s);
    });
  };

  renderPickerContent();
  modal.classList.remove('hidden');
}

// =========================================================================
// 5. ALL ORDERS & BILLS VIEW
// =========================================================================
function renderPOSOrders(el, s) {
  el.innerHTML = `
    <div class="pos-terminal-dark tab-content-animate">
      <div class="pos-dark-header">
        <div style="display:flex;align-items:center;gap:12px;">
          <button type="button" class="pos-header-btn" id="pos-orders-back-btn">← Back to Table Management</button>
          <h2 class="pos-greeting-title" style="margin:0;font-size:1.35rem;">📋 Restaurant Orders, KOTs & Tax Invoices</h2>
        </div>
        <button type="button" class="pos-header-btn btn-gold-pill" id="pos-orders-new-btn">+ Take New Order</button>
      </div>

      <div class="panel-card" style="margin-top:14px;">
        <table class="portal-table">
          <thead>
            <tr>
              <th>KOT #</th>
              <th>Destination</th>
              <th>Items Ordered</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${s.orders.map(o => {
              const target = o.tableId ? `🪑 Table ${o.tableId}` : o.roomNo ? `🛏️ Room ${o.roomNo}` : '🥡 Takeaway';
              return `
                <tr>
                  <td><strong>#${o.kotNo}</strong></td>
                  <td>${target}</td>
                  <td style="font-size:0.82rem;">${o.items.map(it => `${it.qty}× ${it.name}`).join(', ')}</td>
                  <td><strong>${formatINR(o.total)}</strong></td>
                  <td><span class="badge ${o.status === 'Completed' ? 'badge-ok' : o.status === 'Preparing' ? 'badge-warn' : 'badge-info'}">${o.status}</span></td>
                  <td><span class="badge ${o.paymentStatus === 'Paid' ? 'badge-ok' : 'badge-warn'}">${o.paymentStatus} (${o.paymentMethod || 'Desk'})</span></td>
                  <td>
                    <button type="button" class="btn btn-outline btn-sm" data-order-reprint="${o.id}">🖨️ Print</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="7" style="text-align:center;color:#999;">No orders found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('pos-orders-back-btn')?.addEventListener('click', () => {
    posActiveSubView = 'tables';
    renderPOS(el);
  });

  document.getElementById('pos-orders-new-btn')?.addEventListener('click', () => {
    posActiveSubView = 'billing';
    renderPOS(el);
  });

  el.querySelectorAll('[data-order-reprint]').forEach(btn => {
    btn.addEventListener('click', () => {
      const oId = btn.getAttribute('data-order-reprint');
      printOrderReceipt(oId);
    });
  });
}

// =========================================================================
// S6: KITCHEN DISPLAY SYSTEM (KDS)
// =========================================================================
function renderKDS(el) {
  const s = store.state;
  const activeOrders = s.orders.filter(o => o.status !== 'Completed' && o.status !== 'Cancelled');

  el.innerHTML = `
    <div class="panel-card" style="margin-bottom:18px;">
      <div class="panel-head">
        <h3>Active Kitchen Tickets (${activeOrders.length})</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${s.menuItems.slice(0, 6).map(m => `
            <button type="button" class="btn btn-sm ${m.available ? 'btn-outline' : 'btn-danger'}" data-toggle-avail="${m.id}">
              ${m.available ? '✓' : '⏸ Paused:'} ${m.name.split(' ')[0]}
            </button>
          `).join('')}
        </div>
      </div>
      <div class="kds-board">
        ${activeOrders.map(o => `
          <div class="kds-ticket status-${o.status}">
            <div class="kds-ticket-head">
              <div>
                <strong style="font-size:1.1rem;color:var(--gold);">KOT #${o.kotNo}</strong>
                <div style="font-size:0.78rem;opacity:0.8;">${o.mode} ${o.roomNo ? '• Room ' + o.roomNo : o.tableId ? '• ' + o.tableId : ''}</div>
              </div>
              <span class="badge badge-gold">${o.status}</span>
            </div>
            <div>
              ${o.items.map((it, idx) => `
                <div class="kds-item-row">
                  <span style="${it.ready ? 'text-decoration:line-through;opacity:0.6;' : ''}"><strong>${it.qty}×</strong> ${it.name} ${it.notes ? `<br><small style="color:#FBBF24;">Note: ${it.notes}</small>` : ''}</span>
                  <input type="checkbox" ${it.ready ? 'checked' : ''} data-kds-item="${o.id}:${idx}" title="Mark item ready">
                </div>
              `).join('')}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:8px;">
              ${o.status === 'New' ? `<button type="button" class="btn btn-gold btn-sm" data-kds-step="${o.id}:Accepted">Accept & Deduct Stock</button>` : ''}
              ${o.status === 'Accepted' ? `<button type="button" class="btn btn-gold btn-sm" data-kds-step="${o.id}:Preparing">Start Preparing</button>` : ''}
              ${o.status === 'Preparing' ? `<button type="button" class="btn btn-primary btn-sm" data-kds-step="${o.id}:Ready">Mark Ready (Notify Staff)</button>` : ''}
              ${o.status === 'Ready' ? `<button type="button" class="btn btn-primary btn-sm" data-kds-step="${o.id}:Completed">Served / Bump</button>` : ''}
              <button type="button" class="btn btn-outline btn-sm" data-kds-print="${o.id}">🖨️ Receipt</button>
              <button type="button" class="btn btn-danger btn-sm" data-kds-step="${o.id}:Cancelled">Cancel</button>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-muted);">No active kitchen tickets right now.</p>'}
      </div>
    </div>
  `;

  el.querySelectorAll('[data-toggle-avail]').forEach(btn => btn.addEventListener('click', () => {
    const m = store.state.menuItems.find(x => x.id === btn.getAttribute('data-toggle-avail'));
    if (m) {
      m.available = !m.available;
      store.logAudit(currentStaff.name, currentStaff.role, 'MENU_TOGGLE', `${m.name} set to ${m.available ? 'Available' : 'Paused'}`);
      store.save({ action: 'MENU_TOGGLE' });
    }
  }));

  el.querySelectorAll('[data-kds-item]').forEach(chk => chk.addEventListener('change', () => {
    const [oid, idx] = chk.getAttribute('data-kds-item').split(':');
    const o = store.state.orders.find(x => x.id === oid);
    if (o && o.items[Number(idx)]) {
      o.items[Number(idx)].ready = chk.checked;
      store.save({ action: 'KDS_ITEM_READY' });
    }
  }));

  el.querySelectorAll('[data-kds-step]').forEach(btn => btn.addEventListener('click', () => {
    const [oid, nextStatus] = btn.getAttribute('data-kds-step').split(':');
    const o = store.state.orders.find(x => x.id === oid);
    if (!o) return;
    if (nextStatus === 'Accepted' && !o.inventoryDeducted) {
      adjustInventoryForOrder(o, -1);
      o.inventoryDeducted = true;
    }
    if (nextStatus === 'Cancelled' && o.inventoryDeducted) {
      adjustInventoryForOrder(o, +1);
      o.inventoryDeducted = false;
    }
    o.status = nextStatus;
    if (nextStatus === 'Ready') {
      store.pushNotification('Restaurant Staff', `KOT #${o.kotNo} is READY for pickup (${o.roomNo ? 'Room ' + o.roomNo : o.tableId || 'Takeaway'})`);
    }
    store.logAudit(currentStaff.name, currentStaff.role, 'KDS_STATUS', `KOT #${o.kotNo} → ${nextStatus}`);
    store.save({ action: 'KDS_STATUS' });
  }));

  el.querySelectorAll('[data-kds-print]').forEach(btn => btn.addEventListener('click', () => {
    printOrderReceipt(btn.getAttribute('data-kds-print'));
  }));
}

// =========================================================================
// S7, S8, S9, S10, S11, S12
// =========================================================================
function renderHousekeeping(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Housekeeping Task Queue (${s.housekeepingTasks.length})</h3></div>
      ${s.housekeepingTasks.map(t => `
        <div style="border:1px solid var(--border);border-radius:var(--r-md);padding:14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <strong>Room ${t.roomNo} — ${t.type}</strong> <span class="badge ${t.status === 'Completed' ? 'badge-ok' : 'badge-warn'}">${t.status}</span><br>
            <small style="color:var(--text-muted);">Assigned: ${t.assignedTo} • Priority: ${t.priority} • ${t.notes}</small>
          </div>
          <div style="display:flex;gap:8px;">
            ${t.status !== 'Completed' ? `<button type="button" class="btn btn-primary btn-sm" data-hk-done="${t.id}">Complete & Approve Room</button>` : '<span class="badge badge-ok">✓ Supervisor Approved</span>'}
          </div>
        </div>
      `).join('')}
    </div>
  `;
  el.querySelectorAll('[data-hk-done]').forEach(b => b.addEventListener('click', () => {
    const t = store.state.housekeepingTasks.find(x => x.id === b.getAttribute('data-hk-done'));
    if (!t) return;
    t.status = 'Completed';
    t.supervisorApproved = true;
    const rm = store.state.rooms.find(r => r.roomNo === t.roomNo);
    if (rm) {
      rm.hkStatus = 'Inspected';
      if (rm.status === 'Dirty' || rm.status === 'Cleaning') rm.status = 'Available';
    }
    store.logAudit(currentStaff.name, currentStaff.role, 'HK_COMPLETE', `Room ${t.roomNo} cleaned & inspected`);
    store.save({ action: 'HK_COMPLETE' });
    showToast(`Room ${t.roomNo} marked Inspected & Available!`);
  }));
}

function renderServiceRequests(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Unified Guest Request & Service Desk</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Room</th><th>Request</th><th>Department</th><th>Assigned</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${s.serviceRequests.map(sr => `
              <tr>
                <td><strong>${sr.roomNo}</strong></td>
                <td>${sr.title}<br><small style="color:var(--text-muted);">${sr.notes}</small></td>
                <td><span class="badge badge-info">${sr.department}</span></td>
                <td>${sr.assignedTo}</td>
                <td><span class="badge ${sr.status === 'Completed' ? 'badge-ok' : 'badge-warn'}">${sr.status}</span></td>
                <td>
                  ${sr.status !== 'Completed' ? `<button type="button" class="btn btn-primary btn-sm" data-sr-done="${sr.id}">Mark Completed</button>` : '✓ Done'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  el.querySelectorAll('[data-sr-done]').forEach(b => b.addEventListener('click', () => {
    const sr = store.state.serviceRequests.find(x => x.id === b.getAttribute('data-sr-done'));
    if (sr) {
      sr.status = 'Completed';
      store.logAudit(currentStaff.name, currentStaff.role, 'SR_COMPLETE', `Completed ${sr.title} for Room ${sr.roomNo}`);
      store.save({ action: 'SR_COMPLETE' });
    }
  }));
}

function renderMaintenance(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Maintenance Tickets & Equipment</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Room</th><th>Equipment</th><th>Issue</th><th>Cost</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${s.maintenanceTickets.map(m => `
              <tr>
                <td><strong>${m.roomNo}</strong></td>
                <td>${m.equipment}</td>
                <td>${m.issue}</td>
                <td>${formatINR(m.cost)}</td>
                <td><span class="badge ${m.status === 'Resolved' ? 'badge-ok' : 'badge-danger'}">${m.status}</span></td>
                <td>${m.status !== 'Resolved' ? `<button type="button" class="btn btn-primary btn-sm" data-mt-res="${m.id}">Resolve & Free Room</button>` : '✓ Resolved'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  el.querySelectorAll('[data-mt-res]').forEach(b => b.addEventListener('click', () => {
    const m = store.state.maintenanceTickets.find(x => x.id === b.getAttribute('data-mt-res'));
    if (m) {
      m.status = 'Resolved';
      const rm = store.state.rooms.find(r => r.roomNo === m.roomNo);
      if (rm && rm.status === 'Maintenance') rm.status = 'Available';
      store.logAudit(currentStaff.name, currentStaff.role, 'MT_RESOLVED', `Resolved ${m.equipment} in Room ${m.roomNo}`);
      store.save({ action: 'MT_RESOLVED' });
    }
  }));
}

function renderInventory(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Inventory & Kitchen Stock (Auto-Deducted on KOT Accept)</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Item</th><th>Category</th><th>Stock</th><th>Min Alert</th><th>Unit Cost</th><th>Quick Stock + / -</th></tr></thead>
          <tbody>
            ${s.inventory.map(inv => `
              <tr>
                <td><strong>${inv.name}</strong></td>
                <td>${inv.category}</td>
                <td><span class="badge ${inv.stock <= inv.minStock ? 'badge-danger' : 'badge-ok'}">${inv.stock} ${inv.unit}</span></td>
                <td>${inv.minStock} ${inv.unit}</td>
                <td>${formatINR(inv.costPerUnit)}</td>
                <td style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" data-inv-adj="${inv.id}:1">+1</button>
                  <button type="button" class="btn btn-outline btn-sm" data-inv-adj="${inv.id}:-1">-1</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  el.querySelectorAll('[data-inv-adj]').forEach(b => b.addEventListener('click', () => {
    const [id, delta] = b.getAttribute('data-inv-adj').split(':');
    const inv = store.state.inventory.find(x => x.id === id);
    if (inv) {
      inv.stock = Math.max(0, Number((inv.stock + Number(delta)).toFixed(2)));
      store.logAudit(currentStaff.name, currentStaff.role, 'INV_ADJ', `${inv.name} adjusted by ${delta}`);
      store.save({ action: 'INV_ADJ' });
    }
  }));
}

function renderShifts(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Staff Attendance & Shift Roster</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Employee</th><th>Role</th><th>Shift</th><th>Last Check-In</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${s.employees.map(emp => `
              <tr>
                <td><strong>${emp.name}</strong></td>
                <td>${emp.role}</td>
                <td>${emp.shift}</td>
                <td>${emp.lastCheckIn}</td>
                <td><span class="badge ${emp.status === 'On Duty' ? 'badge-ok' : 'badge-neutral'}">${emp.status}</span></td>
                <td><button type="button" class="btn btn-outline btn-sm" data-emp-toggle="${emp.id}">${emp.status === 'On Duty' ? 'Clock Out' : 'Clock In'}</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  el.querySelectorAll('[data-emp-toggle]').forEach(b => b.addEventListener('click', () => {
    const emp = store.state.employees.find(x => x.id === b.getAttribute('data-emp-toggle'));
    if (emp) {
      emp.status = emp.status === 'On Duty' ? 'Off Duty' : 'On Duty';
      if (emp.status === 'On Duty') emp.lastCheckIn = todayStr(0) + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      store.save({ action: 'ATTENDANCE' });
    }
  }));
}

function renderShiftClosing(el) {
  const s = store.state;
  const paidRoom = s.bookings.reduce((sum, b) => sum + (b.paidAmount || 0), 0);
  const restSales = s.orders.filter(o => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0);
  const expTotal = s.expenses.reduce((sum, e) => sum + e.amount, 0);

  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>S12 • End-of-Shift Cash & Payment Reconciliation</h3></div>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Bookings Collected</div><div class="kpi-val">${formatINR(paidRoom)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Restaurant Sales</div><div class="kpi-val">${formatINR(restSales)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Recorded Expenses</div><div class="kpi-val">${formatINR(expTotal)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Shift Closings Logged</div><div class="kpi-val">${s.shiftClosings.length}</div></div>
      </div>
      <form id="shift-close-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end;">
        <div><label>Physical Cash in Drawer (₹)</label><input type="number" id="sc-cash" class="field-input" style="width:100%;" value="5000" required></div>
        <div><label>UPI / Gateway Verified (₹)</label><input type="number" id="sc-upi" class="field-input" style="width:100%;" value="${paidRoom}" required></div>
        <div><label>Shift Notes / Variance Reason</label><input type="text" id="sc-notes" class="field-input" style="width:100%;" placeholder="All bills reconciled"></div>
        <button type="submit" class="btn btn-primary">Lock & Close Shift</button>
      </form>
    </div>
  `;
  document.getElementById('shift-close-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.state.shiftClosings.unshift({
      id: 'SC-' + Date.now(),
      date: todayStr(0),
      staff: currentStaff.name,
      cash: Number(document.getElementById('sc-cash').value),
      upi: Number(document.getElementById('sc-upi').value),
      notes: document.getElementById('sc-notes').value,
      closedAt: nowISO()
    });
    store.logAudit(currentStaff.name, currentStaff.role, 'SHIFT_CLOSED', 'Shift reconciled and closed');
    store.save({ action: 'SHIFT_CLOSED' });
    showToast('Shift closed & reconciliation sent to Owner Dashboard!');
  });
}

function bindGlobalEvents() {
  document.getElementById('staff-login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const empId = document.getElementById('login-employee-select').value;
    const pin = document.getElementById('login-pin').value.trim();
    const emp = store.state.employees.find(x => x.id === empId);
    if (!emp || emp.pin !== pin) {
      showToast('Invalid PIN for selected staff member.', 'danger');
      return;
    }
    loginAs(emp);
  });

  document.getElementById('staff-logout-btn')?.addEventListener('click', () => {
    currentStaff = null;
    document.getElementById('staff-app-shell').classList.add('hidden');
    document.getElementById('staff-mobile-nav').classList.add('hidden');
    document.getElementById('staff-login-screen').classList.remove('hidden');
  });

  document.getElementById('staff-sidebar-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchView(btn.getAttribute('data-view'));
  });
  document.getElementById('staff-mobile-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchView(btn.getAttribute('data-view'));
  });

  document.getElementById('btn-quick-walkin')?.addEventListener('click', openWalkInModal);
  document.getElementById('staff-modal-close')?.addEventListener('click', () => {
    document.getElementById('staff-modal').classList.add('hidden');
  });
  document.getElementById('btn-kds-sound')?.addEventListener('click', (e) => {
    kdsSoundEnabled = !kdsSoundEnabled;
    e.target.textContent = kdsSoundEnabled ? '🔔 Alerts ON' : '🔕 Alerts OFF';
  });
}
