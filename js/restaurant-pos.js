/**
 * HOTEL GANGADHAR RESTAURANT POS & STAFF MANAGEMENT TERMINAL
 * Dark Luxury Gold & Emerald Dedicated Screen
 */
import { store, todayStr, nowISO } from './store.js?v=4';
import { calculateOrderTotals, getDishPricing, formatINR } from './tariff-engine.js';
import { printOrderReceipt } from './invoice-printer.js';

let activeView = 'tables'; // 'tables' (Default direct table management!) | 'billing' | 'orders' | 'staff'
let posMode = 'Dine-In';
let posTableId = 'T1';
let posRoomNo = '301';
let posCart = [];
let posHeldOrders = [];
let posDiscountPct = 0;
let posSelectedCategory = 'All';
let currentPinBuffer = '';
let mgmtSelectedTableId = 'T3';
let mgmtTableFilter = 'All';
let mgmtServerFilter = 'All';
let mgmtGstEnabled = true;

function init() {
  setupLockSecurity();
  const isAuth = sessionStorage.getItem('hg_pos_auth');
  const lockScreen = document.getElementById('pos-lock-screen');
  const appShell = document.getElementById('pos-app-shell');

  if (isAuth) {
    lockScreen?.classList.add('hidden');
    appShell?.classList.remove('hidden');
    render();
    bindSidebar();
  } else {
    lockScreen?.classList.remove('hidden');
    appShell?.classList.add('hidden');
  }
}

function updatePinDots() {
  for (let i = 0; i < 4; i++) {
    const dot = document.getElementById(`dot-${i}`);
    if (dot) {
      dot.classList.toggle('filled', i < currentPinBuffer.length);
    }
  }
}

function tryUnlockPOS(pinToTest) {
  const pin = pinToTest || currentPinBuffer;
  const employees = store.state.employees || [];
  let found = employees.find(e => String(e.pin) === String(pin));

  // Fallback default pins
  if (!found) {
    if (pin === '8888') found = { id: 'E-POS-1', name: 'Vikram Chauhan', role: 'Restaurant Manager' };
    else if (pin === '9999') found = { id: 'E-POS-2', name: 'Pooja Sharma', role: 'Cashier' };
    else if (pin === '5555') found = { id: 'E-POS-3', name: 'Karan Negi', role: 'Waiter' };
    else if (pin === '3333') found = { id: 'E-POS-5', name: 'Chef Mahender', role: 'Chef' };
    else if (pin === '1111') found = { id: 'E-001', name: 'Anil Kumar', role: 'Receptionist' };
    else if (pin === '2222') found = { id: 'E-002', name: 'Sunita Sharma', role: 'Manager' };
    else if (pin === '7777') found = { id: 'E-000', name: 'Executive Owner', role: 'Owner' };
  }

  if (found) {
    sessionStorage.setItem('hg_pos_auth', JSON.stringify({
      id: found.id,
      name: found.name,
      role: found.role,
      loginAt: nowISO()
    }));
    document.getElementById('pos-lock-screen')?.classList.add('hidden');
    document.getElementById('pos-app-shell')?.classList.remove('hidden');
    render();
    bindSidebar();
    showToast(`Terminal Unlocked: ${found.name} (${found.role})`, 'success');
    currentPinBuffer = '';
    updatePinDots();
  } else {
    showToast('Invalid Staff PIN. Access Restricted.', 'error');
    currentPinBuffer = '';
    updatePinDots();
  }
}

function setupLockSecurity() {
  // Keypad keys
  document.querySelectorAll('#pos-keypad .pos-key-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-key');
      if (key === 'clear') {
        currentPinBuffer = '';
      } else if (key === 'back') {
        currentPinBuffer = currentPinBuffer.slice(0, -1);
      } else if (currentPinBuffer.length < 4) {
        currentPinBuffer += key;
      }
      updatePinDots();

      if (currentPinBuffer.length === 4) {
        setTimeout(() => tryUnlockPOS(), 120);
      }
    });
  });

  // Quick staff pills
  document.querySelectorAll('.staff-quick-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.staff-quick-pill').forEach(p => p.classList.remove('selected'));
      pill.classList.add('selected');
      const pin = pill.getAttribute('data-pin');
      if (pin) {
        currentPinBuffer = pin;
        updatePinDots();
        setTimeout(() => tryUnlockPOS(), 120);
      }
    });
  });

  // Unlock button
  document.getElementById('pos-unlock-btn')?.addEventListener('click', () => {
    if (currentPinBuffer.length > 0) {
      tryUnlockPOS();
    } else {
      showToast('Please enter your 4-digit PIN', 'info');
    }
  });

  // Lock Terminal button
  document.getElementById('pos-lock-terminal-btn')?.addEventListener('click', lockTerminal);
}

function lockTerminal() {
  sessionStorage.removeItem('hg_pos_auth');
  currentPinBuffer = '';
  updatePinDots();
  document.getElementById('pos-app-shell')?.classList.add('hidden');
  document.getElementById('pos-lock-screen')?.classList.remove('hidden');
  showToast('POS Terminal Locked', 'info');
}

function bindSidebar() {
  document.querySelectorAll('#pos-terminal-nav [data-pos-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = btn.getAttribute('data-pos-view');
      switchView(v);
    });
  });

  document.getElementById('staff-modal-close')?.addEventListener('click', () => {
    document.getElementById('staff-modal')?.classList.add('hidden');
  });
}

function switchView(v) {
  activeView = (v === 'dashboard') ? 'tables' : v;
  document.querySelectorAll('#pos-terminal-nav [data-pos-view]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-pos-view') === activeView);
  });
  render();
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function render() {
  const container = document.getElementById('pos-terminal-main');
  if (!container) return;
  const s = store.state;

  if (activeView === 'billing') {
    renderBillingView(container, s);
  } else if (activeView === 'orders') {
    renderOrdersView(container, s);
  } else if (activeView === 'staff') {
    renderStaffView(container, s);
  } else {
    renderTablesView(container, s);
  }
}

// -------------------------------------------------------------------------
// 1. DASHBOARD VIEW (MATCHING USER SCREENSHOT)
// -------------------------------------------------------------------------
function renderDashboardView(el, s) {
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

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good Morning!' : hour < 17 ? 'Good Afternoon!' : 'Good Evening!';
  const dateStr = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  el.innerHTML = `
    <div class="pos-terminal-dark view-transition-in">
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
          <a href="staff.html?view=reservations" class="pos-header-btn" style="text-decoration:none;">📅 Reservations</a>
          <button type="button" class="pos-header-btn" id="pos-top-lock-btn" style="background:rgba(239,68,68,0.2);color:#FCA5A5;border:1px solid rgba(239,68,68,0.4);">🔒 Lock</button>
          <button type="button" class="pos-header-btn btn-gold-pill" id="pos-btn-operations">⚙️ Operations</button>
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
          <a href="staff.html?view=manage_config" class="pos-quick-btn" style="text-decoration:none;">🍽️ Manage Menu</a>
          <button type="button" class="pos-quick-btn active" id="qa-billing">🧾 Walkin Billing</button>
          <button type="button" class="pos-quick-btn" id="qa-staff">👥 Staff Roster (Cashier, Waiter, Chef)</button>
          <a href="staff.html?view=manage_config" class="pos-quick-btn" style="text-decoration:none;">⚙️ Settings</a>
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

  // Start live clock
  setInterval(() => {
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
      switchView('billing');
    });
  });

  document.getElementById('pos-btn-new-order')?.addEventListener('click', () => switchView('billing'));
  document.getElementById('qa-billing')?.addEventListener('click', () => switchView('billing'));
  document.getElementById('pos-btn-all-orders')?.addEventListener('click', () => switchView('orders'));
  document.getElementById('pos-recent-view-all')?.addEventListener('click', () => switchView('orders'));
  document.getElementById('pos-btn-goto-tables')?.addEventListener('click', () => switchView('tables'));
  document.getElementById('qa-staff')?.addEventListener('click', () => switchView('staff'));
  document.getElementById('pos-btn-operations')?.addEventListener('click', () => switchView('staff'));
  document.getElementById('qa-reports')?.addEventListener('click', () => switchView('orders'));
  document.getElementById('pos-top-lock-btn')?.addEventListener('click', lockTerminal);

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

// -------------------------------------------------------------------------
// 2. STAFF ROSTER VIEW (RESTAURANT MANAGER CONTROL)
// -------------------------------------------------------------------------
function renderStaffView(el, s) {
  const restaurantStaff = s.employees.filter(e =>
    ['Restaurant Manager', 'Cashier', 'Waiter', 'Chef', 'Kitchen', 'Restaurant Staff'].includes(e.role)
  );

  el.innerHTML = `
    <div class="pos-terminal-dark view-transition-in">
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
                    ${isDuty ? '☕ Break' : '🟢 Clock In'}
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

  document.getElementById('pos-staff-back-btn')?.addEventListener('click', () => switchView('tables'));
  document.getElementById('pos-add-staff-btn')?.addEventListener('click', () => openStaffEditModal(null));

  el.querySelectorAll('[data-toggle-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const empId = btn.getAttribute('data-toggle-status');
      const emp = s.employees.find(e => e.id === empId);
      if (!emp) return;
      if (emp.status === 'On Duty') emp.status = 'On Break';
      else if (emp.status === 'On Break') emp.status = 'On Duty';
      else emp.status = 'On Duty';
      store.save({ action: 'STAFF_STATUS_UPDATE' });
      renderStaffView(el, s);
      showToast(`${emp.name} is now ${emp.status}`);
    });
  });

  el.querySelectorAll('[data-edit-emp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const empId = btn.getAttribute('data-edit-emp');
      const emp = s.employees.find(e => e.id === empId);
      if (emp) openStaffEditModal(emp);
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
        renderStaffView(el, s);
        showToast(`${emp.name} removed from roster.`);
      }
    });
  });
}

function openStaffEditModal(existingEmp = null) {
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
          <input type="text" id="rs-name" class="field-input pos-dark-input" value="${existingEmp ? existingEmp.name : ''}" placeholder="e.g. Rahul Negi" required>
        </div>
        <div class="field-group">
          <label>Role in Restaurant *</label>
          <select id="rs-role" class="field-input pos-dark-input">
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
          <input type="tel" id="rs-mobile" class="field-input pos-dark-input" value="${existingEmp ? existingEmp.mobile : ''}" placeholder="10-digit mobile number" required>
        </div>
        <div class="field-group">
          <label>Login PIN (4 Digits) *</label>
          <input type="password" id="rs-pin" class="field-input pos-dark-input" value="${existingEmp ? existingEmp.pin : '1234'}" placeholder="4-digit PIN" maxlength="6" required>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="field-group">
          <label>Working Shift</label>
          <select id="rs-shift" class="field-input pos-dark-input">
            <option value="Lunch & Dinner (11 AM – 11 PM)">Lunch & Dinner (11 AM – 11 PM)</option>
            <option value="Morning (7 AM – 3 PM)">Morning Shift (7 AM – 3 PM)</option>
            <option value="Evening (3 PM – 11 PM)">Evening Shift (3 PM – 11 PM)</option>
            <option value="Full Day (8 AM – 10 PM)">Full Day (8 AM – 10 PM)</option>
          </select>
        </div>
        <div class="field-group">
          <label>Assigned Zone / Tables / Station</label>
          <input type="text" id="rs-station" class="field-input pos-dark-input" value="${existingEmp ? (existingEmp.assignedTables ? existingEmp.assignedTables.join(', ') : existingEmp.assignedStation || '') : 'T1, T2, T3, T4'}" placeholder="e.g. T1, T2, T3 or Billing Counter 1">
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
    render();
  });
}

function openTableRunningBillModal(order) {
  const modal = document.getElementById('staff-modal');
  const modalTitle = document.getElementById('staff-modal-title');
  const modalBody = document.getElementById('staff-modal-body');
  if (!modal || !modalBody) return;

  modalTitle.textContent = `Table ${order.tableId} • Active Bill & Running Order`;

  modalBody.innerHTML = `
    <div style="font-size:0.9rem;">
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px;margin-bottom:12px;">
        <div>
          <strong style="color:#FFF;">KOT #${order.kotNo}</strong> (${order.status})
          <div style="font-size:0.75rem;color:#8C9993;">Placed: ${order.createdAt ? new Date(order.createdAt).toLocaleTimeString() : 'Recently'}</div>
        </div>
        <div style="text-align:right;">
          <span class="badge ${order.status === 'Preparing' ? 'badge-warn' : 'badge-ok'}">${order.status}</span>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <thead>
          <tr style="border-bottom:1px solid rgba(255,255,255,0.1);font-size:0.78rem;color:#8C9993;text-align:left;">
            <th>ITEM</th>
            <th style="text-align:center;">QTY</th>
            <th style="text-align:right;">PRICE</th>
            <th style="text-align:right;">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${order.items.map(it => `
            <tr style="border-bottom:1px dashed rgba(255,255,255,0.08);font-size:0.86rem;padding:6px 0;">
              <td style="padding:6px 0;"><strong>${it.name}</strong> ${it.notes ? `<small>(${it.notes})</small>` : ''}</td>
              <td style="text-align:center;">${it.qty}</td>
              <td style="text-align:right;">${formatINR(it.price)}</td>
              <td style="text-align:right;"><strong>${formatINR(it.price * it.qty)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:10px;font-size:0.9rem;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal:</span><strong>${formatINR(order.subtotal)}</strong></div>
        <div style="display:flex;justify-content:space-between;"><span>GST (5%):</span><span>${formatINR(order.tax)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:1.2rem;font-weight:700;color:#FBBF24;margin-top:6px;">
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
    switchView('billing');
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
    render();
    printOrderReceipt(order.id);
  });
}

// -------------------------------------------------------------------------
// 3. WALKIN BILLING & FAST TOUCH MENU VIEW
// -------------------------------------------------------------------------
function renderBillingView(el, s) {
  const totals = calculateOrderTotals(s, posCart, posDiscountPct);
  const inHouseRooms = s.bookings.filter(b => b.status === 'CheckedIn');
  const categories = ['All', ...new Set(s.menuItems.map(m => m.category))];
  const filteredDishes = s.menuItems.filter(m => m.available && (posSelectedCategory === 'All' || m.category === posSelectedCategory));

  el.innerHTML = `
    <div class="pos-grid view-transition-in">
      <div>
        <div class="panel-card" style="background:#121815;border:1px solid rgba(255,255,255,0.08);color:#FAF7F2;">
          <div class="panel-head" style="flex-wrap:wrap;gap:10px;border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:12px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" class="pos-header-btn" id="pos-billing-back-btn">← Back to Table Management</button>
              <h3 style="margin:0;color:#FFF;">Take Order / Walkin Billing</h3>
            </div>
            <select id="pos-mode-sel" class="field-input pos-dark-input" style="font-weight:600;min-width:180px;">
              <option value="Dine-In" ${posMode === 'Dine-In' ? 'selected' : ''}>🍽️ Dine-In Table</option>
              <option value="Room Service" ${posMode === 'Room Service' ? 'selected' : ''}>🛏️ Room Service (Charge Folio)</option>
              <option value="Takeaway" ${posMode === 'Takeaway' ? 'selected' : ''}>🥡 Takeaway / Walk-In</option>
            </select>
          </div>

          ${posMode === 'Dine-In' ? `
            <div class="pos-tables-grid" style="margin:14px 0;">
              ${s.tables.map(t => `
                <button type="button" class="pos-table-btn ${posTableId === t.id ? 'selected' : ''}" data-pos-table="${t.id}" style="background:#17201C;border-color:rgba(255,255,255,0.1);color:#FFF;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:1.05rem;color:#FFF;">🪑 ${t.id}</strong>
                    <span class="badge ${t.status === 'Available' ? 'badge-ok' : 'badge-warn'}" style="font-size:0.7rem;">${t.status}</span>
                  </div>
                  <div style="font-size:0.75rem;color:#8C9993;">${t.seats} Seats • ${t.assignedWaiter ? t.assignedWaiter.split(' ')[0] : 'Open'}</div>
                </button>
              `).join('')}
            </div>
          ` : posMode === 'Room Service' ? `
            <select id="pos-room-sel" class="field-input pos-dark-input" style="margin:14px 0;width:100%;">
              ${inHouseRooms.map(b => `<option value="${b.roomNo}" ${posRoomNo === b.roomNo ? 'selected' : ''}>Room ${b.roomNo} — ${b.guestName} (${b.id})</option>`).join('') || '<option value="">No Checked-In Rooms</option>'}
            </select>
          ` : `<p style="font-size:0.85rem;color:#8C9993;margin:14px 0;">🥡 Walk-in / Takeaway counter order.</p>`}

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
                    <button type="button" class="pos-item-btn" data-pos-add="${m.id}:${vIdx}" style="background:#17201C;border-color:rgba(255,255,255,0.08);">
                      <div class="pos-item-top">
                        <span class="pos-diet-dot ${m.veg ? 'veg' : 'non-veg'}" title="${m.veg ? 'Veg' : 'Non-Veg'}"></span>
                        <span class="pos-price-pill" style="background:#064E3B;color:#34D399;">${formatINR(vp.finalPrice)}</span>
                      </div>
                      <strong style="font-size:0.86rem;color:#FFFFFF;">${m.name} (${v.label})</strong>
                      <div style="font-size:0.72rem;color:#8C9993;display:flex;justify-content:space-between;align-items:center;">
                        <span>${m.category}</span>
                        <span style="color:#E58B20;font-weight:700;">+ Add</span>
                      </div>
                    </button>
                  `;
                });
              }
              const p = getDishPricing(m, 0);
              return [`
                <button type="button" class="pos-item-btn" data-pos-add="${m.id}:0" style="background:#17201C;border-color:rgba(255,255,255,0.08);">
                  <div class="pos-item-top">
                    <span class="pos-diet-dot ${m.veg ? 'veg' : 'non-veg'}" title="${m.veg ? 'Veg' : 'Non-Veg'}"></span>
                    <span class="pos-price-pill" style="background:#064E3B;color:#34D399;">${formatINR(p.finalPrice)}</span>
                  </div>
                  <strong style="font-size:0.88rem;color:#FFFFFF;">${m.name}</strong>
                  <div style="font-size:0.72rem;color:#8C9993;display:flex;justify-content:space-between;align-items:center;">
                    <span>${m.category}</span>
                    <span style="color:#E58B20;font-weight:700;">+ Add</span>
                  </div>
                </button>
              `];
            }).join('')}
          </div>
        </div>
      </div>

      <!-- Right Cart Panel -->
      <div class="pos-cart-panel" style="background:#121815;border-color:rgba(255,255,255,0.08);color:#FAF7F2;">
        <div class="panel-head" style="border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:10px;">
          <h3 style="margin:0;color:#FFF;">Active KOT / Ticket</h3>
          <span class="badge badge-info">${posMode} ${posMode === 'Dine-In' ? posTableId : posMode === 'Room Service' ? 'Rm ' + posRoomNo : ''}</span>
        </div>

        <div style="min-height:160px;max-height:300px;overflow-y:auto;padding-right:2px;">
          ${posCart.map((c, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px dashed rgba(255,255,255,0.1);font-size:0.85rem;">
              <span style="font-weight:600;max-width:140px;line-height:1.2;color:#FFF;">${c.name}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="pos-stepper-btn" data-pos-dec="${idx}">-</button>
                <span style="font-weight:700;font-size:0.88rem;min-width:16px;text-align:center;color:#FFF;">${c.qty}</span>
                <button type="button" class="pos-stepper-btn" data-pos-inc="${idx}">+</button>
                <strong style="min-width:62px;text-align:right;color:#FBBF24;">${formatINR(c.price * c.qty)}</strong>
              </div>
            </div>
          `).join('') || '<p style="color:#8C9993;font-size:0.85rem;padding:24px 0;text-align:center;">Tap menu dishes on left to add.</p>'}
        </div>

        <div style="margin:12px 0;display:flex;gap:8px;align-items:center;">
          <label style="font-size:0.8rem;color:#8C9993;">Discount %:</label>
          <input type="number" id="pos-disc-input" class="field-input pos-dark-input" value="${posDiscountPct}" min="0" max="50" style="width:70px;padding:4px 8px;">
        </div>

        <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:10px;font-size:0.88rem;">
          <div style="display:flex;justify-content:space-between;color:#8C9993;"><span>Subtotal</span><span style="color:#FFF;">${formatINR(totals.subtotal)}</span></div>
          ${totals.discount > 0 ? `<div style="display:flex;justify-content:space-between;color:#10B981;"><span>Discount</span><span>-${formatINR(totals.discount)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;color:#8C9993;"><span>GST (5%)</span><span style="color:#FFF;">${formatINR(totals.tax)}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:1.25rem;font-weight:800;margin-top:6px;color:#FBBF24;"><span>Total</span><span>${formatINR(totals.total)}</span></div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px;">
          <button type="button" class="btn btn-primary btn-sm" id="pos-send-kot">🔥 Send KOT</button>
          <button type="button" class="btn btn-outline btn-sm" id="pos-hold-btn">⏸ Hold</button>
          <button type="button" class="btn btn-gold btn-sm" id="pos-pay-cash">💵 Settle Cash/UPI</button>
          <button type="button" class="btn btn-outline btn-sm" id="pos-print-bill-btn">🖨️ Print Receipt</button>
        </div>

        ${posHeldOrders.length > 0 ? `
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.1);">
            <strong style="font-size:0.8rem;color:#E58B20;">Held Orders (${posHeldOrders.length}):</strong>
            ${posHeldOrders.map((h, i) => `<button type="button" class="btn btn-outline btn-sm" data-pos-resume="${i}" style="margin:4px;">Resume (${h.items.length} items)</button>`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  document.getElementById('pos-billing-back-btn')?.addEventListener('click', () => switchView('tables'));
  document.getElementById('pos-mode-sel')?.addEventListener('change', (e) => { posMode = e.target.value; render(); });
  document.getElementById('pos-room-sel')?.addEventListener('change', (e) => { posRoomNo = e.target.value; });
  document.getElementById('pos-disc-input')?.addEventListener('change', (e) => { posDiscountPct = Number(e.target.value) || 0; render(); });

  el.querySelectorAll('[data-pos-cat]').forEach(b => b.addEventListener('click', () => {
    posSelectedCategory = b.getAttribute('data-pos-cat');
    render();
  }));

  el.querySelectorAll('[data-pos-table]').forEach(b => b.addEventListener('click', () => {
    posTableId = b.getAttribute('data-pos-table');
    render();
  }));

  el.querySelectorAll('[data-pos-add]').forEach(b => b.addEventListener('click', () => {
    const [mId, vIdxStr] = b.getAttribute('data-pos-add').split(':');
    const item = store.state.menuItems.find(m => m.id === mId);
    if (!item) return;
    const p = getDishPricing(item, Number(vIdxStr) || 0);
    const label = p.hasVariants ? `${item.name} (${p.portionLabel})` : item.name;
    const ex = posCart.find(c => c.itemId === item.id && c.name === label);
    if (ex) ex.qty += 1; else posCart.push({ itemId: item.id, name: label, price: p.finalPrice, qty: 1 });
    render();
  }));

  el.querySelectorAll('[data-pos-inc]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-pos-inc'));
    posCart[i].qty += 1;
    render();
  }));

  el.querySelectorAll('[data-pos-dec]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-pos-dec'));
    posCart[i].qty -= 1;
    if (posCart[i].qty <= 0) posCart.splice(i, 1);
    render();
  }));

  document.getElementById('pos-hold-btn')?.addEventListener('click', () => {
    if (!posCart.length) return;
    posHeldOrders.push({ mode: posMode, tableId: posTableId, items: [...posCart] });
    posCart = [];
    render();
    showToast('Order placed on Hold.');
  });

  el.querySelectorAll('[data-pos-resume]').forEach(b => b.addEventListener('click', () => {
    const h = posHeldOrders.splice(Number(b.getAttribute('data-pos-resume')), 1)[0];
    if (h) { posCart = h.items; posMode = h.mode; posTableId = h.tableId; render(); }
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
    store.logAudit('Staff POS', 'Restaurant Staff', 'POS_ORDER', `KOT #${kotNo} • ${formatINR(t.total)}`);
    store.save({ action: 'NEW_FOOD_ORDER' });
    posCart = []; posDiscountPct = 0;
    showToast(`KOT #${kotNo} sent to Kitchen Display!`);

    if (paidMethod) {
      printOrderReceipt(order.id);
      switchView('tables');
    } else {
      render();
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

// -------------------------------------------------------------------------
// 4. ADVANCED DUAL-COLUMN TABLE MANAGEMENT VIEW (MATCHING USER SCREENSHOT)
// -------------------------------------------------------------------------
function renderTablesView(el, s) {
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
    <div class="pos-table-mgmt-fullscreen view-transition-in">
      <!-- LEFT/CENTER AREA: Top Header + Dining Tables Canvas -->
      <div class="pos-center-area">
        <!-- Top Header Row -->
        <div class="pos-dark-header">
          <div class="pos-greeting-col">
            <div class="pos-greeting-sun">☀️</div>
            <div>
              <h2 class="pos-greeting-title">${greeting}</h2>
              <div class="pos-greeting-sub">Have a great day at Hotel Gangadhar Kitchen & Restaurant</div>
            </div>
          </div>

          <div class="pos-header-pills">
            <span class="pos-meta-pill">📅 ${dateStr}</span>
            <span class="pos-meta-pill" id="pos-live-clock-mgmt">🕒 ${timeStr}</span>
            <span class="pos-meta-pill sync-pill"><span class="pos-sync-dot"></span> Live Sync</span>
            <a href="staff.html?view=reservations" class="pos-header-btn" style="text-decoration:none;">📅 Reservations</a>
            <span class="pos-meta-pill">🛎️ Online</span>
            <button type="button" class="pos-header-icon-btn" title="History">🕒</button>
            <button type="button" class="pos-header-icon-btn" title="Save">💾</button>
            <button type="button" class="pos-header-icon-btn" title="Settings">⚙️</button>
            <button type="button" class="pos-header-btn btn-gold-pill" id="pos-btn-operations-mgmt">⚙️ Operations</button>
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

              <select id="mgmt-server-filter" class="field-input pos-dark-input" style="padding:6px 12px;font-size:0.8rem;border-radius:10px;">
                <option value="All" ${mgmtServerFilter === 'All' ? 'selected' : ''}>👤 All Servers</option>
                ${waiters.map(w => `<option value="${w.name}" ${mgmtServerFilter === w.name ? 'selected' : ''}>👤 ${w.name}</option>`).join('')}
              </select>
            </div>
          </div>

          <!-- Filter Pills & Status Counts Row -->
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;position:relative;z-index:2;border-bottom:1px solid rgba(255,255,255,0.06);padding-bottom:14px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'All' ? 'selected' : ''}" data-tbl-filter="All">All</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Available' ? 'selected' : ''}" data-tbl-filter="Available">Available</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Dining' ? 'selected' : ''}" data-tbl-filter="Dining">Dining</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Billed' ? 'selected' : ''}" data-tbl-filter="Billed">Billed</button>
              <button type="button" class="staff-quick-pill ${mgmtTableFilter === 'Reserved' ? 'selected' : ''}" data-tbl-filter="Reserved">Reserved</button>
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
                <div class="pos-mgmt-table-card status-${status} ${isSelected ? 'selected' : ''}" data-select-table="${t.id}" title="Table ${t.id} (${t.status})">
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
              <input type="checkbox" id="mgmt-gst-toggle" ${mgmtGstEnabled ? 'checked' : ''}>
              <span>5% GST</span>
            </label>
          </div>

          <!-- Server & Guests Controls -->
          <div class="table-meta-row">
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👤 Server</label>
              <select id="mgmt-table-server-sel" class="field-input pos-dark-input" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;">
                <option value="">Unassigned</option>
                ${waiters.map(w => `<option value="${w.name}" ${selectedTable.assignedWaiter === w.name ? 'selected' : ''}>${w.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👥 Guests</label>
              <div class="table-stepper">
                <button type="button" class="table-step-btn" id="guest-step-minus">−</button>
                <span id="guest-step-val" style="flex:1;text-align:center;font-weight:700;font-size:0.8rem;color:#FFF;">${selectedTable.guestCount || selectedTable.seats}</span>
                <button type="button" class="table-step-btn" id="guest-step-plus">+</button>
              </div>
            </div>
          </div>

          <!-- Guest Contact Input Fields -->
          <div class="table-meta-row">
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">👤 Guest</label>
              <input type="text" id="mgmt-guest-name-input" class="field-input pos-dark-input" placeholder="Customer Name" value="${selectedTable.guestName || ''}" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;box-sizing:border-box;">
            </div>
            <div>
              <label style="font-size:0.68rem;color:#8C9993;display:block;margin-bottom:2px;">📞 Mobile</label>
              <input type="tel" id="mgmt-guest-mobile-input" class="field-input pos-dark-input" placeholder="10 Digits" value="${selectedTable.guestMobile || ''}" style="width:100%;padding:4px 8px;font-size:0.75rem;height:28px;border-radius:8px;box-sizing:border-box;">
            </div>
          </div>

          <!-- Action Buttons Row: Transfer, Merge, Split Bill -->
          <div class="table-action-btn-row">
            <button type="button" class="table-act-pill" id="mgmt-act-transfer">🔁 Transfer</button>
            <button type="button" class="table-act-pill" id="mgmt-act-merge">👥 Merge</button>
            <button type="button" class="table-act-pill" id="mgmt-act-split">✂️ Split Bill</button>
          </div>

          <!-- Table Status Tabs (Available, Dining, Billed, Reserved) -->
          <div class="table-status-tabs-row">
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Available' ? 'active-Available' : ''}" data-set-status="Available">Available</button>
            <button type="button" class="table-status-tab-btn ${(selectedTable.status === 'Dining' || selectedTable.status === 'Occupied') ? 'active-Dining' : ''}" data-set-status="Dining">Dining</button>
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Billed' ? 'active-Billed' : ''}" data-set-status="Billed">Billed</button>
            <button type="button" class="table-status-tab-btn ${selectedTable.status === 'Reserved' ? 'active-Reserved' : ''}" data-set-status="Reserved">Reserved</button>
          </div>

          <!-- Special Cooking Request Banner (Compact 1-Line Strip) -->
          <div class="table-special-req-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div style="display:flex;align-items:center;gap:6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">
                <span style="font-size:0.68rem;font-weight:700;color:#E58B20;letter-spacing:0.04em;">🍴 SPECIAL REQUEST:</span>
                <span style="font-size:0.72rem;color:#8C9993;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" id="mgmt-cooking-req-text">${selectedTable.specialRequest || 'None. Tap Edit to add.'}</span>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="mgmt-edit-cooking-req" style="padding:1px 6px;font-size:0.68rem;border-color:rgba(229,139,32,0.4);color:#E58B20;flex-shrink:0;">✏️ Edit</button>
            </div>
          </div>

          <!-- Order Items List / Empty State -->
          <div class="table-items-scroll-box" id="mgmt-order-items-box">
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
                      <button type="button" class="table-step-btn" data-item-minus="${it.id}">−</button>
                      <span style="font-weight:700;font-size:0.85rem;color:#FFF;min-width:18px;text-align:center;">${it.qty}</span>
                      <button type="button" class="table-step-btn" data-item-plus="${it.id}">+</button>
                    </div>
                    <div style="font-weight:700;color:#FBBF24;font-size:0.88rem;min-width:60px;text-align:right;">
                      ${formatINR(it.price * it.qty)}
                    </div>
                    <button type="button" data-item-del="${it.id}" style="background:none;border:none;color:#EF4444;cursor:pointer;padding:4px;font-size:0.9rem;" title="Remove dish">🗑️</button>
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
                <span id="mgmt-subtotal-val">${formatINR(subtotal)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:#8C9993;margin-top:1px;">
                <span>GST (5%):</span>
                <span id="mgmt-tax-val">${formatINR(tax)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:1.05rem;font-weight:800;color:#FFF;margin-top:4px;border-top:1px solid rgba(255,255,255,0.08);padding-top:4px;">
                <span>Grand Total</span>
                <span id="mgmt-total-val" style="color:#FBBF24;">${formatINR(grandTotal)}</span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="table-bottom-btns-row">
              <button type="button" class="table-btn-add-items" id="mgmt-btn-add-dishes">
                <span>+</span>
                <span>Add Items</span>
              </button>
              <button type="button" class="table-btn-print-kot" id="mgmt-btn-print-kot" ${items.length === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
                <span>🖨️</span>
                <span>Print KOT</span>
              </button>
            </div>

            <button type="button" class="table-btn-settle-green" id="mgmt-btn-settle" ${items.length === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
              <span>💳</span>
              <span>Settle & Bill</span>
            </button>
          </div>
        </div>
      </div>
  `;

  // Start live clock for header
  setInterval(() => {
    const clockEl = document.getElementById('pos-live-clock-mgmt');
    if (clockEl) {
      clockEl.textContent = `🕒 ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
    }
  }, 1000);

  // Top header button bindings
  document.getElementById('mgmt-top-lock-btn')?.addEventListener('click', lockTerminal);
  document.getElementById('pos-btn-operations-mgmt')?.addEventListener('click', () => switchView('staff'));

  // 1. Table selection click handler
  el.querySelectorAll('[data-select-table]').forEach(card => {
    card.addEventListener('click', () => {
      const tId = card.getAttribute('data-select-table');
      mgmtSelectedTableId = tId;
      renderTablesView(el, s);
    });
  });

  // 2. Filter buttons
  el.querySelectorAll('[data-tbl-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      mgmtTableFilter = btn.getAttribute('data-tbl-filter');
      renderTablesView(el, s);
    });
  });

  document.getElementById('mgmt-server-filter')?.addEventListener('change', (e) => {
    mgmtServerFilter = e.target.value;
    renderTablesView(el, s);
  });

  // 3. Status tab switches
  el.querySelectorAll('[data-set-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const newStatus = btn.getAttribute('data-set-status');
      selectedTable.status = newStatus;
      store.save({ action: 'TABLE_STATUS_CHANGED' });
      showToast(`Table ${selectedTable.id} marked as ${newStatus}`, 'info');
      renderTablesView(el, s);
    });
  });

  // 4. Server assignment
  document.getElementById('mgmt-table-server-sel')?.addEventListener('change', (e) => {
    selectedTable.assignedWaiter = e.target.value || null;
    store.save({ action: 'TABLE_WAITER_ASSIGNED' });
    showToast(`Table ${selectedTable.id} assigned to ${e.target.value || 'None'}`);
  });

  // 5. Guest count stepper
  document.getElementById('guest-step-plus')?.addEventListener('click', () => {
    selectedTable.guestCount = (selectedTable.guestCount || selectedTable.seats) + 1;
    store.save({ action: 'TABLE_GUESTS_UPDATED' });
    document.getElementById('guest-step-val').textContent = selectedTable.guestCount;
  });
  document.getElementById('guest-step-minus')?.addEventListener('click', () => {
    const cur = selectedTable.guestCount || selectedTable.seats;
    if (cur > 1) {
      selectedTable.guestCount = cur - 1;
      store.save({ action: 'TABLE_GUESTS_UPDATED' });
      document.getElementById('guest-step-val').textContent = selectedTable.guestCount;
    }
  });

  // 6. Guest name & mobile saving
  document.getElementById('mgmt-guest-name-input')?.addEventListener('change', (e) => {
    selectedTable.guestName = e.target.value.trim();
    store.save({ action: 'TABLE_GUEST_NAME_UPDATED' });
  });
  document.getElementById('mgmt-guest-mobile-input')?.addEventListener('change', (e) => {
    selectedTable.guestMobile = e.target.value.trim();
    store.save({ action: 'TABLE_GUEST_MOBILE_UPDATED' });
  });

  // 7. GST toggle
  document.getElementById('mgmt-gst-toggle')?.addEventListener('change', (e) => {
    mgmtGstEnabled = e.target.checked;
    renderTablesView(el, s);
  });

  // 8. Special cooking request edit
  document.getElementById('mgmt-edit-cooking-req')?.addEventListener('click', () => {
    const existing = selectedTable.specialRequest || '';
    const note = prompt(`Enter special cooking instructions for Table ${selectedTable.id}:`, existing);
    if (note !== null) {
      selectedTable.specialRequest = note.trim();
      store.save({ action: 'TABLE_COOKING_REQ_UPDATED' });
      document.getElementById('mgmt-cooking-req-text').textContent = note.trim() || 'No special cooking requests. Tap Edit to add.';
      showToast('Special cooking request saved', 'success');
    }
  });

  // 9. Add Items Modal (Direct Dish Picker)
  document.getElementById('mgmt-btn-add-dishes')?.addEventListener('click', () => {
    openDishPickerForTable(selectedTable.id);
  });

  // 10. Item quantity stepper & delete
  el.querySelectorAll('[data-item-plus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-item-plus');
      if (activeOrder) {
        const it = activeOrder.items.find(x => x.id === dishId);
        if (it) {
          it.qty += 1;
          recalculateOrderTotals(activeOrder);
          store.save({ action: 'TABLE_ORDER_QTY_INC' });
          renderTablesView(el, s);
        }
      }
    });
  });

  el.querySelectorAll('[data-item-minus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-item-minus');
      if (activeOrder) {
        const it = activeOrder.items.find(x => x.id === dishId);
        if (it) {
          if (it.qty > 1) {
            it.qty -= 1;
          } else {
            activeOrder.items = activeOrder.items.filter(x => x.id !== dishId);
          }
          recalculateOrderTotals(activeOrder);
          store.save({ action: 'TABLE_ORDER_QTY_DEC' });
          renderTablesView(el, s);
        }
      }
    });
  });

  el.querySelectorAll('[data-item-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dishId = btn.getAttribute('data-item-del');
      if (activeOrder) {
        activeOrder.items = activeOrder.items.filter(x => x.id !== dishId);
        recalculateOrderTotals(activeOrder);
        store.save({ action: 'TABLE_ORDER_ITEM_REMOVED' });
        renderTablesView(el, s);
      }
    });
  });

  // 11. Print KOT
  document.getElementById('mgmt-btn-print-kot')?.addEventListener('click', () => {
    if (activeOrder) {
      printOrderReceipt(activeOrder.id);
    } else {
      showToast('No active order items to print KOT', 'info');
    }
  });

  // 12. Settle & Bill
  document.getElementById('mgmt-btn-settle')?.addEventListener('click', () => {
    if (activeOrder) {
      openTableRunningBillModal(activeOrder);
    }
  });

  // 13. Transfer Table
  document.getElementById('mgmt-act-transfer')?.addEventListener('click', () => {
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
      renderTablesView(el, s);
    }
  });

  // 14. Merge Table
  document.getElementById('mgmt-act-merge')?.addEventListener('click', () => {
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
          recalculateOrderTotals(activeOrder);
          sourceOrder.status = 'Completed';
          sourceOrder.paymentStatus = 'Paid';
        }
        const srcTable = s.tables.find(t => t.id === sourceId.toUpperCase());
        if (srcTable) srcTable.status = 'Available';
        store.save({ action: 'TABLES_MERGED' });
        showToast(`Merged Table ${sourceId.toUpperCase()} into Table ${selectedTable.id}!`, 'success');
        renderTablesView(el, s);
      }
    }
  });

  // 15. Split Bill
  document.getElementById('mgmt-act-split')?.addEventListener('click', () => {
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

function recalculateOrderTotals(order) {
  const subtotal = order.items.reduce((sum, it) => sum + (it.price * it.qty), 0);
  order.subtotal = subtotal;
  order.tax = mgmtGstEnabled ? Math.round(subtotal * 0.05) : 0;
  order.total = order.subtotal + order.tax;
}

function openDishPickerForTable(tableId) {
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
            <button type="button" class="staff-quick-pill ${catFilter === c ? 'selected' : ''}" data-cat-pick="${c}" style="white-space:nowrap;">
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
                <button type="button" class="btn btn-gold btn-sm" data-add-dish-id="${d.id}" style="padding:4px 10px;font-size:0.78rem;font-weight:700;">
                  + Add
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;justify-content:flex-end;margin-top:6px;border-top:1px solid rgba(255,255,255,0.08);padding-top:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="picker-done-btn">Done Adding Dishes</button>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-cat-pick]').forEach(b => {
      b.addEventListener('click', () => {
        catFilter = b.getAttribute('data-cat-pick');
        renderPickerContent();
      });
    });

    body.querySelectorAll('[data-add-dish-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dishId = btn.getAttribute('data-add-dish-id');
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
          recalculateOrderTotals(order);
          const table = s.tables.find(t => t.id === tableId);
          if (table && table.status === 'Available') table.status = 'Dining';
        }

        store.save({ action: 'TABLE_ITEM_ADDED' });
        showToast(`Added ${dish.name} to Table ${tableId}`, 'success');
      });
    });

    document.getElementById('picker-done-btn')?.addEventListener('click', () => {
      modal.classList.add('hidden');
      render();
    });
  };

  renderPickerContent();
  modal.classList.remove('hidden');
}

// -------------------------------------------------------------------------
// 5. ALL ORDERS & BILLS VIEW
// -------------------------------------------------------------------------
function renderOrdersView(el, s) {
  el.innerHTML = `
    <div class="pos-terminal-dark view-transition-in">
      <div class="pos-dark-header">
        <div style="display:flex;align-items:center;gap:12px;">
          <button type="button" class="pos-header-btn" id="pos-orders-back-btn">← Back to Table Management</button>
          <h2 class="pos-greeting-title" style="margin:0;font-size:1.35rem;">📋 Restaurant Orders, KOTs & Tax Invoices</h2>
        </div>
        <button type="button" class="pos-header-btn btn-gold-pill" id="pos-orders-new-btn">+ Take New Order</button>
      </div>

      <div class="panel-card" style="margin-top:14px;background:#121815;border-color:rgba(255,255,255,0.08);color:#FAF7F2;">
        <table class="portal-table" style="color:#FFF;">
          <thead>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);color:#8C9993;">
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
                <tr style="border-bottom:1px dashed rgba(255,255,255,0.06);">
                  <td><strong style="color:#E58B20;">#${o.kotNo}</strong></td>
                  <td>${target}</td>
                  <td style="font-size:0.82rem;color:#E2E8E5;">${o.items.map(it => `${it.qty}× ${it.name}`).join(', ')}</td>
                  <td><strong style="color:#FBBF24;">${formatINR(o.total)}</strong></td>
                  <td><span class="badge ${o.status === 'Completed' ? 'badge-ok' : o.status === 'Preparing' ? 'badge-warn' : 'badge-info'}">${o.status}</span></td>
                  <td><span class="badge ${o.paymentStatus === 'Paid' ? 'badge-ok' : 'badge-warn'}">${o.paymentStatus} (${o.paymentMethod || 'Desk'})</span></td>
                  <td>
                    <button type="button" class="btn btn-outline btn-sm" data-order-reprint="${o.id}">🖨️ Print</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="7" style="text-align:center;color:#8C9993;">No orders found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('pos-orders-back-btn')?.addEventListener('click', () => switchView('tables'));
  document.getElementById('pos-orders-new-btn')?.addEventListener('click', () => switchView('billing'));

  el.querySelectorAll('[data-order-reprint]').forEach(btn => {
    btn.addEventListener('click', () => {
      const oId = btn.getAttribute('data-order-reprint');
      printOrderReceipt(oId);
    });
  });
}

// Auto init on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
