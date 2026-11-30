/**
 * HOTEL GANGADHAR OS — OWNER BUSINESS CONTROL CONTROLLER (O1 – O10 + NIGHT AUDIT)
 */
import { store, todayStr, nowISO, ALL_STAFF_PERMISSIONS, ROLE_DEFAULT_PERMISSIONS } from './store.js?v=3';
import { computeFolioSummary, formatINR } from './tariff-engine.js';
import {
  renderRoomsAndCategoriesEditor,
  renderRestaurantAndTablesEditor,
  renderInventoryAndSuppliersEditor
} from './config-manager.js';
import { printBookingInvoice, printOrderReceipt } from './invoice-printer.js';

let activeView = 'overview';

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function downloadCSV(filename, headers, rows) {
  const csv = [
    headers.join(','),
    ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

document.addEventListener('DOMContentLoaded', () => {
  initOwnerAuth();
  bindNav();
});

function initOwnerAuth() {
  const isAuth = sessionStorage.getItem('hg_owner_auth') === 'true';
  const lockScreen = document.getElementById('owner-lock-screen');
  const appShell = document.getElementById('owner-app-shell');

  if (isAuth) {
    lockScreen?.classList.add('hidden');
    appShell?.classList.remove('hidden');
    renderActiveView();
    store.subscribe(() => renderActiveView());
  } else {
    lockScreen?.classList.remove('hidden');
    appShell?.classList.add('hidden');
  }

  const form = document.getElementById('owner-passcode-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const passcode = document.getElementById('owner-passcode-input')?.value?.trim();
    // Master passcodes: 7777, owner2026, gangadhar
    if (['7777', 'owner2026', 'gangadhar'].includes(passcode)) {
      sessionStorage.setItem('hg_owner_auth', 'true');
      lockScreen?.classList.add('hidden');
      appShell?.classList.remove('hidden');
      renderActiveView();
      store.subscribe(() => renderActiveView());
      showToast('Executive Owner OS Unlocked', 'success');
    } else {
      showToast('Invalid Owner Passcode. Access Restricted.', 'error');
      const input = document.getElementById('owner-passcode-input');
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  });

  const lockFn = () => {
    sessionStorage.removeItem('hg_owner_auth');
    lockScreen?.classList.remove('hidden');
    appShell?.classList.add('hidden');
    const input = document.getElementById('owner-passcode-input');
    if (input) input.value = '';
    showToast('Owner Dashboard Locked', 'info');
  };

  document.getElementById('owner-lock-btn')?.addEventListener('click', lockFn);
  document.getElementById('owner-top-lock-btn')?.addEventListener('click', lockFn);
}

function bindNav() {
  const switchFn = (v) => {
    activeView = v;
    document.querySelectorAll('#owner-sidebar-nav .nav-item').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-view') === v);
    });
    const titles = {
      overview: 'O1 • Executive Overview & Business Intelligence',
      property: 'O2 • Room Inventory & Advanced Pricing Engine',
      channels: 'O3 • Booking & Channel Management',
      restaurant: 'O4 • Restaurant Menu & Recipe Costing',
      finance: 'O5 • Finance, Accounting, GST & P&L',
      inventory: 'O6 • Inventory & Supplier Management',
      staff: 'O7 • Staff Access & Immutable Audit Logs',
      reports: 'O8 • Reports & Export Center (CSV / PDF)',
      cms: 'O9 • Website & Marketing Control (Live CMS)',
      settings: 'O10 • Hotel Settings, Automation & Recovery',
      nightaudit: 'Special Feature • End-of-Day Night Audit'
    };
    document.getElementById('owner-view-title').textContent = titles[v] || 'Owner Dashboard';
    renderActiveView();
  };

  document.getElementById('owner-sidebar-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchFn(btn.getAttribute('data-view'));
  });
  document.getElementById('owner-mobile-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchFn(btn.getAttribute('data-view'));
  });

  document.getElementById('owner-backup-btn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hotel-gangadhar-backup-${todayStr(0)}.json`;
    a.click();
    showToast('Full system JSON backup downloaded.');
  });
}

function renderActiveView() {
  document.getElementById('owner-bdate-badge').textContent = `Business Date: ${store.state.meta.businessDate}`;
  const el = document.getElementById('owner-view-container');
  if (!el) return;
  el.classList.remove('view-transition-in');
  void el.offsetWidth;
  el.classList.add('view-transition-in');
  switch (activeView) {
    case 'overview': renderOverview(el); break;
    case 'property': renderPropertyPricing(el); break;
    case 'channels': renderChannels(el); break;
    case 'restaurant': renderRestaurantMgmt(el); break;
    case 'finance': renderFinance(el); break;
    case 'inventory': renderInventorySuppliers(el); break;
    case 'staff': renderStaffAudit(el); break;
    case 'reports': renderReports(el); break;
    case 'cms': renderCMS(el); break;
    case 'settings': renderSettingsAutomation(el); break;
    case 'nightaudit': renderNightAudit(el); break;
  }
}

// =========================================================================
// O1: EXECUTIVE OVERVIEW
// =========================================================================
function renderOverview(el) {
  const s = store.state;
  const activeBookings = s.bookings.filter(b => b.status !== 'Cancelled' && b.status !== 'NoShow');
  const roomRevenue = activeBookings.reduce((sum, b) => sum + (b.pricing?.roomSubtotal || 0), 0);
  const restaurantSales = s.orders.filter(o => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0);
  const collected = activeBookings.reduce((sum, b) => sum + (b.paidAmount || 0), 0);
  const pendingBalances = activeBookings.reduce((sum, b) => sum + computeFolioSummary(b).balanceDue, 0);
  const occupiedCount = s.rooms.filter(r => r.status === 'Occupied').length;
  const occPct = Math.round((occupiedCount / s.rooms.length) * 100);
  const adr = occupiedCount > 0 ? Math.round(roomRevenue / Math.max(1, activeBookings.length)) : 0;
  const revPar = Math.round(roomRevenue / s.rooms.length);
  const totalExpenses = s.expenses.reduce((sum, e) => sum + e.amount, 0);

  // Source counts
  const sourceMap = {};
  activeBookings.forEach(b => { sourceMap[b.source] = (sourceMap[b.source] || 0) + 1; });

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Room Revenue (Booked)</div><div class="kpi-val">${formatINR(roomRevenue)}</div><div class="kpi-sub">${activeBookings.length} active bookings</div></div>
      <div class="kpi-card"><div class="kpi-label">Restaurant Sales</div><div class="kpi-val">${formatINR(restaurantSales)}</div><div class="kpi-sub">${s.orders.length} KOT orders</div></div>
      <div class="kpi-card"><div class="kpi-label">Cash / UPI Collected</div><div class="kpi-val" style="color:var(--ok);">${formatINR(collected)}</div><div class="kpi-sub">Actual received</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Guest Balances</div><div class="kpi-val" style="color:var(--warn);">${formatINR(pendingBalances)}</div><div class="kpi-sub">To collect at checkout</div></div>
      <div class="kpi-card"><div class="kpi-label">Occupancy Rate</div><div class="kpi-val">${occPct}%</div><div class="kpi-sub">${occupiedCount} of ${s.rooms.length} rooms occupied</div></div>
      <div class="kpi-card"><div class="kpi-label">ADR / RevPAR</div><div class="kpi-val">${formatINR(adr)}</div><div class="kpi-sub">RevPAR: ${formatINR(revPar)}</div></div>
    </div>

    <div class="charts-grid">
      <div class="panel-card">
        <div class="panel-head"><h3>Revenue vs Expenses Breakdown</h3></div>
        ${[
          { label: 'Room Revenue', val: roomRevenue, color: 'var(--forest)' },
          { label: 'Restaurant Sales', val: restaurantSales, color: 'var(--gold)' },
          { label: 'Total Collected', val: collected, color: 'var(--ok)' },
          { label: 'Operating Expenses', val: totalExpenses, color: 'var(--danger)' }
        ].map(row => {
          const maxVal = Math.max(roomRevenue, restaurantSales, collected, totalExpenses, 1);
          const pct = Math.round((row.val / maxVal) * 100);
          return `
            <div class="bar-chart-row">
              <span>${row.label}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${row.color};"></div></div>
              <strong>${formatINR(row.val)}</strong>
            </div>
          `;
        }).join('')}
      </div>

      <div class="panel-card">
        <div class="panel-head"><h3>Booking Source Performance</h3></div>
        ${Object.entries(sourceMap).map(([src, cnt]) => {
          const pct = Math.round((cnt / Math.max(1, activeBookings.length)) * 100);
          return `
            <div class="bar-chart-row">
              <span>${src}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:var(--gold-dark);"></div></div>
              <strong>${cnt} (${pct}%)</strong>
            </div>
          `;
        }).join('') || '<p style="color:var(--text-muted);">No bookings yet.</p>'}
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-head"><h3>Live Hotel Operations Feed</h3></div>
      <div class="kpi-grid" style="margin-bottom:0;">
        <div><strong>In-House Guests:</strong> ${s.bookings.filter(b => b.status === 'CheckedIn').length}</div>
        <div><strong>Pending Housekeeping:</strong> ${s.housekeepingTasks.filter(t => t.status !== 'Completed').length}</div>
        <div><strong>Active Kitchen Tickets:</strong> ${s.orders.filter(o => !['Completed', 'Cancelled'].includes(o.status)).length}</div>
        <div><strong>Open Maintenance:</strong> ${s.maintenanceTickets.filter(m => m.status !== 'Resolved').length}</div>
        <div><strong>Staff On Duty:</strong> ${s.employees.filter(e => e.status === 'On Duty').length} / ${s.employees.length}</div>
      </div>
    </div>
  `;
}

// =========================================================================
// O2: ROOMS & ADVANCED PRICING ENGINE
// =========================================================================
function renderPropertyPricing(el) {
  const s = store.state;
  el.innerHTML = `
    <div id="own-rooms-cfg-wrap"></div>
    <div class="panel-card">
      <div class="panel-head">
        <h3>Dynamic Pricing Rules & Promo Coupons</h3>
        <button type="button" class="btn btn-primary btn-sm" id="own-toggle-coupon">+ Add Coupon</button>
      </div>
      <form id="own-add-coupon-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;padding:12px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:14px;">
        <input id="nc-code" class="field-input" placeholder="CODE (e.g. WINTER15)" required>
        <select id="nc-type" class="field-input"><option value="percent">% Percent</option><option value="flat">₹ Flat</option></select>
        <input id="nc-val" type="number" class="field-input" placeholder="Value" required>
        <input id="nc-min" type="number" class="field-input" placeholder="Min Nights" value="1">
        <input id="nc-label" class="field-input" placeholder="Description" required>
        <button type="submit" class="btn btn-gold btn-sm">Add Coupon</button>
      </form>
      <div style="display:grid;gap:10px;margin-bottom:18px;">
        ${s.pricingRules.map(pr => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border:1px solid var(--border);border-radius:var(--r-sm);">
            <div><strong>${pr.name}</strong> <small style="color:var(--text-muted);">(${pr.multiplier ? pr.multiplier + '× rate' : pr.discountPct + '% off'})</small></div>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" ${pr.active ? 'checked' : ''} data-toggle-pr="${pr.id}"> Active
            </label>
          </div>
        `).join('')}
      </div>
      <h4>Active Promo Coupons</h4>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        ${s.coupons.map(c => `
          <span class="badge badge-gold">
            ${c.code}: ${c.label}
            <button type="button" data-del-coupon="${c.code}" style="border:none;background:none;cursor:pointer;color:var(--danger);font-weight:700;margin-left:4px;">×</button>
          </span>
        `).join('')}
      </div>
    </div>
  `;

  renderRoomsAndCategoriesEditor(el.querySelector('#own-rooms-cfg-wrap'), 'Owner', 'Owner', showToast);

  el.querySelector('#own-toggle-coupon')?.addEventListener('click', () => el.querySelector('#own-add-coupon-form').classList.toggle('hidden'));
  el.querySelector('#own-add-coupon-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = el.querySelector('#nc-code').value.trim().toUpperCase();
    s.coupons.push({
      code,
      type: el.querySelector('#nc-type').value,
      value: Number(el.querySelector('#nc-val').value) || 10,
      minNights: Number(el.querySelector('#nc-min').value) || 1,
      active: true,
      label: el.querySelector('#nc-label').value.trim()
    });
    store.save({ action: 'COUPON_ADDED' });
    showToast(`Coupon ${code} added!`);
  });
  el.querySelectorAll('[data-del-coupon]').forEach(b => b.addEventListener('click', () => {
    const code = b.getAttribute('data-del-coupon');
    s.coupons = s.coupons.filter(c => c.code !== code);
    store.save({ action: 'COUPON_REMOVED' });
  }));
  el.querySelectorAll('[data-toggle-pr]').forEach(chk => chk.addEventListener('change', () => {
    const pr = store.state.pricingRules.find(x => x.id === chk.getAttribute('data-toggle-pr'));
    if (pr) {
      pr.active = chk.checked;
      store.logAudit('Owner', 'Owner', 'PRICING_RULE', `${pr.name} set to ${pr.active}`);
      store.save({ action: 'PRICING_RULE' });
    }
  }));
}

// =========================================================================
// O3: BOOKINGS & CHANNEL MANAGEMENT
// =========================================================================
function renderChannels(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Booking Policies & Channel Overview</h3></div>
      <p style="font-size:0.88rem;color:var(--text-muted);">Advance Deposit: <strong>${s.settings.advanceDepositPct}%</strong> • Hold Timer: <strong>${s.settings.holdDurationMinutes} mins</strong> • Room GST: <strong>${s.settings.roomGstPct}%</strong></p>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>ID</th><th>Guest</th><th>Room</th><th>Source</th><th>Status</th><th>Total</th><th>Paid</th><th>Action</th></tr></thead>
          <tbody>
            ${s.bookings.map(b => `
              <tr>
                <td><strong>${b.id}</strong></td>
                <td>${b.guestName}</td>
                <td>Room ${b.roomNo}</td>
                <td>${b.source}</td>
                <td><span class="badge ${b.status === 'CheckedIn' ? 'badge-ok' : b.status === 'Confirmed' ? 'badge-info' : b.status === 'Cancelled' ? 'badge-danger' : 'badge-warn'}">${b.status}</span></td>
                <td>${formatINR(b.pricing?.grandTotal || 0)}</td>
                <td>${formatINR(b.paidAmount || 0)}</td>
                <td><button type="button" class="btn btn-outline btn-sm" data-own-print="${b.id}">🖨️ Bill</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-own-print]').forEach(b => b.addEventListener('click', () => {
    printBookingInvoice(b.getAttribute('data-own-print'));
  }));
}

// =========================================================================
// O4: RESTAURANT MENU & FOOD COSTING
// =========================================================================
function renderRestaurantMgmt(el) {
  renderRestaurantAndTablesEditor(el, 'Owner', 'Owner', showToast);
}

// =========================================================================
// O5: FINANCE, ACCOUNTING & P&L
// =========================================================================
function renderFinance(el) {
  const s = store.state;
  const activeB = s.bookings.filter(b => b.status !== 'Cancelled');
  const roomRev = activeB.reduce((sum, b) => sum + (b.pricing?.roomSubtotal || 0), 0);
  const restRev = s.orders.filter(o => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0);
  const cashReceived = activeB.reduce((sum, b) => sum + (b.paidAmount || 0), 0) +
    s.orders.filter(o => o.paymentStatus === 'Paid').reduce((sum, o) => sum + o.total, 0);
  const expensesTotal = s.expenses.reduce((sum, e) => sum + e.amount, 0);
  const estProfit = cashReceived - expensesTotal;

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Billed Room Revenue</div><div class="kpi-val">${formatINR(roomRev)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Restaurant Sales</div><div class="kpi-val">${formatINR(restRev)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Actual Cash/UPI Received</div><div class="kpi-val" style="color:var(--ok);">${formatINR(cashReceived)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Operating Expenses</div><div class="kpi-val" style="color:var(--danger);">${formatINR(expensesTotal)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Net Cash Surplus (P&L)</div><div class="kpi-val" style="color:var(--forest);">${formatINR(estProfit)}</div></div>
    </div>

    <div class="panel-card">
      <div class="panel-head"><h3>Record New Operating Expense</h3></div>
      <form id="add-expense-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end;margin-bottom:18px;">
        <div><label>Category</label>
          <select id="exp-cat" class="field-input" style="width:100%;">
            <option>Food Purchases</option><option>Salaries</option><option>Electricity</option><option>Water</option>
            <option>Internet</option><option>Maintenance</option><option>Housekeeping</option><option>OTA Commissions</option>
          </select>
        </div>
        <div><label>Description</label><input id="exp-desc" class="field-input" style="width:100%;" required></div>
        <div><label>Amount (₹)</label><input type="number" id="exp-amt" class="field-input" style="width:100%;" required></div>
        <div><label>Payment Mode</label><select id="exp-method" class="field-input" style="width:100%;"><option>Cash</option><option>Bank/UPI</option></select></div>
        <button type="submit" class="btn btn-primary">Add Expense</button>
      </form>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Mode</th><th>Amount</th></tr></thead>
          <tbody>
            ${s.expenses.map(e => `<tr><td>${e.date}</td><td>${e.category}</td><td>${e.desc}</td><td>${e.method}</td><td><strong>${formatINR(e.amount)}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('add-expense-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const amt = Number(document.getElementById('exp-amt').value) || 0;
    const cat = document.getElementById('exp-cat').value;
    const desc = document.getElementById('exp-desc').value.trim();
    store.state.expenses.unshift({
      id: 'EXP-' + Date.now(), date: todayStr(0), category: cat, desc, amount: amt,
      method: document.getElementById('exp-method').value, recordedBy: 'Owner'
    });
    store.logAudit('Owner', 'Owner', 'EXPENSE_ADDED', `${cat}: ${desc} (${formatINR(amt)})`);
    store.save({ action: 'EXPENSE_ADDED' });
    showToast('Expense recorded in P&L ledger.');
  });
}

// =========================================================================
// O6: INVENTORY & SUPPLIERS
// =========================================================================
function renderInventorySuppliers(el) {
  const s = store.state;
  const stockValuation = s.inventory.reduce((sum, i) => sum + (i.stock * i.costPerUnit), 0);
  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Stock Valuation</div><div class="kpi-val">${formatINR(stockValuation)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Low-Stock Alerts</div><div class="kpi-val" style="color:var(--danger);">${s.inventory.filter(i => i.stock <= i.minStock).length}</div></div>
      <div class="kpi-card"><div class="kpi-label">Registered Suppliers</div><div class="kpi-val">${s.suppliers.length}</div></div>
    </div>
    <div id="own-inv-editor-wrap"></div>
    <div class="panel-card">
      <div class="panel-head">
        <h3>Suppliers & Payables</h3>
        <button type="button" class="btn btn-primary btn-sm" id="own-toggle-sup">+ Add Supplier</button>
      </div>
      <form id="own-add-sup-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;padding:12px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:14px;">
        <input id="ns-name" class="field-input" placeholder="Supplier Name *" required>
        <input id="ns-contact" class="field-input" placeholder="Phone *" required>
        <input id="ns-cat" class="field-input" placeholder="Category" required>
        <input id="ns-bal" type="number" class="field-input" placeholder="Payable (₹)" value="0">
        <button type="submit" class="btn btn-gold btn-sm">Add Supplier</button>
      </form>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Supplier</th><th>Contact</th><th>Category</th><th>Pending Payable</th><th>Action</th></tr></thead>
          <tbody>
            ${s.suppliers.map(sup => `
              <tr>
                <td><strong>${sup.name}</strong></td><td>${sup.contact}</td><td>${sup.category}</td>
                <td><strong>${formatINR(sup.balance)}</strong></td>
                <td><button type="button" class="btn btn-danger btn-sm" data-del-sup="${sup.id}">Remove</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  renderInventoryAndSuppliersEditor(el.querySelector('#own-inv-editor-wrap'), 'Owner', 'Owner', showToast);
  el.querySelector('#own-toggle-sup')?.addEventListener('click', () => el.querySelector('#own-add-sup-form').classList.toggle('hidden'));
  el.querySelector('#own-add-sup-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    s.suppliers.push({
      id: 'sup-' + Date.now(), name: el.querySelector('#ns-name').value.trim(),
      contact: el.querySelector('#ns-contact').value.trim(), category: el.querySelector('#ns-cat').value.trim(),
      balance: Number(el.querySelector('#ns-bal').value) || 0
    });
    store.save({ action: 'SUPPLIER_ADDED' });
    showToast('Supplier added!');
  });
  el.querySelectorAll('[data-del-sup]').forEach(b => b.addEventListener('click', () => {
    s.suppliers = s.suppliers.filter(x => x.id !== b.getAttribute('data-del-sup'));
    store.save({ action: 'SUPPLIER_REMOVED' });
  }));
}

// =========================================================================
// O7: STAFF, POSITIONS, GRANULAR PERMISSIONS & IMMUTABLE AUDIT LOGS
// =========================================================================
function renderStaffAudit(el) {
  const s = store.state;
  const roles = Object.keys(ROLE_DEFAULT_PERMISSIONS);
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>Staff Directory, Positions & Granular Permissions (${s.employees.length})</h3>
        <button type="button" class="btn btn-primary btn-sm" id="own-toggle-emp">+ Add Staff Member</button>
      </div>
      <form id="own-add-emp-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:14px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:18px;">
        <input id="ne-name" class="field-input" placeholder="Full Name *" required>
        <select id="ne-role" class="field-input">${roles.map(r => `<option>${r}</option>`).join('')}</select>
        <input id="ne-mobile" class="field-input" placeholder="Mobile *" required>
        <input id="ne-pin" class="field-input" placeholder="4-Digit PIN *" value="8888" required>
        <input id="ne-shift" class="field-input" placeholder="Shift" value="Day (9 AM – 6 PM)">
        <input id="ne-salary" type="number" class="field-input" placeholder="Monthly Salary (₹)" value="15000">
        <button type="submit" class="btn btn-gold btn-sm">Add Employee</button>
      </form>

      <div style="display:grid;gap:14px;">
        ${s.employees.map(emp => {
          const perms = emp.permissions || ROLE_DEFAULT_PERMISSIONS[emp.role] || [];
          return `
            <div style="border:1px solid var(--border);border-radius:var(--r-md);padding:14px;background:var(--ivory);">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;align-items:end;margin-bottom:10px;">
                <div><label style="font-size:0.72rem;">Name</label><input class="field-input" style="width:100%;" value="${emp.name}" data-emp-f="${emp.id}:name"></div>
                <div><label style="font-size:0.72rem;">Position / Role</label>
                  <select class="field-input" style="width:100%;" data-emp-f="${emp.id}:role">
                    ${roles.map(r => `<option ${emp.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                  </select>
                </div>
                <div><label style="font-size:0.72rem;">PIN</label><input class="field-input" style="width:100%;" value="${emp.pin}" data-emp-f="${emp.id}:pin"></div>
                <div><label style="font-size:0.72rem;">Shift</label><input class="field-input" style="width:100%;" value="${emp.shift}" data-emp-f="${emp.id}:shift"></div>
                <div><label style="font-size:0.72rem;">Salary (₹)</label><input type="number" class="field-input" style="width:100%;" value="${emp.salary}" data-emp-f="${emp.id}:salary"></div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="btn btn-sm ${emp.active ? 'btn-primary' : 'btn-danger'}" data-emp-active="${emp.id}">${emp.active ? 'Active' : 'Suspended'}</button>
                  <button type="button" class="btn btn-primary btn-sm" data-save-emp="${emp.id}">Save</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-emp="${emp.id}">Remove</button>
                </div>
              </div>
              <div style="font-size:0.75rem;font-weight:600;color:var(--forest);margin-bottom:6px;">Module Permissions:</div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${ALL_STAFF_PERMISSIONS.map(p => `
                  <label style="font-size:0.76rem;display:flex;align-items:center;gap:4px;background:#fff;padding:4px 8px;border-radius:var(--r-pill);border:1px solid var(--border);cursor:pointer;">
                    <input type="checkbox" ${perms.includes(p.key) ? 'checked' : ''} data-emp-perm="${emp.id}:${p.key}"> ${p.label}
                  </label>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-head"><h3>Immutable Security & Audit Logs (Latest 40 Actions)</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            ${s.auditLogs.slice(0, 40).map(l => `
              <tr>
                <td><small>${new Date(l.time).toLocaleString()}</small></td>
                <td><strong>${l.actor}</strong></td>
                <td><span class="badge badge-neutral">${l.role}</span></td>
                <td><code>${l.action}</code></td>
                <td>${l.detail}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelector('#own-toggle-emp')?.addEventListener('click', () => el.querySelector('#own-add-emp-form').classList.toggle('hidden'));
  el.querySelector('#own-add-emp-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const role = el.querySelector('#ne-role').value;
    const name = el.querySelector('#ne-name').value.trim();
    s.employees.push({
      id: 'emp-' + Date.now(), name, role,
      mobile: el.querySelector('#ne-mobile').value.trim(),
      pin: el.querySelector('#ne-pin').value.trim(),
      shift: el.querySelector('#ne-shift').value.trim(),
      salary: Number(el.querySelector('#ne-salary').value) || 15000,
      status: 'Off Duty', lastCheckIn: 'Never', active: true,
      permissions: [...(ROLE_DEFAULT_PERMISSIONS[role] || ['dashboard'])]
    });
    store.logAudit('Owner', 'Owner', 'ADD_STAFF', `Added ${name} as ${role}`);
    store.save({ action: 'STAFF_UPDATED' });
    showToast(`Added ${name} (${role})!`);
  });

  el.querySelectorAll('[data-emp-active]').forEach(btn => btn.addEventListener('click', () => {
    const emp = s.employees.find(x => x.id === btn.getAttribute('data-emp-active'));
    if (emp) {
      emp.active = !emp.active;
      store.logAudit('Owner', 'Owner', 'STAFF_ACCESS', `${emp.name} ${emp.active ? 'activated' : 'suspended'}`);
      store.save({ action: 'STAFF_UPDATED' });
    }
  }));

  el.querySelectorAll('[data-emp-perm]').forEach(chk => chk.addEventListener('change', () => {
    const [empId, permKey] = chk.getAttribute('data-emp-perm').split(':');
    const emp = s.employees.find(x => x.id === empId);
    if (!emp) return;
    if (!Array.isArray(emp.permissions)) emp.permissions = [...(ROLE_DEFAULT_PERMISSIONS[emp.role] || [])];
    if (chk.checked && !emp.permissions.includes(permKey)) emp.permissions.push(permKey);
    if (!chk.checked) emp.permissions = emp.permissions.filter(k => k !== permKey);
    store.logAudit('Owner', 'Owner', 'PERMISSION_CHANGE', `${emp.name} → ${permKey}=${chk.checked}`);
    store.save({ action: 'STAFF_UPDATED' });
  }));

  el.querySelectorAll('[data-save-emp]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-save-emp');
    const emp = s.employees.find(x => x.id === id);
    if (!emp) return;
    const oldRole = emp.role;
    emp.name = el.querySelector(`[data-emp-f="${id}:name"]`).value.trim();
    emp.role = el.querySelector(`[data-emp-f="${id}:role"]`).value;
    emp.pin = el.querySelector(`[data-emp-f="${id}:pin"]`).value.trim();
    emp.shift = el.querySelector(`[data-emp-f="${id}:shift"]`).value.trim();
    emp.salary = Number(el.querySelector(`[data-emp-f="${id}:salary"]`).value) || emp.salary;
    if (emp.role !== oldRole) {
      emp.permissions = [...(ROLE_DEFAULT_PERMISSIONS[emp.role] || ['dashboard'])];
    }
    store.logAudit('Owner', 'Owner', 'EDIT_STAFF', `Updated ${emp.name} (${emp.role})`);
    store.save({ action: 'STAFF_UPDATED' });
    showToast(`Saved ${emp.name}'s profile & position!`);
  }));

  el.querySelectorAll('[data-del-emp]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-del-emp');
    if (s.employees.length <= 1) return showToast('Cannot remove the last staff member.', 'warn');
    s.employees = s.employees.filter(x => x.id !== id);
    store.logAudit('Owner', 'Owner', 'DEL_STAFF', `Removed employee ${id}`);
    store.save({ action: 'STAFF_UPDATED' });
    showToast('Staff member removed.', 'warn');
  }));
}

// =========================================================================
// O8: REPORTS & CSV/PDF EXPORTS
// =========================================================================
function renderReports(el) {
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Business Intelligence & Export Center</h3></div>
      <p style="font-size:0.88rem;color:var(--text-muted);">Download Excel-compatible CSV reports or print formatted PDF summaries.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
        <button type="button" class="btn btn-primary" id="exp-bookings-csv">📥 Bookings & Revenue (CSV)</button>
        <button type="button" class="btn btn-primary" id="exp-orders-csv">📥 Restaurant Sales (CSV)</button>
        <button type="button" class="btn btn-primary" id="exp-expenses-csv">📥 Expenses Ledger (CSV)</button>
        <button type="button" class="btn btn-primary" id="exp-inventory-csv">📥 Inventory Valuation (CSV)</button>
        <button type="button" class="btn btn-gold" onclick="window.print()">🖨️ Print Executive Report (PDF)</button>
      </div>
    </div>
  `;

  document.getElementById('exp-bookings-csv')?.addEventListener('click', () => {
    downloadCSV('hotel-gangadhar-bookings.csv', ['ID', 'Guest', 'Mobile', 'Room', 'CheckIn', 'CheckOut', 'Source', 'Status', 'Total', 'Paid'],
      store.state.bookings.map(b => [b.id, b.guestName, b.mobile, b.roomNo, b.checkIn, b.checkOut, b.source, b.status, b.pricing?.grandTotal, b.paidAmount]));
  });
  document.getElementById('exp-orders-csv')?.addEventListener('click', () => {
    downloadCSV('hotel-gangadhar-restaurant.csv', ['OrderID', 'KOT', 'Mode', 'Room/Table', 'Status', 'Subtotal', 'GST', 'Total'],
      store.state.orders.map(o => [o.id, o.kotNo, o.mode, o.roomNo || o.tableId || 'Takeaway', o.status, o.subtotal, o.tax, o.total]));
  });
  document.getElementById('exp-expenses-csv')?.addEventListener('click', () => {
    downloadCSV('hotel-gangadhar-expenses.csv', ['ID', 'Date', 'Category', 'Description', 'Mode', 'Amount'],
      store.state.expenses.map(e => [e.id, e.date, e.category, e.desc, e.method, e.amount]));
  });
  document.getElementById('exp-inventory-csv')?.addEventListener('click', () => {
    downloadCSV('hotel-gangadhar-inventory.csv', ['ID', 'Item', 'Category', 'Stock', 'Unit', 'CostPerUnit'],
      store.state.inventory.map(i => [i.id, i.name, i.category, i.stock, i.unit, i.costPerUnit]));
  });
}

// =========================================================================
// O9: WEBSITE & MARKETING CMS
// =========================================================================
function renderCMS(el) {
  const cms = store.state.cms;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Live Website Content Editor (Updates Customer Website Instantly)</h3></div>
      <form id="cms-form" style="display:grid;gap:12px;">
        <div><label>Top Promo Banner</label><input id="cms-in-promo" class="field-input" style="width:100%;" value="${cms.specialOfferBanner}"></div>
        <div><label>Hero Eyebrow</label><input id="cms-in-eye" class="field-input" style="width:100%;" value="${cms.heroEyebrow}"></div>
        <div><label>Hero Title</label><input id="cms-in-title" class="field-input" style="width:100%;" value="${cms.heroTitle}"></div>
        <div><label>Hero Subtitle</label><textarea id="cms-in-sub" class="field-input" style="width:100%;" rows="2">${cms.heroSubtitle}</textarea></div>
        <button type="submit" class="btn btn-primary" style="justify-self:start;">Publish Changes to Live Website</button>
      </form>
    </div>
  `;
  document.getElementById('cms-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.state.cms.specialOfferBanner = document.getElementById('cms-in-promo').value;
    store.state.cms.heroEyebrow = document.getElementById('cms-in-eye').value;
    store.state.cms.heroTitle = document.getElementById('cms-in-title').value;
    store.state.cms.heroSubtitle = document.getElementById('cms-in-sub').value;
    store.logAudit('Owner', 'Owner', 'CMS_UPDATE', 'Updated live website hero & promo banner');
    store.save({ action: 'CMS_UPDATE' });
    showToast('Website CMS updated! Open Customer Website to see live changes.');
  });
}

// =========================================================================
// O10: SETTINGS, AUTOMATION & RECOVERY
// =========================================================================
function renderSettingsAutomation(el) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head"><h3>Tax, Timing & Payment Settings</h3></div>
      <form id="settings-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end;">
        <div><label>Room GST %</label><input type="number" id="set-rgst" class="field-input" style="width:100%;" value="${s.settings.roomGstPct}"></div>
        <div><label>Restaurant GST %</label><input type="number" id="set-fgst" class="field-input" style="width:100%;" value="${s.settings.restaurantGstPct}"></div>
        <div><label>UPI ID</label><input type="text" id="set-upi" class="field-input" style="width:100%;" value="${s.settings.upiId}"></div>
        <div><label>Hold Timer (Mins)</label><input type="number" id="set-hold" class="field-input" style="width:100%;" value="${s.settings.holdDurationMinutes}"></div>
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </form>
    </div>

    <div class="panel-card">
      <div class="panel-head"><h3>Automation Rules Engine (10 Event → Action Rules)</h3></div>
      <div style="display:grid;gap:8px;">
        ${s.automationRules.map(ar => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border:1px solid var(--border);border-radius:var(--r-sm);">
            <span><strong>${ar.event}</strong> → ${ar.action}</span>
            <input type="checkbox" ${ar.enabled ? 'checked' : ''} data-toggle-ar="${ar.id}">
          </div>
        `).join('')}
      </div>
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);">
        <button type="button" id="reset-demo-btn" class="btn btn-danger btn-sm">⚠️ Reset Demo Database to Initial Seed</button>
      </div>
    </div>
  `;

  document.getElementById('settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    s.settings.roomGstPct = Number(document.getElementById('set-rgst').value) || 0;
    s.settings.restaurantGstPct = Number(document.getElementById('set-fgst').value) || 0;
    s.settings.upiId = document.getElementById('set-upi').value.trim();
    s.settings.holdDurationMinutes = Number(document.getElementById('set-hold').value) || 10;
    store.logAudit('Owner', 'Owner', 'SETTINGS_UPDATE', 'Updated GST, UPI, and Hold settings');
    store.save({ action: 'SETTINGS_UPDATE' });
    showToast('Hotel settings saved.');
  });

  el.querySelectorAll('[data-toggle-ar]').forEach(chk => chk.addEventListener('change', () => {
    const ar = s.automationRules.find(x => x.id === chk.getAttribute('data-toggle-ar'));
    if (ar) { ar.enabled = chk.checked; store.save({ action: 'AUTOMATION_TOGGLE' }); }
  }));

  document.getElementById('reset-demo-btn')?.addEventListener('click', () => {
    if (confirm('Reset all bookings, orders, and logs back to initial demo data?')) {
      store.resetDemoData();
      showToast('Demo database reset.');
    }
  });
}

// =========================================================================
// SPECIAL FEATURE: NIGHT AUDIT (END-OF-DAY RECONCILIATION)
// =========================================================================
function renderNightAudit(el) {
  const s = store.state;
  const inHouse = s.bookings.filter(b => b.status === 'CheckedIn');
  const pendingArrivals = s.bookings.filter(b => b.checkIn === s.meta.businessDate && ['Pending', 'Confirmed'].includes(b.status));
  const openOrders = s.orders.filter(o => !['Completed', 'Cancelled'].includes(o.status));
  const dirtyRooms = s.rooms.filter(r => r.status === 'Dirty' || r.status === 'Cleaning');

  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>🌙 End-of-Day Night Audit • Business Date: ${s.meta.businessDate}</h3>
        <span class="badge badge-info">Last Closed: ${s.meta.lastNightAudit}</span>
      </div>
      <div style="display:grid;gap:10px;margin-bottom:18px;">
        <div style="padding:10px;background:var(--ivory);border-radius:var(--r-sm);">1. Active In-House Reservations: <strong>${inHouse.length}</strong></div>
        <div style="padding:10px;background:var(--ivory);border-radius:var(--r-sm);">2. Unchecked Arrivals Today (Potential No-Shows): <strong>${pendingArrivals.length}</strong></div>
        <div style="padding:10px;background:var(--ivory);border-radius:var(--r-sm);">3. Open Restaurant / Kitchen Tickets: <strong>${openOrders.length}</strong></div>
        <div style="padding:10px;background:var(--ivory);border-radius:var(--r-sm);">4. Rooms Pending Housekeeping: <strong>${dirtyRooms.length}</strong></div>
      </div>
      <button type="button" id="run-night-audit-btn" class="btn btn-primary">Close Business Day (${s.meta.businessDate}) & Generate Daily Summary</button>

      ${s.nightAudits.length > 0 ? `
        <h4 style="margin-top:20px;">Completed Night Audits</h4>
        ${s.nightAudits.map(na => `
          <div style="padding:10px;border:1px solid var(--border);border-radius:var(--r-sm);margin-top:8px;font-size:0.85rem;">
            <strong>Closed ${na.businessDate}</strong> • In-House: ${na.inHouseCount} • Total Revenue Snapshot: ${formatINR(na.revenueSnapshot)} • Closed at ${new Date(na.closedAt).toLocaleString()}
          </div>
        `).join('')}
      ` : ''}
    </div>
  `;

  document.getElementById('run-night-audit-btn')?.addEventListener('click', () => {
    const rev = s.bookings.filter(b => b.status !== 'Cancelled').reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0);
    s.nightAudits.unshift({
      id: 'NA-' + Date.now(),
      businessDate: s.meta.businessDate,
      inHouseCount: inHouse.length,
      revenueSnapshot: rev,
      closedAt: nowISO()
    });
    s.meta.lastNightAudit = s.meta.businessDate;
    const nextD = new Date(s.meta.businessDate);
    nextD.setDate(nextD.getDate() + 1);
    s.meta.businessDate = nextD.toISOString().split('T')[0];
    store.logAudit('Owner', 'Owner', 'NIGHT_AUDIT', `Closed business day ${s.meta.lastNightAudit}`);
    store.save({ action: 'NIGHT_AUDIT' });
    showToast(`Night Audit complete! Advanced Business Date to ${s.meta.businessDate}.`);
  });
}
