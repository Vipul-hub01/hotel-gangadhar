/**
 * HOTEL GANGADHAR OS — CUSTOMER INTERFACE CONTROLLER (C1 – C8)
 */
import { store, todayStr, nowISO } from './store.js?v=3';
import { calculateStayQuote, calculateOrderTotals, computeFolioSummary, formatINR, getDishPricing } from './tariff-engine.js';
import { applyLanguage } from './i18n.js';
import { printBookingInvoice } from './invoice-printer.js';

const sessionId = 'cust-' + Math.random().toString(36).slice(2, 9);
let currentHold = null;
let holdInterval = null;
let selectedRoomTypeId = null;
let selectedRoomNo = null;
let cart = [];
let activeCategory = 'All';
let currentPortalBookingId = null;

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.innerHTML = `<span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

// =========================================================================
// INITIALIZATION
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initDates();
  initLanguageAndSound();
  renderAll();
  bindEvents();

  store.subscribe(() => {
    renderRoomAvailability();
    renderMenu();
    renderActiveOrdersTracker();
    if (currentPortalBookingId) renderGuestPortalBooking(currentPortalBookingId);
  });
});

function initDates() {
  const ci = document.getElementById('search-checkin');
  const co = document.getElementById('search-checkout');
  if (ci && co) {
    ci.value = todayStr(0);
    ci.min = todayStr(0);
    co.value = todayStr(1);
    co.min = todayStr(1);
  }
}

function initLanguageAndSound() {
  const savedLang = localStorage.getItem('hg_lang') || 'en';
  applyLanguage(savedLang);
  const langBtn = document.getElementById('lang-toggle-btn');
  if (langBtn) {
    langBtn.textContent = savedLang === 'en' ? 'EN / हिं' : 'हिं / EN';
    langBtn.addEventListener('click', () => {
      const next = (localStorage.getItem('hg_lang') || 'en') === 'en' ? 'hi' : 'en';
      applyLanguage(next);
      langBtn.textContent = next === 'en' ? 'EN / हिं' : 'हिं / EN';
      showToast(next === 'hi' ? 'भाषा हिंदी में बदल दी गई है' : 'Language switched to English');
    });
  }

  // Procedural Web Audio Mountain Wind
  const soundBtn = document.getElementById('sound-toggle-btn');
  let audioCtx = null, masterGain = null, isPlaying = false;
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      try {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          audioCtx = new AC();
          masterGain = audioCtx.createGain();
          masterGain.gain.value = 0.001;
          masterGain.connect(audioCtx.destination);
          const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < data.length; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + w * 0.03;
            b1 = 0.985 * b1 + w * 0.05;
            b2 = 0.950 * b2 + w * 0.08;
            data[i] = (b0 + b1 + b2) * 0.12;
          }
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const filter = audioCtx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 340;
          src.connect(filter);
          filter.connect(masterGain);
          src.start();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
        isPlaying = !isPlaying;
        masterGain.gain.setTargetAtTime(isPlaying ? 0.14 : 0.0001, audioCtx.currentTime, 0.3);
        soundBtn.classList.toggle('active', isPlaying);
        soundBtn.title = isPlaying ? 'Mute Mountain Wind' : 'Play Mountain Wind';
      } catch (e) {
        console.warn('Audio unavailable:', e);
      }
    });
  }
}

function renderAll() {
  const s = store.state;
  // C1 CMS Content
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el && val) el.textContent = val; };
  setTxt('cms-hero-eyebrow', s.cms.heroEyebrow);
  setTxt('cms-hero-title', s.cms.heroTitle);
  setTxt('cms-hero-subtitle', s.cms.heroSubtitle);
  setTxt('cms-promo-banner', s.cms.specialOfferBanner);
  setTxt('hotel-address-txt', s.settings.address);
  setTxt('hotel-phone-txt', s.settings.phone);

  renderRoomAvailability();
  renderMenuCategories();
  renderMenu();
  renderCart();
  renderActiveOrdersTracker();
  renderReviews();
}

// =========================================================================
// C2: REAL-TIME ROOM SEARCH & RESERVATION ENGINE
// =========================================================================
function getSearchParams() {
  return {
    checkIn: document.getElementById('search-checkin')?.value || todayStr(0),
    checkOut: document.getElementById('search-checkout')?.value || todayStr(1),
    adults: Number(document.getElementById('search-adults')?.value || 2),
    children: Number(document.getElementById('search-children')?.value || 0),
    numRooms: Number(document.getElementById('search-rooms')?.value || 1),
    roomTypeId: document.getElementById('search-category')?.value || 'all'
  };
}

function renderRoomAvailability() {
  store.pruneHolds();
  const params = getSearchParams();
  const container = document.getElementById('rooms-availability-grid');
  const statusBar = document.getElementById('availability-summary-bar');
  if (!container) return;

  const typesToShow = store.state.roomTypes.filter(t => params.roomTypeId === 'all' || t.id === params.roomTypeId);
  let totalAvailCount = 0;

  container.innerHTML = typesToShow.map(type => {
    const typeRooms = store.state.rooms.filter(r => r.typeId === type.id);
    const availRooms = store.getAvailableRooms(type.id, params.checkIn, params.checkOut);
    totalAvailCount += availRooms.length;

    const quote = calculateStayQuote(store.state, {
      roomTypeId: type.id,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      adults: params.adults,
      children: params.children,
      numRooms: 1
    });

    const badgeClass = availRooms.length > 0 ? 'badge-ok' : 'badge-danger';
    const badgeText = availRooms.length > 0 ? `${availRooms.length} of ${typeRooms.length} Available` : 'Sold Out for Dates';

    const roomButtons = typeRooms.map(r => {
      const isAvail = availRooms.some(ar => ar.roomNo === r.roomNo);
      const isSelected = selectedRoomNo === r.roomNo;
      return `<button type="button" class="room-no-btn ${isSelected ? 'selected' : ''}" 
        ${!isAvail ? 'disabled title="Unavailable / Occupied / Maintenance"' : ''}
        data-select-room="${r.roomNo}" data-type-id="${type.id}">
        Room ${r.roomNo}
      </button>`;
    }).join('');

    const viewTag = type.id === 'ac-luxury' ? 'Front River View • AC' : 'Valley Breeze • Non-AC';

    return `
      <div class="havenly-property-card">
        <div class="havenly-card-media">
          <img src="${type.image}" alt="${type.name}" loading="lazy">
          <span class="havenly-tag-badge">${viewTag}</span>
          <span class="havenly-status-badge ${availRooms.length > 0 ? 'badge-ok' : 'badge-danger'}">
            ${availRooms.length > 0 ? `🟢 ${availRooms.length} Available` : 'Sold Out'}
          </span>
        </div>
        <div class="havenly-card-content">
          <h3 class="havenly-card-title">${type.name}</h3>
          <div class="havenly-card-meta">
            <span>🛏️ ${type.bedType}</span>
            <span>👥 Max ${type.maxGuests} Guests</span>
            <span>📐 ${type.sizeSqFt} sq.ft</span>
          </div>
          <p class="havenly-card-desc">${type.description}</p>
          <div class="havenly-card-amenities">
            ${type.amenities.slice(0, 4).map(a => `<span class="havenly-amenity-chip">✓ ${a}</span>`).join('')}
          </div>

          <div class="havenly-card-room-picker">
            <span class="room-picker-label">Choose Room:</span>
            <div class="havenly-pill-chips">${roomButtons}</div>
          </div>

          <div class="havenly-card-footer">
            <div class="havenly-price-block">
              <span class="havenly-price-val">${formatINR(quote.perNightRate)}</span>
              <span class="havenly-price-unit">/ night (${formatINR(quote.grandTotal)} total)</span>
            </div>
            <button type="button" class="havenly-book-pill-btn"
              ${availRooms.length === 0 ? 'disabled' : ''}
              data-book-type="${type.id}">
              <span>${availRooms.length > 0 ? 'Reserve' : 'Sold Out'}</span>
              <span class="btn-arrow-circle">→</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (statusBar) {
    statusBar.innerHTML = `
      <div>
        <strong>Real-Time Inventory:</strong> ${totalAvailCount} room${totalAvailCount !== 1 ? 's' : ''} open from <strong>${params.checkIn}</strong> to <strong>${params.checkOut}</strong>
      </div>
      <div style="font-size:0.82rem;color:var(--text-muted);">
        Unified Tariff + ${store.state.settings.roomGstPct}% GST • No double bookings
      </div>
    `;
  }
}

function startBookingFlow(typeId, explicitRoomNo = null) {
  const params = getSearchParams();
  const avail = store.getAvailableRooms(typeId, params.checkIn, params.checkOut);
  if (avail.length === 0) {
    showToast('No rooms of this category are available for the selected dates.', 'danger');
    return;
  }

  const chosenRoom = explicitRoomNo && avail.some(r => r.roomNo === explicitRoomNo)
    ? explicitRoomNo
    : avail[0].roomNo;

  // Release any previous hold
  if (currentHold) {
    store.releaseHold(currentHold.id);
    currentHold = null;
  }

  currentHold = store.createHold(chosenRoom, params.checkIn, params.checkOut, sessionId);
  if (!currentHold) {
    showToast('Selected room was just reserved by someone else. Please pick another.', 'warn');
    renderRoomAvailability();
    return;
  }

  selectedRoomTypeId = typeId;
  selectedRoomNo = chosenRoom;

  const panel = document.getElementById('reservation-checkout-panel');
  if (panel) {
    panel.classList.remove('hidden');
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  startHoldCountdown();
  updateCheckoutSummary();
}

function startHoldCountdown() {
  if (holdInterval) clearInterval(holdInterval);
  const timerEl = document.getElementById('hold-countdown');
  holdInterval = setInterval(() => {
    if (!currentHold || !timerEl) return;
    const msLeft = new Date(currentHold.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      clearInterval(holdInterval);
      store.releaseHold(currentHold.id);
      currentHold = null;
      document.getElementById('reservation-checkout-panel')?.classList.add('hidden');
      showToast('Room hold expired and inventory was released.', 'warn');
      return;
    }
    const mins = Math.floor(msLeft / 60000);
    const secs = Math.floor((msLeft % 60000) / 1000);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, 1000);
}

function updateCheckoutSummary() {
  if (!selectedRoomTypeId) return;
  const params = getSearchParams();
  const breakfast = document.getElementById('extra-breakfast')?.checked || false;
  const extraBed = document.getElementById('extra-bed')?.checked || false;
  const earlyCheckIn = document.getElementById('extra-early')?.checked || false;
  const lateCheckOut = document.getElementById('extra-late')?.checked || false;
  const couponCode = document.getElementById('res-coupon')?.value || '';

  const quote = calculateStayQuote(store.state, {
    roomTypeId: selectedRoomTypeId,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults: params.adults,
    children: params.children,
    numRooms: 1,
    breakfast,
    extraBed,
    earlyCheckIn,
    lateCheckOut,
    couponCode
  });

  const box = document.getElementById('res-summary-box');
  if (!box) return;
  box.innerHTML = `
    <div class="summary-card-inner">
      <div class="summary-header">
        <span class="havenly-badge-pill" style="margin-bottom:6px;"><span class="pill-sparkle">✦</span> Guaranteed Tariff</span>
        <h3 class="summary-title">Reservation Summary</h3>
      </div>

      <div class="summary-pills-row">
        <div class="summary-info-pill">
          <span class="pill-icon">🛏️</span>
          <div>
            <div class="pill-label">Selected Sanctuary</div>
            <div class="pill-val">Room ${selectedRoomNo} • ${quote.roomType.name}</div>
          </div>
        </div>
        <div class="summary-info-pill">
          <span class="pill-icon">📅</span>
          <div>
            <div class="pill-label">Duration of Stay</div>
            <div class="pill-val">${params.checkIn} → ${params.checkOut} (${quote.nights} Night${quote.nights > 1 ? 's' : ''})</div>
          </div>
        </div>
      </div>

      <div class="summary-breakdown-table">
        <div class="sum-row">
          <span>Base Room Rate (${quote.nights}N):</span>
          <strong>${formatINR(quote.roomBaseTotal)}</strong>
        </div>
        ${quote.extrasSubtotal > 0 ? `
          <div class="sum-row">
            <span>Selected Extras & Add-ons:</span>
            <strong>+${formatINR(quote.extrasSubtotal)}</strong>
          </div>
        ` : ''}
        ${quote.discount > 0 ? `
          <div class="sum-row discount-row">
            <span>Special Discount ${quote.appliedCoupon ? `(${quote.appliedCoupon.code})` : '(Long Stay)'}:</span>
            <strong>-${formatINR(quote.discount)}</strong>
          </div>
        ` : ''}
        <div class="sum-row">
          <span>Statutory GST (${store.state.settings.roomGstPct}%):</span>
          <span>${formatINR(quote.tax)}</span>
        </div>
      </div>

      <div class="summary-total-pod">
        <div class="total-pod-top">
          <span class="total-pod-label">TOTAL RESERVATION VALUE</span>
          <span class="total-pod-amount">${formatINR(quote.grandTotal)}</span>
        </div>
        <div class="total-pod-sub">Includes all taxes, room charges & selected add-ons</div>
      </div>

      <div class="summary-payment-splits">
        <div class="split-col">
          <div class="split-label">⚡ Advance Deposit (${store.state.settings.advanceDepositPct}%)</div>
          <div class="split-val">${formatINR(quote.advanceDeposit)}</div>
          <div class="split-note">Locks room instantly</div>
        </div>
        <div class="split-divider"></div>
        <div class="split-col">
          <div class="split-label">🛎️ Balance at Check-In</div>
          <div class="split-val">${formatINR(quote.balanceAtHotel)}</div>
          <div class="split-note">Pay via UPI / Card</div>
        </div>
      </div>
      
      <div class="summary-trust-badge">
        <span>🔒 256-Bit SSL Encrypted • Instant WhatsApp Confirmation</span>
      </div>
    </div>
  `;
}

function confirmReservation(e) {
  e.preventDefault();
  if (!selectedRoomTypeId || !selectedRoomNo) return;

  const params = getSearchParams();
  const guestName = document.getElementById('res-name').value.trim();
  const mobile = document.getElementById('res-mobile').value.trim();
  const email = document.getElementById('res-email').value.trim();
  const arrivalTime = document.getElementById('res-arrival').value;
  const paymentMode = document.getElementById('res-payment-mode').value;
  const couponCode = document.getElementById('res-coupon').value.trim().toUpperCase();

  if (!guestName || mobile.length < 10) {
    showToast('Please enter a valid full name and 10-digit mobile number.', 'danger');
    return;
  }

  // Release hold first, then verify availability atomically
  if (currentHold) {
    store.state.holds = store.state.holds.filter(h => h.id !== currentHold.id);
    currentHold = null;
  }
  if (!store.isRoomAvailable(selectedRoomNo, params.checkIn, params.checkOut)) {
    showToast('Sorry, this room was just booked. Please select another room.', 'danger');
    renderRoomAvailability();
    return;
  }

  const breakfast = document.getElementById('extra-breakfast')?.checked || false;
  const extraBed = document.getElementById('extra-bed')?.checked || false;
  const earlyCheckIn = document.getElementById('extra-early')?.checked || false;
  const lateCheckOut = document.getElementById('extra-late')?.checked || false;

  const quote = calculateStayQuote(store.state, {
    roomTypeId: selectedRoomTypeId,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults: params.adults,
    children: params.children,
    numRooms: 1,
    breakfast,
    extraBed,
    earlyCheckIn,
    lateCheckOut,
    couponCode
  });

  store.state.meta.bookingCounter += 1;
  const bookingId = `HG-${store.state.meta.bookingCounter}`;
  const isPaidNow = paymentMode === 'UPI' || paymentMode === 'Online Gateway';
  const paidAmount = isPaidNow ? quote.advanceDeposit : 0;

  const folio = [
    { id: 'f-' + Date.now() + '-1', date: todayStr(0), type: 'Room', desc: `${quote.roomType.name} (${selectedRoomNo}) × ${quote.nights}N`, amount: quote.roomBaseTotal, paid: false }
  ];
  if (quote.extrasSubtotal > 0) {
    folio.push({ id: 'f-' + Date.now() + '-2', date: todayStr(0), type: 'Extras', desc: 'Breakfast / Bedding / Timing Add-ons', amount: quote.extrasSubtotal, paid: false });
  }
  if (quote.discount > 0) {
    folio.push({ id: 'f-' + Date.now() + '-3', date: todayStr(0), type: 'Discount', desc: `Promo / Long-Stay Discount`, amount: -quote.discount, paid: false });
  }
  folio.push({ id: 'f-' + Date.now() + '-4', date: todayStr(0), type: 'Tax', desc: `GST`, amount: quote.tax, paid: false });
  if (paidAmount > 0) {
    folio.push({ id: 'f-' + Date.now() + '-5', date: todayStr(0), type: 'Payment', desc: `Advance Deposit (${paymentMode})`, amount: -paidAmount, paid: true });
  }

  const newBooking = {
    id: bookingId,
    roomNo: selectedRoomNo,
    roomTypeId: selectedRoomTypeId,
    guestName,
    mobile,
    email,
    adults: params.adults,
    children: params.children,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    nights: quote.nights,
    source: 'Direct Website',
    status: isPaidNow ? 'Confirmed' : 'Pending',
    arrivalTime,
    extras: { breakfast, extraBed, earlyCheckIn, lateCheckOut },
    pricing: {
      roomSubtotal: quote.roomBaseTotal,
      extrasSubtotal: quote.extrasSubtotal,
      discount: quote.discount,
      tax: quote.tax,
      grandTotal: quote.grandTotal
    },
    paidAmount,
    paymentMethod: paymentMode,
    couponCode,
    notes: 'Direct online reservation',
    registration: { completed: false },
    folio,
    createdAt: nowISO()
  };

  store.state.bookings.unshift(newBooking);
  if (params.checkIn === todayStr(0)) {
    const rm = store.state.rooms.find(r => r.roomNo === selectedRoomNo);
    if (rm && rm.status === 'Available') rm.status = 'Reserved';
  }
  store.pushNotification('Reception', `New Booking ${bookingId}: ${guestName} (Room ${selectedRoomNo}, ${params.checkIn})`);
  store.logAudit(guestName, 'Customer', 'NEW_BOOKING', `Booked Room ${selectedRoomNo} (${bookingId}) via ${paymentMode}`);
  store.save({ action: 'NEW_BOOKING', bookingId });

  if (holdInterval) clearInterval(holdInterval);
  document.getElementById('reservation-checkout-panel')?.classList.add('hidden');
  showConfirmationModal(newBooking);
  showToast(`Booking ${bookingId} created! Reception notified.`, 'info');
}

function showConfirmationModal(b) {
  const modal = document.getElementById('booking-confirm-modal');
  const body = document.getElementById('booking-confirm-body');
  if (!modal || !body) return;
  const waText = encodeURIComponent(`Hi Hotel Gangadhar! My Booking ID is ${b.id} for Room ${b.roomNo} (${b.checkIn} to ${b.checkOut}). Guest: ${b.guestName}. Total: ${formatINR(b.pricing.grandTotal)}.`);
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <span class="badge badge-ok">Booking ${b.status}</span>
      <strong>ID: ${b.id}</strong>
    </div>
    <h3 style="margin-bottom:6px;">Thank you, ${b.guestName}!</h3>
    <p style="font-size:0.9rem;color:var(--text-muted);margin-bottom:16px;">Your reservation at Hotel Gangadhar, Tadoli, Chamba is recorded in our live front-desk system.</p>
    <div class="summary-box" style="margin-bottom:16px;">
      <div class="sum-line"><span>Assigned Room</span><strong>Room ${b.roomNo}</strong></div>
      <div class="sum-line"><span>Check-In / Out</span><span>${b.checkIn} (${store.state.settings.checkInTime}) → ${b.checkOut} (${store.state.settings.checkOutTime})</span></div>
      <div class="sum-line"><span>Grand Total</span><strong>${formatINR(b.pricing.grandTotal)}</strong></div>
      <div class="sum-line"><span>Paid Advance</span><span>${formatINR(b.paidAmount)}</span></div>
      <div class="sum-line"><span>Balance Due</span><strong>${formatINR(b.pricing.grandTotal - b.paidAmount)}</strong></div>
    </div>
    <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:16px;"><strong>Cancellation Policy:</strong> ${store.state.settings.cancellationPolicy}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <button type="button" class="btn btn-primary" id="conf-print-receipt-btn">🖨️ Print Receipt (A4 / Thermal)</button>
      <a href="https://wa.me/${store.state.settings.whatsapp}?text=${waText}" target="_blank" class="btn btn-gold">💬 Send on WhatsApp</a>
      <button type="button" class="btn btn-outline" id="goto-checkin-from-confirm">🪪 Complete Digital Check-In</button>
    </div>
  `;
  modal.classList.remove('hidden');
  document.getElementById('conf-print-receipt-btn')?.addEventListener('click', () => printBookingInvoice(b.id));
  document.getElementById('goto-checkin-from-confirm')?.addEventListener('click', () => {
    modal.classList.add('hidden');
    document.getElementById('portal-lookup-input').value = b.id;
    renderGuestPortalBooking(b.id);
    document.getElementById('my-bookings').scrollIntoView({ behavior: 'smooth' });
  });
}

// =========================================================================
// C3, C4, C7: GUEST BOOKING PORTAL, DIGITAL CHECK-IN & CHECKOUT FOLIO
// =========================================================================
function renderGuestPortalBooking(query) {
  const clean = (query || '').trim().toLowerCase();
  const out = document.getElementById('guest-portal-result');
  if (!out) return;
  if (!clean) {
    out.innerHTML = `<p style="color:var(--text-muted);">Enter your Booking ID (e.g. <code>HG-1001</code>) or 10-digit mobile number (e.g. <code>9816012345</code>) to manage your stay.</p>`;
    return;
  }

  const booking = store.state.bookings.find(b =>
    b.id.toLowerCase() === clean || b.mobile.toLowerCase() === clean
  );

  if (!booking) {
    out.innerHTML = `<div class="badge badge-danger">No reservation found matching "${query}".</div>`;
    return;
  }

  currentPortalBookingId = booking.id;
  const steps = ['Pending', 'Confirmed', 'CheckedIn', 'CheckedOut'];
  const curIdx = steps.indexOf(booking.status);
  const folioSum = computeFolioSummary(booking);
  const room = store.state.rooms.find(r => r.roomNo === booking.roomNo);

  out.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px;">
      <div>
        <h3 style="margin-bottom:2px;">${booking.guestName} • <span style="color:var(--gold-dark);">${booking.id}</span></h3>
        <div style="font-size:0.85rem;color:var(--text-muted);">Room ${booking.roomNo} • ${booking.checkIn} to ${booking.checkOut} (${booking.nights} Nights) • Source: ${booking.source}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${booking.status === 'CheckedIn' ? `<a href="room-portal.html?room=${booking.roomNo}&token=${room?.qrToken || ''}" class="btn btn-gold btn-sm">📱 Open Room ${booking.roomNo} QR Portal</a>` : ''}
        <button type="button" class="btn btn-outline btn-sm" data-cust-print="${booking.id}">📄 Print Folio (A4 / Thermal)</button>
      </div>
    </div>

    <div class="status-stepper">
      ${steps.map((st, idx) => {
        const cls = booking.status === 'Cancelled' ? '' : idx < curIdx ? 'done' : idx === curIdx ? 'active' : '';
        return `<span class="step-node ${cls}">${st}</span>`;
      }).join(' → ')}
      ${booking.status === 'Cancelled' ? `<span class="badge badge-danger">Cancelled</span>` : ''}
    </div>

    <div class="res-grid" style="margin-top:20px;">
      <div>
        <h4 style="margin-bottom:10px;">Digital Check-In / Guest Registration (C4)</h4>
        ${booking.registration?.completed ? `
          <div class="badge badge-ok" style="margin-bottom:10px;">✓ Registration Completed (${booking.registration.idType}: ${booking.registration.idNumber})</div>
          <p style="font-size:0.85rem;color:var(--text-muted);">Vehicle: ${booking.registration.vehicleNo || 'None'} • Nationality: ${booking.registration.nationality}</p>
        ` : `
          <form id="digital-checkin-form" style="display:grid;gap:10px;">
            <div class="form-grid-2">
              <div class="field-group"><label>ID Type</label>
                <select id="dci-idtype" class="field-input"><option>Aadhaar Card</option><option>Passport</option><option>Driving License</option><option>Voter ID</option></select>
              </div>
              <div class="field-group"><label>ID Number</label><input id="dci-idnum" class="field-input" placeholder="Last 4 digits or ID no." required></div>
            </div>
            <div class="form-grid-2">
              <div class="field-group"><label>Nationality</label><input id="dci-nat" class="field-input" value="Indian" required></div>
              <div class="field-group"><label>Vehicle Reg. No.</label><input id="dci-veh" class="field-input" placeholder="e.g. HP-01-C-1234"></div>
            </div>
            <div class="field-group"><label>Home Address</label><input id="dci-addr" class="field-input" placeholder="City, State" required></div>
            <label style="font-size:0.82rem;display:flex;gap:8px;align-items:center;">
              <input type="checkbox" id="dci-consent" required> I agree to Hotel Gangadhar policies & ID verification.
            </label>
            <button type="submit" class="btn btn-primary btn-sm">Submit Pre-Arrival Registration</button>
          </form>
        `}

        <div style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap;">
          ${['Pending', 'Confirmed'].includes(booking.status) ? `
            <button type="button" class="btn btn-outline btn-sm" id="btn-req-extend">Request +1 Night Extension</button>
            <button type="button" class="btn btn-danger btn-sm" id="btn-cancel-booking">Cancel Booking</button>
          ` : ''}
        </div>
      </div>

      <div class="summary-box">
        <h4 style="margin-bottom:10px;">Consolidated Guest Folio (C7)</h4>
        <div style="max-height:200px;overflow-y:auto;margin-bottom:10px;">
          ${booking.folio.map(f => `
            <div class="sum-line" style="font-size:0.82rem;border-bottom:1px dashed var(--border);">
              <span>${f.desc}</span>
              <strong style="color:${f.amount < 0 ? 'var(--ok)' : 'inherit'};">${f.amount < 0 ? '-' : ''}${formatINR(Math.abs(f.amount))}</strong>
            </div>
          `).join('')}
        </div>
        <div class="sum-line"><span>Total Charges</span><span>${formatINR(folioSum.charges)}</span></div>
        <div class="sum-line"><span>Payments Received</span><span style="color:var(--ok);">-${formatINR(folioSum.payments)}</span></div>
        <div class="sum-line total"><span>Balance Due</span><span>${formatINR(folioSum.balanceDue)}</span></div>
        ${booking.status === 'CheckedIn' && folioSum.balanceDue > 0 ? `
          <button type="button" class="btn btn-gold btn-sm" style="width:100%;margin-top:10px;" id="btn-pay-balance-upi">Pay Balance (${formatINR(folioSum.balanceDue)}) via UPI</button>
        ` : ''}
        ${booking.status === 'CheckedIn' ? `
          <button type="button" class="btn btn-outline btn-sm" style="width:100%;margin-top:8px;" id="btn-req-checkout">Request Express Checkout</button>
        ` : ''}
      </div>
    </div>
  `;

  // Bind dynamic form/buttons inside portal
  document.getElementById('digital-checkin-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    booking.registration = {
      completed: true,
      idType: document.getElementById('dci-idtype').value,
      idNumber: document.getElementById('dci-idnum').value.trim(),
      nationality: document.getElementById('dci-nat').value.trim(),
      vehicleNo: document.getElementById('dci-veh').value.trim(),
      address: document.getElementById('dci-addr').value.trim(),
      consent: true,
      verifiedBy: 'Pending Staff Check'
    };
    store.pushNotification('Reception', `Digital Check-In submitted by ${booking.guestName} (${booking.id})`);
    store.logAudit(booking.guestName, 'Customer', 'DIGITAL_CHECKIN', `Submitted ID & vehicle info for ${booking.id}`);
    store.save({ action: 'DIGITAL_CHECKIN' });
    showToast('Digital Check-In submitted! Reception has your registration.');
    renderGuestPortalBooking(booking.id);
  });

  document.getElementById('btn-cancel-booking')?.addEventListener('click', () => {
    if (!confirm(`Cancel reservation ${booking.id}?`)) return;
    booking.status = 'Cancelled';
    const rm = store.state.rooms.find(r => r.roomNo === booking.roomNo);
    if (rm && rm.status === 'Reserved') rm.status = 'Available';
    store.pushNotification('Reception', `Booking ${booking.id} was cancelled by guest.`);
    store.logAudit(booking.guestName, 'Customer', 'CANCEL_BOOKING', `Cancelled ${booking.id}`);
    store.save({ action: 'CANCEL_BOOKING' });
    showToast(`Booking ${booking.id} cancelled.`, 'warn');
  });

  document.getElementById('btn-req-extend')?.addEventListener('click', () => {
    store.pushNotification('Reception', `${booking.guestName} (${booking.id}) requested a +1 night stay extension.`);
    store.save({ action: 'EXTEND_REQUEST' });
    showToast('Stay extension request sent to Reception!');
  });

  document.getElementById('btn-pay-balance-upi')?.addEventListener('click', () => {
    const due = computeFolioSummary(booking).balanceDue;
    booking.folio.push({ id: 'f-' + Date.now(), date: todayStr(0), type: 'Payment', desc: 'Online UPI Folio Settlement', amount: -due, paid: true });
    booking.paidAmount += due;
    store.pushNotification('Reception', `UPI Payment of ${formatINR(due)} received for ${booking.id}`);
    store.logAudit(booking.guestName, 'Customer', 'FOLIO_PAYMENT', `Paid ${formatINR(due)} via UPI for ${booking.id}`);
    store.save({ action: 'FOLIO_PAYMENT' });
    showToast(`Payment of ${formatINR(due)} recorded!`);
  });

  document.getElementById('btn-req-checkout')?.addEventListener('click', () => {
    const due = computeFolioSummary(booking).balanceDue;
    if (due > 0) {
      showToast(`Please settle remaining balance of ${formatINR(due)} or pay at Reception to finalize checkout.`, 'warn');
      return;
    }
    store.pushNotification('Reception', `Guest ${booking.guestName} (Room ${booking.roomNo}) requested Express Checkout.`);
    store.save({ action: 'CHECKOUT_REQUEST' });
    showToast('Express Checkout request sent to Reception!');
  });

  out.querySelector('[data-cust-print]')?.addEventListener('click', () => {
    printBookingInvoice(booking.id);
  });
}

// =========================================================================
// C6: RESTAURANT & FOOD ORDERING
// =========================================================================
function renderMenuCategories() {
  const container = document.getElementById('menu-cat-tabs');
  if (!container) return;
  const cats = ['All', ...store.state.menuCategories];
  container.innerHTML = cats.map(c =>
    `<button type="button" class="cat-tab ${activeCategory === c ? 'active' : ''}" data-menu-cat="${c}">${c}</button>`
  ).join('');
}

function renderMenu() {
  const grid = document.getElementById('restaurant-menu-grid');
  if (!grid) return;
  const vegOnly = document.getElementById('filter-veg-only')?.checked || false;
  const items = store.state.menuItems.filter(item => {
    if (!item.available) return false; // Immediately hidden if disabled by owner/kitchen
    if (activeCategory !== 'All' && item.category !== activeCategory) return false;
    if (vegOnly && !item.veg) return false;
    return true;
  });

  grid.innerHTML = items.map(item => {
    const p = getDishPricing(item, 0);
    const portionSelector = p.hasVariants
      ? `<select class="field-input" data-dish-portion="${item.id}" style="width:100%;padding:6px 8px;font-size:0.8rem;margin-top:6px;">
          ${item.variants.map((v, idx) => {
            const vp = getDishPricing(item, idx);
            return `<option value="${idx}">${v.label} — ${formatINR(vp.finalPrice)}</option>`;
          }).join('')}
        </select>`
      : `<div style="font-size:0.75rem;color:var(--forest);font-weight:500;">Portion: ${item.portion}</div>`;

    return `
      <div class="dish-card">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
            <span style="display:flex;align-items:center;gap:6px;font-size:0.75rem;color:var(--text-muted);">
              <span class="veg-dot ${item.veg ? '' : 'nonveg'}"></span>
              ${item.category}
            </span>
            <div style="display:flex;gap:4px;align-items:center;">
              ${item.badge ? `<span class="badge badge-gold">${item.badge}</span>` : ''}
              ${p.discountPct > 0 ? `<span class="badge badge-warn">${p.discountPct}% OFF</span>` : ''}
            </div>
          </div>
          <h4 style="margin-bottom:4px;font-size:1.05rem;">${item.name}</h4>
          <p style="font-size:0.8rem;color:var(--text-muted);margin:0 0 8px;">${item.description || ''}</p>
          ${portionSelector}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:8px;border-top:1px solid var(--border);">
          <div>
            ${p.discountPct > 0 ? `<small style="text-decoration:line-through;color:var(--text-muted);margin-right:4px;">${formatINR(p.basePrice)}</small>` : ''}
            <strong style="font-size:1.05rem;color:var(--forest);" data-dish-price-display="${item.id}">${formatINR(p.finalPrice)}</strong>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-add-dish="${item.id}">+ Add</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderCart() {
  const list = document.getElementById('food-cart-items');
  const totalsEl = document.getElementById('food-cart-totals');
  if (!list || !totalsEl) return;

  if (cart.length === 0) {
    list.innerHTML = `
      <div class="empty-plate-state">
        <div class="empty-plate-icon">🍽️</div>
        <div class="empty-plate-title">Your plate is empty</div>
        <div class="empty-plate-hint">Select fresh Pahadi & North Indian dishes from the menu to build your feast.</div>
      </div>
    `;
    totalsEl.innerHTML = '';
    return;
  }

  list.innerHTML = cart.map((c, idx) => `
    <div class="cart-item-row">
      <div class="cart-item-info">
        <div class="cart-item-name">${c.name}</div>
        <div class="cart-item-price">${formatINR(c.price)} each</div>
      </div>
      <div class="cart-qty-control">
        <button type="button" class="qty-btn" data-cart-dec="${idx}" title="Decrease quantity">−</button>
        <span class="qty-count">${c.qty}</span>
        <button type="button" class="qty-btn" data-cart-inc="${idx}" title="Increase quantity">+</button>
      </div>
    </div>
  `).join('');

  const totals = calculateOrderTotals(store.state, cart);
  totalsEl.innerHTML = `
    <div class="sum-line"><span>Subtotal (${cart.reduce((s, c) => s + c.qty, 0)} items)</span><span>${formatINR(totals.subtotal)}</span></div>
    <div class="sum-line"><span>Restaurant GST (${store.state.settings.restaurantGstPct}%)</span><span>${formatINR(totals.tax)}</span></div>
    <div class="sum-line total"><span>Total Payable</span><span>${formatINR(totals.total)}</span></div>
  `;
}

function placeFoodOrder(e) {
  e.preventDefault();
  if (cart.length === 0) {
    showToast('Please add at least one dish to place an order.', 'warn');
    return;
  }

  const mode = document.getElementById('order-mode').value;
  const targetVal = document.getElementById('order-target').value.trim();
  const notes = document.getElementById('order-notes').value.trim();
  const totals = calculateOrderTotals(store.state, cart);

  let roomNo = null, bookingId = null, tableId = null, customerName = 'Guest';

  if (mode === 'Room Service') {
    const activeBooking = store.state.bookings.find(b => b.roomNo === targetVal && b.status === 'CheckedIn');
    if (!activeBooking) {
      showToast(`Room ${targetVal || '?'} does not have an active Checked-In guest. Try Dine-In or Takeaway.`, 'danger');
      return;
    }
    roomNo = activeBooking.roomNo;
    bookingId = activeBooking.id;
    customerName = activeBooking.guestName;
  } else if (mode === 'Dine-In') {
    tableId = targetVal || 'T1';
    const tbl = store.state.tables.find(t => t.id === tableId);
    if (tbl) tbl.status = 'Ordered';
  }

  store.state.meta.kotCounter += 1;
  const kotNo = store.state.meta.kotCounter;
  const orderId = `ORD-${kotNo}`;

  const newOrder = {
    id: orderId,
    kotNo,
    mode,
    tableId,
    roomNo,
    bookingId,
    customerName,
    items: cart.map(c => ({ itemId: c.itemId, name: c.name, qty: c.qty, price: c.price, notes, ready: false })),
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    status: 'New',
    paymentStatus: mode === 'Room Service' ? 'Room Bill' : 'Pending',
    paymentMethod: mode === 'Room Service' ? 'Room Folio' : null,
    inventoryDeducted: false,
    createdAt: nowISO()
  };

  store.state.orders.unshift(newOrder);

  // If Room Service, automatically post to the guest's unified folio
  if (mode === 'Room Service' && bookingId) {
    const b = store.state.bookings.find(x => x.id === bookingId);
    if (b) {
      b.folio.push({
        id: 'f-' + Date.now(),
        date: todayStr(0),
        type: 'Room Service',
        desc: `Restaurant KOT #${kotNo} (${cart.map(c => `${c.qty}× ${c.name}`).join(', ')})`,
        amount: totals.total,
        paid: false
      });
    }
  }

  store.pushNotification('Kitchen', `NEW KOT #${kotNo} (${mode}${roomNo ? ' Room ' + roomNo : ''}${tableId ? ' ' + tableId : ''})`);
  store.logAudit(customerName, 'Customer', 'FOOD_ORDER', `Placed ${orderId} (KOT #${kotNo}) • ${formatINR(totals.total)}`);
  store.save({ action: 'NEW_FOOD_ORDER', orderId });

  cart = [];
  document.getElementById('order-notes').value = '';
  renderCart();
  renderActiveOrdersTracker();
  showToast(`Order #${kotNo} sent to Kitchen Display!`, 'info');
}

function renderActiveOrdersTracker() {
  const el = document.getElementById('live-orders-tracker');
  if (!el) return;
  const recent = store.state.orders.slice(0, 4);
  if (recent.length === 0) {
    el.innerHTML = `<div class="tracker-empty">No active kitchen orders right now.</div>`;
    return;
  }
  el.innerHTML = recent.map(o => {
    const isDone = o.status === 'Ready' || o.status === 'Completed';
    const isPrep = o.status === 'Preparing';
    const cls = isDone ? 'badge-ok' : isPrep ? 'badge-warn' : 'badge-info';
    const icon = isDone ? '✓' : isPrep ? '🍲' : '🔔';
    return `
      <div class="tracker-order-card">
        <div class="tracker-meta">
          <span class="tracker-kot-id">KOT #${o.kotNo}</span>
          <span class="tracker-target">${o.mode}${o.roomNo ? ' • Rm ' + o.roomNo : ''}${o.tableId ? ' • ' + o.tableId : ''}</span>
        </div>
        <span class="badge ${cls} tracker-status-pill">${icon} ${o.status}</span>
      </div>
    `;
  }).join('');
}

// =========================================================================
// REVIEWS & EVENTS
// =========================================================================
function renderReviews() {
  const grid = document.getElementById('reviews-grid');
  if (!grid) return;
  grid.innerHTML = store.state.feedback.map(f => `
    <div class="havenly-testimonial-card">
      <div class="testi-quote-mark">“</div>
      <p class="testi-quote-text">"${f.comment}"</p>
      <div class="testi-author-row">
        <div class="testi-author-avatar">${f.guestName.charAt(0)}</div>
        <div class="testi-author-meta">
          <div class="testi-author-name">${f.guestName}</div>
          <div class="testi-author-source">${f.source || 'Verified Guest'}</div>
        </div>
        <div class="testi-author-stars">${'★'.repeat(f.rating)}</div>
      </div>
    </div>
  `).join('');
}

function bindEvents() {
  document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => {
    document.getElementById('main-nav')?.classList.toggle('open');
  });

  document.getElementById('room-slider-prev')?.addEventListener('click', () => {
    document.getElementById('rooms-availability-grid')?.scrollBy({ left: -380, behavior: 'smooth' });
  });
  document.getElementById('room-slider-next')?.addEventListener('click', () => {
    document.getElementById('rooms-availability-grid')?.scrollBy({ left: 380, behavior: 'smooth' });
  });

  document.getElementById('hero-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    renderRoomAvailability();
    document.getElementById('rooms-booking')?.scrollIntoView({ behavior: 'smooth' });
  });

  ['search-checkin', 'search-checkout', 'search-adults', 'search-children', 'search-category'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      renderRoomAvailability();
      updateCheckoutSummary();
    });
  });

  document.getElementById('rooms-availability-grid')?.addEventListener('click', (e) => {
    const roomBtn = e.target.closest('[data-select-room]');
    if (roomBtn) {
      selectedRoomNo = roomBtn.getAttribute('data-select-room');
      const tId = roomBtn.getAttribute('data-type-id');
      renderRoomAvailability();
      startBookingFlow(tId, selectedRoomNo);
      return;
    }
    const bookBtn = e.target.closest('[data-book-type]');
    if (bookBtn) {
      const tId = bookBtn.getAttribute('data-book-type');
      startBookingFlow(tId, selectedRoomNo);
    }
  });

  ['extra-breakfast', 'extra-bed', 'extra-early', 'extra-late'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', () => {
        el.closest('.extra-check-card')?.classList.toggle('checked', el.checked);
        updateCheckoutSummary();
      });
    }
  });

  document.getElementById('res-coupon')?.addEventListener('input', updateCheckoutSummary);

  document.getElementById('reservation-confirm-form')?.addEventListener('submit', confirmReservation);

  document.getElementById('cancel-hold-btn')?.addEventListener('click', () => {
    if (currentHold) {
      store.releaseHold(currentHold.id);
      currentHold = null;
    }
    if (holdInterval) clearInterval(holdInterval);
    document.getElementById('reservation-checkout-panel')?.classList.add('hidden');
  });

  document.getElementById('portal-lookup-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    renderGuestPortalBooking(document.getElementById('portal-lookup-input').value);
  });

  document.getElementById('menu-cat-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-menu-cat]');
    if (!btn) return;
    activeCategory = btn.getAttribute('data-menu-cat');
    renderMenuCategories();
    renderMenu();
  });

  document.getElementById('filter-veg-only')?.addEventListener('change', renderMenu);

  document.getElementById('restaurant-menu-grid')?.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-dish-portion]');
    if (!sel) return;
    const itemId = sel.getAttribute('data-dish-portion');
    const item = store.state.menuItems.find(m => m.id === itemId);
    const disp = document.querySelector(`[data-dish-price-display="${itemId}"]`);
    if (item && disp) {
      disp.textContent = formatINR(getDishPricing(item, Number(sel.value)).finalPrice);
    }
  });

  document.getElementById('restaurant-menu-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add-dish]');
    if (!btn) return;
    const itemId = btn.getAttribute('data-add-dish');
    const item = store.state.menuItems.find(m => m.id === itemId);
    if (!item) return;
    const sel = document.querySelector(`[data-dish-portion="${itemId}"]`);
    const pIdx = sel ? Number(sel.value) : 0;
    const p = getDishPricing(item, pIdx);
    const cartName = p.hasVariants ? `${item.name} (${p.portionLabel})` : item.name;
    const existing = cart.find(c => c.itemId === itemId && c.name === cartName);
    if (existing) existing.qty += 1;
    else cart.push({ itemId: item.id, name: cartName, price: p.finalPrice, qty: 1 });
    renderCart();
  });

  document.getElementById('food-cart-items')?.addEventListener('click', (e) => {
    const inc = e.target.closest('[data-cart-inc]');
    const dec = e.target.closest('[data-cart-dec]');
    if (inc) {
      cart[Number(inc.getAttribute('data-cart-inc'))].qty += 1;
      renderCart();
    } else if (dec) {
      const i = Number(dec.getAttribute('data-cart-dec'));
      cart[i].qty -= 1;
      if (cart[i].qty <= 0) cart.splice(i, 1);
      renderCart();
    }
  });

  document.getElementById('food-order-form')?.addEventListener('submit', placeFoodOrder);

  document.querySelector('.order-mode-pill-group')?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-set-mode]');
    if (!pill) return;
    const mode = pill.getAttribute('data-set-mode');
    document.querySelectorAll('.mode-pill-btn').forEach(b => b.classList.toggle('active', b === pill));
    const sel = document.getElementById('order-mode');
    if (sel) sel.value = mode;
    const lbl = document.getElementById('order-target-label');
    const inp = document.getElementById('order-target');
    if (mode === 'Room Service') {
      if (lbl) lbl.textContent = 'Room No. (for Room Bill)';
      if (inp) { inp.placeholder = 'e.g. 301'; if (!inp.value || inp.value.startsWith('T')) inp.value = '301'; }
    } else if (mode === 'Dine-In') {
      if (lbl) lbl.textContent = 'Dine-In Table ID';
      if (inp) { inp.placeholder = 'e.g. T1 or T2'; if (!inp.value || !inp.value.startsWith('T')) inp.value = 'T1'; }
    } else {
      if (lbl) lbl.textContent = 'Customer Name / Mobile (for Pickup)';
      if (inp) { inp.placeholder = 'e.g. Rahul Sharma / 98XXXXXXXX'; }
    }
  });

  // C8: Travel Enquiry -> Staff Service Desk
  document.getElementById('travel-enquiry-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const dest = document.getElementById('travel-dest').value;
    const roomOrPhone = document.getElementById('travel-contact').value.trim();
    const notes = document.getElementById('travel-notes').value.trim();
    store.state.serviceRequests.unshift({
      id: 'SR-' + Date.now(),
      roomNo: roomOrPhone || 'Web',
      category: 'Travel Desk',
      department: 'Reception',
      title: `Taxi / Tour: ${dest}`,
      priority: 'Normal',
      status: 'New',
      assignedTo: 'Priya (Reception)',
      slaMinutes: 30,
      notes,
      createdAt: nowISO()
    });
    store.pushNotification('Reception', `New Travel Inquiry: ${dest} (${roomOrPhone})`);
    store.save({ action: 'TRAVEL_INQUIRY' });
    e.target.reset();
    showToast('Travel & Taxi request sent to Reception Desk!');
  });

  // Modal close buttons
  document.getElementById('close-confirm-modal')?.addEventListener('click', () => {
    document.getElementById('booking-confirm-modal')?.classList.add('hidden');
  });
}
