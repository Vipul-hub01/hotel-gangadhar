/**
 * HOTEL GANGADHAR OS — DIGITAL GUEST & TABLE QR PORTAL (C5)
 * Seamlessly handles both Room Service (Rooms 301-405) and Dine-In (Tables T1-T6)
 */
import { store, todayStr, nowISO } from './store.js?v=4';
import { calculateOrderTotals, computeFolioSummary, formatINR } from './tariff-engine.js';

let currentMode = 'room'; // 'room' | 'table'
let currentRoomNo = '301';
let currentTableId = 'T1';
let rpCart = [];

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const reqTable = params.get('table');
  const reqRoom = params.get('room');

  if (reqTable && store.state.tables.some(t => t.id === reqTable.toUpperCase())) {
    currentMode = 'table';
    currentTableId = reqTable.toUpperCase();
  } else if (reqRoom && store.state.rooms.some(r => r.roomNo === reqRoom)) {
    currentMode = 'room';
    currentRoomNo = reqRoom;
  } else if (reqTable) {
    currentMode = 'table';
    currentTableId = 'T1';
  } else {
    currentMode = 'room';
    currentRoomNo = '301';
  }

  initLocationSwitcher();
  renderPortal();
  bindEvents();

  store.subscribe(() => renderPortal());
});

function initLocationSwitcher() {
  const sel = document.getElementById('rp-room-switcher');
  if (!sel) return;

  const roomOpts = store.state.rooms.map(r =>
    `<option value="room:${r.roomNo}" ${currentMode === 'room' && r.roomNo === currentRoomNo ? 'selected' : ''}>🛏️ Room ${r.roomNo} (${r.status})</option>`
  ).join('');

  const tableOpts = store.state.tables.map(t =>
    `<option value="table:${t.id}" ${currentMode === 'table' && t.id === currentTableId ? 'selected' : ''}>🍽️ ${t.name} (${t.status})</option>`
  ).join('');

  sel.innerHTML = `
    <optgroup label="Hotel Guest Rooms (10)">
      ${roomOpts}
    </optgroup>
    <optgroup label="Restaurant Dine-In Tables (6)">
      ${tableOpts}
    </optgroup>
  `;

  sel.addEventListener('change', () => {
    const [mode, id] = sel.value.split(':');
    currentMode = mode;
    if (mode === 'room') currentRoomNo = id;
    else currentTableId = id;
    rpCart = [];
    renderPortal();
  });
}

function getActiveBooking() {
  return store.state.bookings.find(b => b.roomNo === currentRoomNo && b.status === 'CheckedIn');
}

function renderPortal() {
  const titleEl = document.getElementById('rp-room-title');
  const statusEl = document.getElementById('rp-guest-status');
  const orderHeading = document.getElementById('rp-order-heading');
  const orderSubtitle = document.getElementById('rp-order-subtitle');
  const placeOrderBtn = document.getElementById('rp-place-order-btn');
  const liveSectionTitle = document.getElementById('rp-live-section-title');

  if (currentMode === 'table') {
    const table = store.state.tables.find(t => t.id === currentTableId) || { id: currentTableId, name: `Table ${currentTableId}`, status: 'Available', seats: 4 };
    if (titleEl) titleEl.textContent = `${table.name} Dine-In Portal`;
    if (statusEl) {
      statusEl.innerHTML = `<span class="badge badge-ok">QR Table Active</span> Table ${table.id} • ${table.seats} Seats • Status: <strong>${table.status}</strong> • Tadoli Highway Restaurant`;
    }
    if (orderHeading) orderHeading.textContent = `Order Food to ${table.name}`;
    if (orderSubtitle) orderSubtitle.textContent = 'Orders go directly to the Kitchen KDS. Pay via UPI or Cash upon dining.';
    if (placeOrderBtn) placeOrderBtn.textContent = `Send Order to Kitchen (${table.name})`;
    if (liveSectionTitle) liveSectionTitle.textContent = `Live Table ${table.id} Orders`;

    renderTableQuickActions();
  } else {
    const room = store.state.rooms.find(r => r.roomNo === currentRoomNo);
    const booking = getActiveBooking();
    if (titleEl) titleEl.textContent = `Room ${currentRoomNo} Service Portal`;
    if (statusEl) {
      if (booking) {
        statusEl.innerHTML = `<span class="badge badge-ok">QR Active</span> Welcome, <strong>${booking.guestName}</strong> (${booking.id}) • Token: <code>${room?.qrToken || 'HG-' + currentRoomNo}</code>`;
      } else {
        statusEl.innerHTML = `<span class="badge badge-warn">Unoccupied / Demo Mode</span> Room ${currentRoomNo} is currently <strong>${room?.status}</strong>. Live room billing connects once checked in.`;
      }
    }
    if (orderHeading) orderHeading.textContent = `Order Food to Room ${currentRoomNo}`;
    if (orderSubtitle) orderSubtitle.textContent = 'Orders are billed to your room folio and sent directly to our kitchen.';
    if (placeOrderBtn) placeOrderBtn.textContent = `Send Order to Room ${currentRoomNo}`;
    if (liveSectionTitle) liveSectionTitle.textContent = `Live Requests & Room Folio`;

    renderRoomQuickActions();
  }

  renderMenu();
  renderCart();
  renderLiveStatus();
}

function renderRoomQuickActions() {
  const container = document.getElementById('rp-actions-grid');
  if (!container) return;
  container.innerHTML = `
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Water" data-dept="Housekeeping" data-title="2 Drinking Water Bottles">
      <div style="font-size:1.5rem;margin-bottom:6px;">💧</div>
      <strong>Drinking Water</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Request fresh bottled water</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Housekeeping" data-dept="Housekeeping" data-title="Room Cleaning Request">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧹</div>
      <strong>Housekeeping</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Room cleaning & fresh bed makeup</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Fresh Towels" data-dept="Housekeeping" data-title="Fresh Towels & Toiletries">
      <div style="font-size:1.5rem;margin-bottom:6px;">🛁</div>
      <strong>Towels & Toiletries</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Fresh bath towels & soap kit</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Laundry" data-dept="Housekeeping" data-title="Laundry Pickup">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧺</div>
      <strong>Laundry Pickup</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Request laundry collection</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Travel Desk" data-dept="Reception" data-title="Taxi / Sightseeing Assistance">
      <div style="font-size:1.5rem;margin-bottom:6px;">🚕</div>
      <strong>Travel Desk</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Khajjiar & Chamera Lake taxi</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Reception" data-dept="Reception" data-title="Front Desk Call">
      <div style="font-size:1.5rem;margin-bottom:6px;">🛎️</div>
      <strong>Message Reception</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Direct front desk assistance</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" id="rp-open-maint-btn">
      <div style="font-size:1.5rem;margin-bottom:6px;">🔧</div>
      <strong>Maintenance</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">AC, TV, Geyser or Wi-Fi help</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-sr="Checkout" data-dept="Reception" data-title="Final Bill & Express Checkout">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧾</div>
      <strong>Request Checkout</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Prepare bill & luggage help</p>
    </button>
  `;
  document.getElementById('rp-maint-box-wrapper')?.classList.remove('hidden');
}

function renderTableQuickActions() {
  const container = document.getElementById('rp-actions-grid');
  if (!container) return;
  container.innerHTML = `
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Water" data-title="Extra Drinking Water">
      <div style="font-size:1.5rem;margin-bottom:6px;">💧</div>
      <strong>Drinking Water</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Warm or cold water carafe</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Cutlery" data-title="Extra Plates & Cutlery">
      <div style="font-size:1.5rem;margin-bottom:6px;">🍽️</div>
      <strong>Plates & Cutlery</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Extra spoons, forks, bowls</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Condiments" data-title="Pickles & Mint Chutney">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧂</div>
      <strong>Chutney & Pickles</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Fresh mint chutney & Pahadi pickle</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Server" data-title="Call Steward to Table">
      <div style="font-size:1.5rem;margin-bottom:6px;">🛎️</div>
      <strong>Call Steward</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Request waiter to table</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Napkins" data-title="Extra Paper Napkins">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧻</div>
      <strong>Napkins & Tissues</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Fresh napkins and wipes</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Clean" data-title="Table Clean / Wipe">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧹</div>
      <strong>Clear Table</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Clear empty plates & wipe</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Bill" data-title="Bill Request at Table">
      <div style="font-size:1.5rem;margin-bottom:6px;">🧾</div>
      <strong>Request Bill</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">UPI QR / Cash settlement</p>
    </button>
    <button type="button" class="info-card" style="text-align:left;cursor:pointer;" data-table-sr="Special" data-title="Chef Special Request">
      <div style="font-size:1.5rem;margin-bottom:6px;">👨‍🍳</div>
      <strong>Ask the Chef</strong>
      <p style="font-size:0.8rem;color:var(--text-muted);margin:4px 0 0;">Custom spice & dietary note</p>
    </button>
  `;
  document.getElementById('rp-maint-box-wrapper')?.classList.add('hidden');
}

function renderMenu() {
  const list = document.getElementById('rp-menu-list');
  if (!list) return;
  const items = store.state.menuItems.filter(m => m.available);
  list.innerHTML = items.map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border:1px solid var(--border);border-radius:var(--r-sm);gap:12px;background:var(--card-bg, #fff);">
      <div>
        <div style="font-weight:600;font-size:0.92rem;display:flex;align-items:center;gap:6px;">
          <span>${m.veg ? '🟢' : '🔴'}</span>
          <span>${m.name}</span>
          <small style="color:var(--text-muted);font-weight:normal;">(${m.category})</small>
        </div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">
          ${m.portion} • <strong style="color:var(--forest);">${formatINR(m.price)}</strong>
          ${m.description ? ` • <em>${m.description.slice(0, 55)}...</em>` : ''}
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-rp-add="${m.id}" style="padding:5px 12px;font-weight:600;">+ Add</button>
    </div>
  `).join('');
}

function renderCart() {
  const el = document.getElementById('rp-cart-list');
  if (!el) return;
  if (rpCart.length === 0) {
    el.innerHTML = `<p style="font-size:0.85rem;color:var(--text-muted);padding:12px 0;">Your plate is empty. Add dishes from the menu to place an order.</p>`;
    return;
  }
  const totals = calculateOrderTotals(store.state, rpCart);
  el.innerHTML = rpCart.map((c, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;font-size:0.85rem;border-bottom:1px dashed var(--border);">
      <div>
        <span style="font-weight:600;">${c.qty}× ${c.name}</span>
        <div style="font-size:0.75rem;color:var(--text-muted);">${formatINR(c.price)} each</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <strong>${formatINR(c.price * c.qty)}</strong>
        <button type="button" class="btn btn-outline btn-sm" data-rp-rem="${idx}" style="padding:2px 7px;font-size:0.8rem;line-height:1;" title="Remove">✕</button>
      </div>
    </div>
  `).join('') + `
    <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);">
      <div style="display:flex;justify-content:space-between;font-size:0.82rem;color:var(--text-muted);">
        <span>Subtotal</span><span>${formatINR(totals.subtotal)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.82rem;color:var(--text-muted);">
        <span>Restaurant GST (5%)</span><span>${formatINR(totals.tax)}</span>
      </div>
      <div class="sum-line total" style="margin-top:6px;font-weight:700;font-size:1.05rem;color:var(--forest);">
        <span>Total Payable</span><span>${formatINR(totals.total)}</span>
      </div>
    </div>
  `;
}

function renderLiveStatus() {
  const el = document.getElementById('rp-live-status');
  if (!el) return;

  if (currentMode === 'table') {
    const tableOrders = store.state.orders.filter(o => o.tableId === currentTableId).slice(0, 5);
    const table = store.state.tables.find(t => t.id === currentTableId);

    el.innerHTML = `
      <div class="summary-box" style="margin-bottom:12px;padding:12px;background:rgba(217,119,6,0.06);border-left:3px solid var(--gold);">
        <div style="font-size:0.85rem;font-weight:600;color:var(--forest);">Table ${currentTableId} Live State:</div>
        <div style="font-size:0.82rem;margin-top:4px;">Status: <strong>${table?.status || 'Available'}</strong> • Seats: ${table?.seats || 4}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">Orders submitted here route directly to the Kitchen Display System (KDS).</div>
      </div>
      <div style="font-size:0.82rem;font-weight:600;margin-bottom:8px;">Recent KDS Tickets for Table ${currentTableId}:</div>
      ${tableOrders.length ? tableOrders.map(o => `
        <div style="font-size:0.82rem;padding:8px;border:1px solid var(--border);border-radius:var(--r-sm);margin-bottom:6px;background:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>KOT #${o.kotNo} (${o.mode})</strong>
            <span class="badge ${o.status === 'Ready' ? 'badge-ok' : o.status === 'Preparing' ? 'badge-warn' : 'badge-info'}">${o.status}</span>
          </div>
          <div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px;">
            ${o.items.map(i => `${i.qty}× ${i.name}`).join(', ')} • ${formatINR(o.total)}
          </div>
        </div>
      `).join('') : '<div style="font-size:0.8rem;color:var(--text-muted);padding:8px 0;">No active orders yet. Order from the menu above.</div>'}
    `;
  } else {
    const booking = getActiveBooking();
    const roomRequests = store.state.serviceRequests.filter(sr => sr.roomNo === currentRoomNo).slice(0, 4);
    const roomOrders = store.state.orders.filter(o => o.roomNo === currentRoomNo).slice(0, 4);
    const folio = booking ? computeFolioSummary(booking) : null;

    el.innerHTML = `
      ${folio ? `
        <div class="summary-box" style="margin-bottom:12px;padding:12px;">
          <div class="sum-line"><span>Total Folio Charges</span><strong>${formatINR(folio.charges)}</strong></div>
          <div class="sum-line"><span>Payments</span><span style="color:var(--ok);">-${formatINR(folio.payments)}</span></div>
          <div class="sum-line total" style="font-size:1rem;"><span>Current Balance</span><span>${formatINR(folio.balanceDue)}</span></div>
        </div>
      ` : ''}
      <div style="font-size:0.8rem;font-weight:600;margin-bottom:6px;">Recent Food Orders:</div>
      ${roomOrders.length ? roomOrders.map(o => `
        <div style="font-size:0.8rem;padding:6px 0;border-bottom:1px dashed var(--border);">
          <div style="display:flex;justify-content:space-between;">
            <strong>KOT #${o.kotNo}</strong>
            <span class="badge ${o.status === 'Ready' ? 'badge-ok' : o.status === 'Preparing' ? 'badge-warn' : 'badge-info'}">${o.status}</span>
          </div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${formatINR(o.total)} • ${o.paymentStatus}</div>
        </div>
      `).join('') : '<div style="font-size:0.8rem;color:var(--text-muted);">No room orders yet.</div>'}
      <div style="font-size:0.8rem;font-weight:600;margin:12px 0 6px;">Service Requests:</div>
      ${roomRequests.length ? roomRequests.map(sr => `
        <div style="font-size:0.8rem;padding:4px 0;">${sr.title} — <span class="badge badge-warn">${sr.status}</span></div>
      `).join('') : '<div style="font-size:0.8rem;color:var(--text-muted);">No requests yet.</div>'}
    `;
  }
}

function bindEvents() {
  // Service requests (Room Mode)
  document.getElementById('rp-actions-grid')?.addEventListener('click', (e) => {
    // Room Service Requests
    const srBtn = e.target.closest('[data-sr]');
    if (srBtn) {
      const category = srBtn.getAttribute('data-sr');
      const department = srBtn.getAttribute('data-dept');
      const title = srBtn.getAttribute('data-title');

      store.state.serviceRequests.unshift({
        id: 'SR-' + Date.now(),
        roomNo: currentRoomNo,
        category,
        department,
        title,
        priority: category === 'Checkout' ? 'High' : 'Normal',
        status: 'New',
        assignedTo: department === 'Housekeeping' ? 'Sunita Devi' : 'Priya Thakur',
        slaMinutes: 15,
        notes: `Requested via Room ${currentRoomNo} QR Portal`,
        createdAt: nowISO()
      });
      store.pushNotification(department, `Room ${currentRoomNo} → ${title}`);
      store.logAudit(`Room ${currentRoomNo}`, 'Guest QR', 'SERVICE_REQUEST', title);
      store.save({ action: 'ROOM_SERVICE_REQUEST' });
      showToast(`Sent to ${department}: ${title}`);
      renderPortal();
      return;
    }

    // Table Service Requests (Table Mode)
    const tableBtn = e.target.closest('[data-table-sr]');
    if (tableBtn) {
      const title = tableBtn.getAttribute('data-title');
      const srType = tableBtn.getAttribute('data-table-sr');
      
      store.state.serviceRequests.unshift({
        id: 'SR-' + Date.now(),
        roomNo: null,
        category: 'Restaurant',
        department: 'Restaurant',
        title: `Table ${currentTableId} Request: ${title}`,
        priority: srType === 'Bill' ? 'High' : 'Normal',
        status: 'New',
        assignedTo: 'Vikram Steward',
        slaMinutes: 5,
        notes: `QR Table ${currentTableId} Touchless Call`,
        createdAt: nowISO()
      });
      store.pushNotification('Restaurant', `Table ${currentTableId} → ${title}`);
      store.logAudit(`Table ${currentTableId}`, 'Dine-In QR', 'TABLE_REQUEST', title);
      store.save({ action: 'TABLE_SERVICE_REQUEST' });
      showToast(`Alert sent to Restaurant Steward for Table ${currentTableId}!`);
      renderPortal();
      return;
    }

    // Maintenance button trigger
    if (e.target.closest('#rp-open-maint-btn')) {
      document.getElementById('rp-maint-box')?.classList.remove('hidden');
    }
  });

  document.getElementById('rp-maint-cancel')?.addEventListener('click', () => {
    document.getElementById('rp-maint-box')?.classList.add('hidden');
  });

  document.getElementById('rp-maint-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const cat = document.getElementById('rp-maint-cat').value;
    const issue = document.getElementById('rp-maint-desc').value.trim();
    store.state.maintenanceTickets.unshift({
      id: 'MT-' + Date.now(),
      roomNo: currentRoomNo,
      category: cat,
      equipment: `${cat} (Room ${currentRoomNo})`,
      issue,
      priority: 'High',
      status: 'Open',
      assignedTo: 'Rakesh Kumar',
      cost: 0,
      blocksRoom: false,
      createdAt: todayStr(0)
    });
    store.pushNotification('Maintenance', `Room ${currentRoomNo} ${cat}: ${issue}`);
    store.logAudit(`Room ${currentRoomNo}`, 'Guest QR', 'MAINTENANCE_TICKET', `${cat}: ${issue}`);
    store.save({ action: 'MAINTENANCE_REPORTED' });
    e.target.reset();
    document.getElementById('rp-maint-box')?.classList.add('hidden');
    showToast('Maintenance ticket created & routed to technician!');
  });

  document.getElementById('rp-menu-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rp-add]');
    if (!btn) return;
    const item = store.state.menuItems.find(m => m.id === btn.getAttribute('data-rp-add'));
    if (!item) return;
    const ex = rpCart.find(c => c.itemId === item.id);
    if (ex) ex.qty += 1;
    else rpCart.push({ itemId: item.id, name: item.name, price: item.price, qty: 1 });
    renderCart();
  });

  document.getElementById('rp-cart-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rp-rem]');
    if (!btn) return;
    rpCart.splice(Number(btn.getAttribute('data-rp-rem')), 1);
    renderCart();
  });

  // Food Order Placement Handler (Supports both Room & Dine-In Table)
  document.getElementById('rp-place-order-btn')?.addEventListener('click', () => {
    if (rpCart.length === 0) {
      showToast('Add dishes to your cart first.', 'warn');
      return;
    }

    const totals = calculateOrderTotals(store.state, rpCart);
    store.state.meta.kotCounter += 1;
    const kotNo = store.state.meta.kotCounter;
    const orderId = `ORD-${kotNo}`;

    if (currentMode === 'table') {
      // Dine-in order directly to table
      const table = store.state.tables.find(t => t.id === currentTableId);
      if (table) {
        table.status = 'Occupied';
        table.currentOrderId = orderId;
      }

      store.state.orders.unshift({
        id: orderId,
        kotNo,
        mode: 'Dine-In',
        tableId: currentTableId,
        roomNo: null,
        bookingId: null,
        customerName: `Table ${currentTableId} Guest`,
        items: rpCart.map(c => ({
          itemId: c.itemId,
          name: c.name,
          qty: c.qty,
          price: c.price,
          notes: 'QR Table Dine-In',
          ready: false
        })),
        subtotal: totals.subtotal,
        discount: 0,
        tax: totals.tax,
        total: totals.total,
        status: 'New',
        paymentStatus: 'Pending',
        paymentMethod: 'Cash / UPI at Table',
        inventoryDeducted: false,
        createdAt: nowISO()
      });

      store.pushNotification('Kitchen', `🍽️ Table ${currentTableId} QR Dine-In KOT #${kotNo}`);
      store.pushNotification('Restaurant', `🍽️ Table ${currentTableId} placed new order KOT #${kotNo}`);
      store.logAudit(`Table ${currentTableId}`, 'QR Dine-In', 'NEW_TABLE_ORDER', `KOT #${kotNo} (${formatINR(totals.total)})`);
      store.save({ action: 'NEW_FOOD_ORDER', orderId });

      rpCart = [];
      renderPortal();
      showToast(`🎉 KOT #${kotNo} sent to Kitchen for Table ${currentTableId}!`, 'ok');
    } else {
      // Room Service order
      const booking = getActiveBooking();
      if (!booking) {
        showToast(`Room ${currentRoomNo} is not marked checked-in. Check in at Reception first or switch to Table Dine-In.`, 'danger');
        return;
      }

      store.state.orders.unshift({
        id: orderId,
        kotNo,
        mode: 'Room Service',
        tableId: null,
        roomNo: currentRoomNo,
        bookingId: booking.id,
        customerName: booking.guestName,
        items: rpCart.map(c => ({
          itemId: c.itemId,
          name: c.name,
          qty: c.qty,
          price: c.price,
          notes: 'QR Room Service',
          ready: false
        })),
        subtotal: totals.subtotal,
        discount: 0,
        tax: totals.tax,
        total: totals.total,
        status: 'New',
        paymentStatus: 'Room Bill',
        paymentMethod: 'Room Folio',
        inventoryDeducted: false,
        createdAt: nowISO()
      });

      booking.folio.push({
        id: 'f-' + Date.now(),
        date: todayStr(0),
        type: 'Room Service',
        desc: `Room QR Order KOT #${kotNo} (${rpCart.map(c => `${c.qty}× ${c.name}`).join(', ')})`,
        amount: totals.total,
        paid: false
      });

      store.pushNotification('Kitchen', `🛏️ Room ${currentRoomNo} QR Order KOT #${kotNo}`);
      store.logAudit(`Room ${currentRoomNo}`, 'Guest QR', 'NEW_ROOM_ORDER', `KOT #${kotNo} (${formatINR(totals.total)})`);
      store.save({ action: 'NEW_FOOD_ORDER', orderId });

      rpCart = [];
      renderPortal();
      showToast(`🎉 KOT #${kotNo} sent to Kitchen & charged to Room ${currentRoomNo} folio!`, 'ok');
    }
  });
}
