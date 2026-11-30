/**
 * HOTEL GANGADHAR OS — SHARED OWNER & MANAGER CUSTOMIZATION ENGINE
 * Allows Owner and authorized Managers to Add, Edit, and Remove:
 * - Room Categories & Individual Rooms
 * - Restaurant Tables, Menu Categories & Menu Items
 * - Inventory Items & Suppliers
 */
import { store } from './store.js?v=3';
import { formatINR, getDishPricing } from './tariff-engine.js';

export function renderRoomsAndCategoriesEditor(el, actorName, actorRole, notify) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>Room Categories (Tariffs, Descriptions & Amenities)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="cfg-toggle-add-rt">+ Add Room Category</button>
      </div>
      <form id="cfg-add-rt-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;padding:14px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:16px;">
        <input id="new-rt-name" class="field-input" placeholder="Category Name *" required>
        <input id="new-rt-rate" type="number" class="field-input" placeholder="Base Rate (₹) *" required>
        <input id="new-rt-guests" type="number" class="field-input" value="3" placeholder="Max Guests">
        <input id="new-rt-sqft" type="number" class="field-input" value="250" placeholder="Size sq.ft">
        <input id="new-rt-bed" class="field-input" value="King Bed" placeholder="Bed Type">
        <input id="new-rt-desc" class="field-input" placeholder="Short description">
        <button type="submit" class="btn btn-gold btn-sm">Create Category</button>
      </form>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">
        ${s.roomTypes.map(rt => `
          <div style="border:1px solid var(--border);border-radius:var(--r-md);padding:14px;background:var(--ivory);display:grid;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>${rt.name}</strong>
              <button type="button" class="btn btn-danger btn-sm" data-del-rt="${rt.id}">Delete</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div><label style="font-size:0.75rem;">Name</label><input class="field-input" style="width:100%;" value="${rt.name}" data-rt-field="${rt.id}:name"></div>
              <div><label style="font-size:0.75rem;">Base Rate (₹)</label><input type="number" class="field-input" style="width:100%;" value="${rt.baseRate}" data-rt-field="${rt.id}:baseRate"></div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <div><label style="font-size:0.75rem;">Max Guests</label><input type="number" class="field-input" style="width:100%;" value="${rt.maxGuests}" data-rt-field="${rt.id}:maxGuests"></div>
              <div><label style="font-size:0.75rem;">Sq.Ft</label><input type="number" class="field-input" style="width:100%;" value="${rt.sizeSqFt}" data-rt-field="${rt.id}:sizeSqFt"></div>
              <div><label style="font-size:0.75rem;">Bed Type</label><input class="field-input" style="width:100%;" value="${rt.bedType}" data-rt-field="${rt.id}:bedType"></div>
            </div>
            <div><label style="font-size:0.75rem;">Description</label><input class="field-input" style="width:100%;" value="${rt.description}" data-rt-field="${rt.id}:description"></div>
            <div><label style="font-size:0.75rem;">Amenities (comma separated)</label><input class="field-input" style="width:100%;" value="${(rt.amenities || []).join(', ')}" data-rt-field="${rt.id}:amenities"></div>
            <button type="button" class="btn btn-primary btn-sm" data-save-rt-full="${rt.id}">Save Category Changes</button>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-head">
        <h3>Individual Rooms (${s.rooms.length} Rooms)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="cfg-toggle-add-rm">+ Add Room</button>
      </div>
      <form id="cfg-add-rm-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:14px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:16px;">
        <input id="new-rm-no" class="field-input" placeholder="Room No. (e.g. 406) *" required>
        <input id="new-rm-floor" type="number" class="field-input" value="4" placeholder="Floor *" required>
        <select id="new-rm-type" class="field-input">
          ${s.roomTypes.map(rt => `<option value="${rt.id}">${rt.shortName || rt.name}</option>`).join('')}
        </select>
        <input id="new-rm-notes" class="field-input" placeholder="View / Notes">
        <button type="submit" class="btn btn-gold btn-sm">Add Room</button>
      </form>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Room No</th><th>Floor</th><th>Category</th><th>Status</th><th>Notes / View</th><th>Actions</th></tr></thead>
          <tbody>
            ${s.rooms.map(r => `
              <tr>
                <td><input class="field-input" style="width:76px;" value="${r.roomNo}" data-rm-field="${r.roomNo}:roomNo"></td>
                <td><input type="number" class="field-input" style="width:65px;" value="${r.floor}" data-rm-field="${r.roomNo}:floor"></td>
                <td>
                  <select class="field-input" data-rm-field="${r.roomNo}:typeId">
                    ${s.roomTypes.map(rt => `<option value="${rt.id}" ${r.typeId === rt.id ? 'selected' : ''}>${rt.shortName || rt.name}</option>`).join('')}
                  </select>
                </td>
                <td><span class="badge badge-neutral">${r.status}</span></td>
                <td><input class="field-input" style="width:100%;" value="${r.notes}" data-rm-field="${r.roomNo}:notes"></td>
                <td style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-primary btn-sm" data-save-rm="${r.roomNo}">Save</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-rm="${r.roomNo}">Remove</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelector('#cfg-toggle-add-rt')?.addEventListener('click', () => el.querySelector('#cfg-add-rt-form').classList.toggle('hidden'));
  el.querySelector('#cfg-toggle-add-rm')?.addEventListener('click', () => el.querySelector('#cfg-add-rm-form').classList.toggle('hidden'));

  el.querySelector('#cfg-add-rt-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el.querySelector('#new-rt-name').value.trim();
    const rate = Number(el.querySelector('#new-rt-rate').value) || 1500;
    const id = 'rt-' + Date.now();
    s.roomTypes.push({
      id, name, shortName: name, baseRate: rate, weekendRate: Math.round(rate * 1.15),
      maxGuests: Number(el.querySelector('#new-rt-guests').value) || 3,
      sizeSqFt: Number(el.querySelector('#new-rt-sqft').value) || 250,
      bedType: el.querySelector('#new-rt-bed').value.trim() || 'King Bed',
      acType: 'Configurable',
      description: el.querySelector('#new-rt-desc').value.trim() || 'Comfortable Himalayan guest room.',
      amenities: ['Free High-Speed Wi-Fi', '24/7 Hot Water', 'LED TV'],
      image: 'assets/images/real-room-orange.webp',
      gallery: ['assets/images/real-room-orange.webp']
    });
    store.logAudit(actorName, actorRole, 'ADD_ROOM_CATEGORY', `Added category ${name} (${formatINR(rate)})`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Added room category "${name}"!`);
  });

  el.querySelectorAll('[data-save-rt-full]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-save-rt-full');
    const rt = s.roomTypes.find(x => x.id === id);
    if (!rt) return;
    rt.name = el.querySelector(`[data-rt-field="${id}:name"]`).value.trim();
    rt.shortName = rt.name;
    rt.baseRate = Number(el.querySelector(`[data-rt-field="${id}:baseRate"]`).value) || rt.baseRate;
    rt.maxGuests = Number(el.querySelector(`[data-rt-field="${id}:maxGuests"]`).value) || 3;
    rt.sizeSqFt = Number(el.querySelector(`[data-rt-field="${id}:sizeSqFt"]`).value) || 250;
    rt.bedType = el.querySelector(`[data-rt-field="${id}:bedType"]`).value.trim();
    rt.description = el.querySelector(`[data-rt-field="${id}:description"]`).value.trim();
    rt.amenities = el.querySelector(`[data-rt-field="${id}:amenities"]`).value.split(',').map(a => a.trim()).filter(Boolean);
    store.logAudit(actorName, actorRole, 'EDIT_ROOM_CATEGORY', `Updated ${rt.name} (${formatINR(rt.baseRate)})`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Saved "${rt.name}"!`);
  }));

  el.querySelectorAll('[data-del-rt]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-del-rt');
    if (s.rooms.some(r => r.typeId === id)) {
      notify('Reassign or remove rooms in this category before deleting it.', 'warn');
      return;
    }
    s.roomTypes = s.roomTypes.filter(x => x.id !== id);
    store.logAudit(actorName, actorRole, 'DEL_ROOM_CATEGORY', `Deleted room category ${id}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify('Room category removed.');
  }));

  el.querySelector('#cfg-add-rm-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const roomNo = el.querySelector('#new-rm-no').value.trim();
    if (s.rooms.some(r => r.roomNo === roomNo)) {
      notify(`Room ${roomNo} already exists.`, 'danger');
      return;
    }
    s.rooms.push({
      roomNo,
      floor: Number(el.querySelector('#new-rm-floor').value) || 3,
      typeId: el.querySelector('#new-rm-type').value,
      status: 'Available',
      hkStatus: 'Inspected',
      qrToken: `HG-${roomNo}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`,
      image: 'assets/images/real-room-orange.webp',
      notes: el.querySelector('#new-rm-notes').value.trim() || 'Newly added room'
    });
    store.logAudit(actorName, actorRole, 'ADD_ROOM', `Added Room ${roomNo}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Room ${roomNo} added!`);
  });

  el.querySelectorAll('[data-save-rm]').forEach(btn => btn.addEventListener('click', () => {
    const oldNo = btn.getAttribute('data-save-rm');
    const r = s.rooms.find(x => x.roomNo === oldNo);
    if (!r) return;
    r.roomNo = el.querySelector(`[data-rm-field="${oldNo}:roomNo"]`).value.trim() || oldNo;
    r.floor = Number(el.querySelector(`[data-rm-field="${oldNo}:floor"]`).value) || r.floor;
    r.typeId = el.querySelector(`[data-rm-field="${oldNo}:typeId"]`).value;
    r.notes = el.querySelector(`[data-rm-field="${oldNo}:notes"]`).value.trim();
    store.logAudit(actorName, actorRole, 'EDIT_ROOM', `Updated Room ${r.roomNo}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Room ${r.roomNo} updated!`);
  }));

  el.querySelectorAll('[data-del-rm]').forEach(btn => btn.addEventListener('click', () => {
    const no = btn.getAttribute('data-del-rm');
    if (!confirm(`Remove Room ${no}?`)) return;
    s.rooms = s.rooms.filter(r => r.roomNo !== no);
    store.logAudit(actorName, actorRole, 'DEL_ROOM', `Removed Room ${no}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Room ${no} removed.`, 'warn');
  }));
}

export function renderRestaurantAndTablesEditor(el, actorName, actorRole, notify) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>Restaurant Tables (${s.tables.length} Tables)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="cfg-toggle-add-tbl">+ Add Table</button>
      </div>
      <form id="cfg-add-tbl-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:14px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:16px;">
        <input id="new-tbl-id" class="field-input" placeholder="Table ID (e.g. T7) *" required>
        <input id="new-tbl-name" class="field-input" placeholder="Label (e.g. Terrace 7) *" required>
        <input id="new-tbl-seats" type="number" class="field-input" value="4" placeholder="Seats *" required>
        <button type="submit" class="btn btn-gold btn-sm">Add Table</button>
      </form>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>ID</th><th>Table Label</th><th>Seats</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${s.tables.map(t => `
              <tr>
                <td><strong>${t.id}</strong></td>
                <td><input class="field-input" value="${t.name}" data-tbl-field="${t.id}:name"></td>
                <td><input type="number" class="field-input" style="width:70px;" value="${t.seats}" data-tbl-field="${t.id}:seats"></td>
                <td><span class="badge badge-neutral">${t.status}</span></td>
                <td style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-primary btn-sm" data-save-tbl="${t.id}">Save</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-tbl="${t.id}">Remove</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-head">
        <h3>Menu Categories</h3>
        <form id="cfg-add-mcat-form" style="display:flex;gap:8px;">
          <input id="new-mcat-name" class="field-input" placeholder="New Category Name" required>
          <button type="submit" class="btn btn-primary btn-sm">+ Add Category</button>
        </form>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${s.menuCategories.map(c => `
          <span class="badge badge-neutral" style="padding:6px 12px;">
            ${c} <button type="button" data-del-mcat="${c}" style="border:none;background:none;cursor:pointer;color:var(--danger);font-weight:700;margin-left:4px;">×</button>
          </span>
        `).join('')}
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-head">
        <h3>Menu Items, Plate Portions, Discounts & Food Costing (${s.menuItems.length} Dishes)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="cfg-open-add-dish">+ Add New Dish</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Dish</th><th>Category</th><th>Pricing & Portions</th><th>Discount</th><th>Badge</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${s.menuItems.map(m => {
              const p = getDishPricing(m, 0);
              const portionsSummary = p.hasVariants
                ? m.variants.map(v => `${v.label}: ${formatINR(v.price)}`).join(' • ')
                : `${formatINR(m.price)} (${m.portion || 'Standard'})`;
              return `
                <tr>
                  <td>
                    <span class="veg-dot ${m.veg ? '' : 'nonveg'}" style="display:inline-block;width:10px;height:10px;border:1.5px solid ${m.veg ? '#15803d' : '#b91c1c'};border-radius:2px;margin-right:6px;"></span>
                    <strong>${m.name}</strong>
                    <br><small style="color:var(--text-muted);">Cost: ${formatINR(m.costPrice || 0)} • ${m.prepTime || 15}m</small>
                  </td>
                  <td>${m.category}</td>
                  <td style="font-size:0.82rem;">${portionsSummary}</td>
                  <td>${p.discountPct > 0 ? `<span class="badge badge-warn">${p.discountPct}% OFF</span>` : '<span style="color:var(--text-muted);">0%</span>'}</td>
                  <td>${m.badge ? `<span class="badge badge-gold">${m.badge}</span>` : '-'}</td>
                  <td>
                    <button type="button" class="btn btn-sm ${m.available ? 'btn-primary' : 'btn-danger'}" data-toggle-dish="${m.id}">${m.available ? 'In Stock' : 'Out'}</button>
                  </td>
                  <td style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-gold btn-sm" data-edit-dish="${m.id}">✏️ Edit Dish</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-dish="${m.id}">Del</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelector('#cfg-toggle-add-tbl')?.addEventListener('click', () => el.querySelector('#cfg-add-tbl-form').classList.toggle('hidden'));
  el.querySelector('#cfg-open-add-dish')?.addEventListener('click', () => openDishEditorModal(null, actorName, actorRole, notify));

  el.querySelector('#cfg-add-tbl-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = el.querySelector('#new-tbl-id').value.trim().toUpperCase();
    if (s.tables.some(t => t.id === id)) return notify(`Table ${id} already exists.`, 'danger');
    s.tables.push({
      id, name: el.querySelector('#new-tbl-name').value.trim(),
      seats: Number(el.querySelector('#new-tbl-seats').value) || 4,
      status: 'Available', currentOrderId: null
    });
    store.logAudit(actorName, actorRole, 'ADD_TABLE', `Added table ${id}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Table ${id} added!`);
  });

  el.querySelectorAll('[data-save-tbl]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-save-tbl');
    const t = s.tables.find(x => x.id === id);
    if (!t) return;
    t.name = el.querySelector(`[data-tbl-field="${id}:name"]`).value.trim();
    t.seats = Number(el.querySelector(`[data-tbl-field="${id}:seats"]`).value) || t.seats;
    store.logAudit(actorName, actorRole, 'EDIT_TABLE', `Updated table ${id}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Table ${id} saved!`);
  }));

  el.querySelectorAll('[data-del-tbl]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-del-tbl');
    s.tables = s.tables.filter(t => t.id !== id);
    store.logAudit(actorName, actorRole, 'DEL_TABLE', `Removed table ${id}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Table ${id} removed.`);
  }));

  el.querySelector('#cfg-add-mcat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const c = el.querySelector('#new-mcat-name').value.trim();
    if (c && !s.menuCategories.includes(c)) {
      s.menuCategories.push(c);
      store.save({ action: 'CONFIG_UPDATE' });
      notify(`Added category "${c}".`);
    }
  });

  el.querySelectorAll('[data-del-mcat]').forEach(btn => btn.addEventListener('click', () => {
    const c = btn.getAttribute('data-del-mcat');
    s.menuCategories = s.menuCategories.filter(x => x !== c);
    store.save({ action: 'CONFIG_UPDATE' });
  }));

  el.querySelectorAll('[data-toggle-dish]').forEach(btn => btn.addEventListener('click', () => {
    const m = s.menuItems.find(x => x.id === btn.getAttribute('data-toggle-dish'));
    if (m) { m.available = !m.available; store.save({ action: 'MENU_TOGGLE' }); }
  }));

  el.querySelectorAll('[data-edit-dish]').forEach(btn => btn.addEventListener('click', () => {
    const m = s.menuItems.find(x => x.id === btn.getAttribute('data-edit-dish'));
    if (m) openDishEditorModal(m, actorName, actorRole, notify);
  }));

  el.querySelectorAll('[data-del-dish]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-del-dish');
    if (!confirm('Delete this dish from the menu?')) return;
    s.menuItems = s.menuItems.filter(m => m.id !== id);
    store.logAudit(actorName, actorRole, 'DEL_DISH', `Deleted dish ${id}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify('Menu item removed.', 'warn');
  }));
}

export function openDishEditorModal(existingDish, actorName, actorRole, notify) {
  const s = store.state;
  const isEdit = Boolean(existingDish);
  const dish = existingDish || {
    id: null, name: '', category: s.menuCategories[0] || 'Himachali Special',
    veg: true, pricingMode: 'single', price: 240, costPrice: 70, prepTime: 15,
    variants: [{ label: 'Half Plate', price: 140 }, { label: 'Full Plate', price: 260 }],
    discountPct: 0, badge: '', available: true, description: '', portion: 'Standard Plate'
  };

  let pricingMode = dish.pricingMode === 'plate' ? 'plate' : 'single';
  let variants = Array.isArray(dish.variants) && dish.variants.length
    ? dish.variants.map(v => ({ ...v }))
    : [{ label: 'Half Plate', price: Math.round((dish.price || 200) * 0.6) }, { label: 'Full Plate', price: dish.price || 240 }];

  document.getElementById('dish-editor-modal')?.remove();
  const backdrop = document.createElement('div');
  backdrop.id = 'dish-editor-modal';
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '9000';

  backdrop.innerHTML = `
    <div class="modal-card" style="max-width:680px;background:#161410;color:#FAF7F2;border:1px solid rgba(197,155,74,0.45);">
      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,0.12);margin-bottom:16px;">
        <h3 style="margin:0;color:#FAF7F2;font-size:1.15rem;letter-spacing:0.03em;">
          🍴 ${isEdit ? `EDIT DISH: ${dish.name.toUpperCase()}` : 'ADD NEW DISH TO MENU'}
        </h3>
        <button type="button" id="de-close" style="width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;cursor:pointer;">✕</button>
      </div>

      <form id="de-form" style="display:grid;gap:14px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">DISH NAME *</label>
            <input id="de-name" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);" value="${dish.name}" placeholder="e.g. Paneer Achari Tikka" required>
          </div>
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">CATEGORY *</label>
            <select id="de-cat" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);">
              ${s.menuCategories.map(c => `<option ${dish.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start;">
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;display:block;margin-bottom:6px;">FOOD TYPE *</label>
            <div style="display:flex;gap:14px;align-items:center;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="de-veg" value="true" ${dish.veg ? 'checked' : ''}> 🟢 Veg
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="de-veg" value="false" ${!dish.veg ? 'checked' : ''}> 🔺 Non-Veg
              </label>
            </div>
          </div>

          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;display:block;margin-bottom:6px;">🍲 PRICING & PLATE SYSTEM *</label>
            <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.84rem;">
                <input type="radio" name="de-pmode" value="single" ${pricingMode === 'single' ? 'checked' : ''}> Single Price (Standard Plate)
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.84rem;">
                <input type="radio" name="de-pmode" value="plate" ${pricingMode === 'plate' ? 'checked' : ''}> Plate System (Half / Full / Portions)
              </label>
            </div>
          </div>
        </div>

        <!-- Single Price Panel -->
        <div id="de-single-panel" class="${pricingMode === 'single' ? '' : 'hidden'}">
          <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">SINGLE PLATE / STANDARD PRICE (₹) *</label>
          <input id="de-single-price" type="number" min="1" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);font-weight:700;" value="${dish.price || 240}">
        </div>

        <!-- Plate System Panel -->
        <div id="de-plate-panel" class="${pricingMode === 'plate' ? '' : 'hidden'}" style="padding:12px;border-radius:10px;border:1px solid rgba(197,155,74,0.28);background:#1D1A14;">
          <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;display:block;margin-bottom:8px;">PLATE PORTIONS & RATES (₹) *</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" class="btn btn-outline btn-sm" id="de-preset-hf" style="background:#262219;color:#FAF7F2;border-color:rgba(197,155,74,0.4);">🍽️ Half / Full Plate</button>
            <button type="button" class="btn btn-outline btn-sm" id="de-preset-qhf" style="background:#262219;color:#FAF7F2;border-color:rgba(197,155,74,0.4);">🍽️ Qtr / Half / Full</button>
            <button type="button" class="btn btn-outline btn-sm" id="de-preset-pcs" style="background:#262219;color:#FAF7F2;border-color:rgba(197,155,74,0.4);">🍗 4 Pcs / 8 Pcs</button>
            <button type="button" class="btn btn-gold btn-sm" id="de-add-plate">+ Add Custom Plate</button>
          </div>
          <div id="de-plate-rows" style="display:grid;gap:8px;"></div>
        </div>

        <!-- Discount Panel -->
        <div style="padding:12px;border-radius:10px;border:1px solid rgba(197,155,74,0.28);background:#1D1A14;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:0.84rem;color:#FAF7F2;">🏷️ Run Discount on This Dish</strong>
            <span id="de-disc-label" style="font-size:0.82rem;color:#93C5FD;font-weight:600;"></span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <input id="de-disc-input" type="number" min="0" max="90" class="field-input" style="width:74px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);font-weight:700;" value="${dish.discountPct || 0}">
            ${[0, 10, 15, 20, 25, 30, 50].map(pct => `
              <button type="button" class="btn btn-sm" data-de-pct="${pct}" style="background:#262219;color:#FAF7F2;border:1px solid rgba(255,255,255,0.16);">${pct}%</button>
            `).join('')}
          </div>
        </div>

        <!-- Badge, Availability, Cost & Prep Time -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:center;">
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">BADGE / TAG (OPTIONAL)</label>
            <input id="de-badge" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);" value="${dish.badge || ''}" placeholder="e.g. Bestseller, Chef Special">
          </div>
          <div style="padding-top:16px;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.88rem;font-weight:600;">
              <input id="de-avail" type="checkbox" ${dish.available !== false ? 'checked' : ''}> In Stock & Available to Order
            </label>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">EST. FOOD COST (₹)</label>
            <input id="de-cost" type="number" min="0" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);" value="${dish.costPrice || 50}">
          </div>
          <div>
            <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">PREP TIME (MINS)</label>
            <input id="de-prep" type="number" min="1" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);" value="${dish.prepTime || 15}">
          </div>
        </div>

        <div>
          <label style="font-size:0.72rem;font-weight:700;color:#C59B4A;letter-spacing:0.05em;">DISH DESCRIPTION (OPTIONAL)</label>
          <textarea id="de-desc" rows="2" class="field-input" style="width:100%;margin-top:4px;background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);" placeholder="Describe ingredients, taste, or serving style...">${dish.description || ''}</textarea>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.12);">
          <button type="button" id="de-cancel" class="btn btn-outline btn-sm" style="background:#262219;color:#fff;border-color:rgba(255,255,255,0.2);">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">✓ Save Dish to Menu</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(backdrop);

  const renderPlateRows = () => {
    const wrap = backdrop.querySelector('#de-plate-rows');
    wrap.innerHTML = variants.map((v, idx) => `
      <div style="display:grid;grid-template-columns:1fr 120px 36px;gap:8px;align-items:center;">
        <input class="field-input" data-pv-label="${idx}" value="${v.label}" placeholder="Portion Label" style="background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);">
        <input type="number" min="1" class="field-input" data-pv-price="${idx}" value="${v.price}" placeholder="Rate ₹" style="background:#201D17;color:#fff;border-color:rgba(197,155,74,0.3);font-weight:700;">
        <button type="button" data-pv-del="${idx}" style="height:36px;border-radius:8px;border:1px solid rgba(239,68,68,0.4);background:rgba(239,68,68,0.15);color:#FCA5A5;cursor:pointer;">×</button>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-pv-label]').forEach(inp => inp.addEventListener('input', () => {
      variants[Number(inp.getAttribute('data-pv-label'))].label = inp.value;
    }));
    wrap.querySelectorAll('[data-pv-price]').forEach(inp => inp.addEventListener('input', () => {
      variants[Number(inp.getAttribute('data-pv-price'))].price = Number(inp.value) || 0;
    }));
    wrap.querySelectorAll('[data-pv-del]').forEach(btn => btn.addEventListener('click', () => {
      if (variants.length <= 1) return notify('Keep at least one portion.', 'warn');
      variants.splice(Number(btn.getAttribute('data-pv-del')), 1);
      renderPlateRows();
    }));
  };

  const updateDiscLabel = () => {
    const val = Number(backdrop.querySelector('#de-disc-input').value) || 0;
    backdrop.querySelector('#de-disc-label').textContent = val > 0 ? `${val}% OFF Active` : 'No Discount (0%)';
  };

  renderPlateRows();
  updateDiscLabel();

  backdrop.querySelectorAll('input[name="de-pmode"]').forEach(r => r.addEventListener('change', () => {
    pricingMode = r.value;
    backdrop.querySelector('#de-single-panel').classList.toggle('hidden', pricingMode !== 'single');
    backdrop.querySelector('#de-plate-panel').classList.toggle('hidden', pricingMode !== 'plate');
  }));

  backdrop.querySelector('#de-preset-hf')?.addEventListener('click', () => {
    variants = [{ label: 'Half Plate', price: 140 }, { label: 'Full Plate', price: 260 }];
    renderPlateRows();
  });
  backdrop.querySelector('#de-preset-qhf')?.addEventListener('click', () => {
    variants = [{ label: 'Qtr Plate', price: 90 }, { label: 'Half Plate', price: 160 }, { label: 'Full Plate', price: 290 }];
    renderPlateRows();
  });
  backdrop.querySelector('#de-preset-pcs')?.addEventListener('click', () => {
    variants = [{ label: '4 Pcs', price: 150 }, { label: '8 Pcs', price: 280 }];
    renderPlateRows();
  });
  backdrop.querySelector('#de-add-plate')?.addEventListener('click', () => {
    variants.push({ label: 'Family Pack', price: 420 });
    renderPlateRows();
  });

  backdrop.querySelector('#de-disc-input')?.addEventListener('input', updateDiscLabel);
  backdrop.querySelectorAll('[data-de-pct]').forEach(btn => btn.addEventListener('click', () => {
    backdrop.querySelector('#de-disc-input').value = btn.getAttribute('data-de-pct');
    updateDiscLabel();
  }));

  const closeModal = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  backdrop.querySelector('#de-close')?.addEventListener('click', closeModal);
  backdrop.querySelector('#de-cancel')?.addEventListener('click', closeModal);

  backdrop.querySelector('#de-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = backdrop.querySelector('#de-name').value.trim();
    const category = backdrop.querySelector('#de-cat').value;
    const veg = backdrop.querySelector('input[name="de-veg"]:checked')?.value === 'true';
    const singlePrice = Number(backdrop.querySelector('#de-single-price').value) || 100;
    const cleanVariants = variants.filter(v => v.label.trim() && Number(v.price) > 0).map(v => ({ label: v.label.trim(), price: Number(v.price) }));
    const discountPct = Math.max(0, Math.min(90, Number(backdrop.querySelector('#de-disc-input').value) || 0));
    const badge = backdrop.querySelector('#de-badge').value.trim();
    const available = backdrop.querySelector('#de-avail').checked;
    const costPrice = Number(backdrop.querySelector('#de-cost').value) || 0;
    const prepTime = Number(backdrop.querySelector('#de-prep').value) || 15;
    const description = backdrop.querySelector('#de-desc').value.trim();

    const payload = {
      name, category, veg, pricingMode,
      price: pricingMode === 'plate' && cleanVariants.length ? cleanVariants[0].price : singlePrice,
      variants: pricingMode === 'plate' ? cleanVariants : [],
      portion: pricingMode === 'plate' && cleanVariants.length ? cleanVariants.map(v => v.label).join(' / ') : (dish.portion || 'Standard Plate'),
      discountPct, badge, available, costPrice, prepTime, description
    };

    if (isEdit) {
      Object.assign(existingDish, payload);
      store.logAudit(actorName, actorRole, 'EDIT_DISH', `Updated ${name} (${pricingMode}, ${discountPct}% off)`);
      notify(`Saved "${name}" to menu!`);
    } else {
      s.menuItems.unshift({
        id: 'm-' + Date.now(),
        ...payload,
        image: 'assets/images/himachali-dining.jpg',
        recipe: []
      });
      store.logAudit(actorName, actorRole, 'ADD_DISH', `Added dish ${name}`);
      notify(`Added "${name}" to menu!`);
    }
    store.save({ action: 'CONFIG_UPDATE' });
    closeModal();
  });
}

export function renderInventoryAndSuppliersEditor(el, actorName, actorRole, notify) {
  const s = store.state;
  el.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <h3>Inventory Items (${s.inventory.length})</h3>
        <button type="button" class="btn btn-primary btn-sm" id="cfg-toggle-add-inv">+ Add Stock Item</button>
      </div>
      <form id="cfg-add-inv-form" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;padding:14px;background:var(--ivory);border-radius:var(--r-md);margin-bottom:16px;">
        <input id="new-inv-name" class="field-input" placeholder="Item Name *" required>
        <input id="new-inv-cat" class="field-input" placeholder="Category" value="Vegetables">
        <input id="new-inv-stock" type="number" class="field-input" placeholder="Stock" value="10">
        <input id="new-inv-unit" class="field-input" placeholder="Unit (kg/L/pcs)" value="kg">
        <input id="new-inv-min" type="number" class="field-input" placeholder="Min Alert" value="5">
        <input id="new-inv-cost" type="number" class="field-input" placeholder="Cost/Unit (₹)" value="50">
        <button type="submit" class="btn btn-gold btn-sm">Add Item</button>
      </form>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Item</th><th>Category</th><th>Stock</th><th>Min Alert</th><th>Cost/Unit</th><th>Actions</th></tr></thead>
          <tbody>
            ${s.inventory.map(i => `
              <tr>
                <td><input class="field-input" value="${i.name}" data-inv-field="${i.id}:name"></td>
                <td><input class="field-input" style="width:120px;" value="${i.category}" data-inv-field="${i.id}:category"></td>
                <td><input type="number" class="field-input" style="width:70px;" value="${i.stock}" data-inv-field="${i.id}:stock"> ${i.unit}</td>
                <td><input type="number" class="field-input" style="width:65px;" value="${i.minStock}" data-inv-field="${i.id}:minStock"></td>
                <td><input type="number" class="field-input" style="width:75px;" value="${i.costPerUnit}" data-inv-field="${i.id}:costPerUnit"></td>
                <td style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-primary btn-sm" data-save-inv="${i.id}">Save</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-inv="${i.id}">Del</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelector('#cfg-toggle-add-inv')?.addEventListener('click', () => el.querySelector('#cfg-add-inv-form').classList.toggle('hidden'));
  el.querySelector('#cfg-add-inv-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el.querySelector('#new-inv-name').value.trim();
    s.inventory.unshift({
      id: 'inv-' + Date.now(),
      name,
      category: el.querySelector('#new-inv-cat').value.trim() || 'General',
      stock: Number(el.querySelector('#new-inv-stock').value) || 0,
      unit: el.querySelector('#new-inv-unit').value.trim() || 'kg',
      minStock: Number(el.querySelector('#new-inv-min').value) || 5,
      costPerUnit: Number(el.querySelector('#new-inv-cost').value) || 50,
      supplierId: s.suppliers[0]?.id || '', expiry: null
    });
    store.logAudit(actorName, actorRole, 'ADD_INV', `Added inventory item ${name}`);
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Added "${name}" to inventory!`);
  });

  el.querySelectorAll('[data-save-inv]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-save-inv');
    const i = s.inventory.find(x => x.id === id);
    if (!i) return;
    i.name = el.querySelector(`[data-inv-field="${id}:name"]`).value.trim();
    i.category = el.querySelector(`[data-inv-field="${id}:category"]`).value.trim();
    i.stock = Number(el.querySelector(`[data-inv-field="${id}:stock"]`).value) || 0;
    i.minStock = Number(el.querySelector(`[data-inv-field="${id}:minStock"]`).value) || 0;
    i.costPerUnit = Number(el.querySelector(`[data-inv-field="${id}:costPerUnit"]`).value) || 0;
    store.save({ action: 'CONFIG_UPDATE' });
    notify(`Saved "${i.name}"!`);
  }));

  el.querySelectorAll('[data-del-inv]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-del-inv');
    s.inventory = s.inventory.filter(x => x.id !== id);
    store.save({ action: 'CONFIG_UPDATE' });
    notify('Inventory item removed.');
  }));
}
