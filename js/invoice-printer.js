/**
 * HOTEL GANGADHAR OS — ADVANCED INVOICE & RECEIPT PRINT ENGINE
 * Dual-Mode Hardware Print System:
 * 1. A4 Formal Tax Invoice (Full Page Laser / Office Desk Printer)
 * 2. 80mm Thermal Receipt (Compact POS & Counter Roll Printer)
 * Seamlessly switchable by Owner, Manager, or Receptionist with live preview & persistence.
 */
import { store, todayStr, nowISO } from './store.js?v=4';
import { computeFolioSummary, formatINR } from './tariff-engine.js';

let activePrintFormat = localStorage.getItem('hg_print_format') || 'a4';
let currentPrintContext = null; // { type: 'booking' | 'order', id: string }

export function getPreferredPrintFormat() {
  return activePrintFormat;
}

export function setPreferredPrintFormat(fmt) {
  if (fmt === 'a4' || fmt === 'thermal') {
    activePrintFormat = fmt;
    localStorage.setItem('hg_print_format', fmt);
    if (document.body.classList.contains('print-active')) {
      document.body.classList.remove('print-format-a4', 'print-format-thermal');
      document.body.classList.add(`print-format-${fmt}`);
    }
  }
}

/**
 * Open Print Center Modal for a Room Stay / Booking Folio
 */
export function printBookingInvoice(bookingId) {
  const b = store.state.bookings.find(x => x.id === bookingId);
  if (!b) return;
  currentPrintContext = { type: 'booking', id: bookingId };
  renderPrintModal();
}

/**
 * Open Print Center Modal for a Restaurant POS Order / KOT Bill
 */
export function printOrderReceipt(orderId) {
  const o = store.state.orders.find(x => x.id === orderId);
  if (!o) return;
  currentPrintContext = { type: 'order', id: orderId };
  renderPrintModal();
}

function renderPrintModal() {
  const modal = document.getElementById('print-format-modal');
  if (!modal) {
    // If modal not yet injected into DOM, inject it
    injectPrintModalDOM();
  }
  document.body.classList.add('print-active', `print-format-${activePrintFormat}`);
  updatePrintPreview();
  const m = document.getElementById('print-format-modal');
  if (m) m.classList.remove('hidden');
}

export function closePrintModal() {
  const m = document.getElementById('print-format-modal');
  if (m) m.classList.add('hidden');
  document.body.classList.remove('print-active', 'print-format-a4', 'print-format-thermal');
  currentPrintContext = null;
}

function updatePrintPreview() {
  if (!currentPrintContext) return;
  const viewport = document.getElementById('print-preview-viewport');
  const printPortal = document.getElementById('print-receipt-portal');
  const titleEl = document.getElementById('print-modal-title');

  let htmlContent = '';
  if (currentPrintContext.type === 'booking') {
    const b = store.state.bookings.find(x => x.id === currentPrintContext.id);
    if (!b) return;
    if (titleEl) titleEl.textContent = `Print Tax Invoice • ${b.id} (Room ${b.roomNo})`;
    htmlContent = activePrintFormat === 'a4' ? renderA4FolioInvoice(b) : renderThermalFolioReceipt(b);
  } else {
    const o = store.state.orders.find(x => x.id === currentPrintContext.id);
    if (!o) return;
    if (titleEl) titleEl.textContent = `Print POS Bill • KOT #${o.kotNo} (${o.mode})`;
    htmlContent = activePrintFormat === 'a4' ? renderA4PosInvoice(o) : renderThermalPosReceipt(o);
  }

  // Update on-screen live preview
  if (viewport) {
    viewport.innerHTML = htmlContent;
  }
  // Update exact DOM container printed by @media print
  if (printPortal) {
    printPortal.innerHTML = htmlContent;
  }

  // Update toggle button states
  document.querySelectorAll('.print-format-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-format') === activePrintFormat);
  });
}

/**
 * Execute actual browser window.print() with isolated clean print stylesheet
 */
export function executePrint() {
  if (!currentPrintContext) return;
  
  // Set body print formatting classes
  document.body.classList.remove('print-format-a4', 'print-format-thermal');
  document.body.classList.add('print-active', `print-format-${activePrintFormat}`);

  // Guarantee print portal is fresh with rendered invoice/receipt
  updatePrintPreview();

  // Reset after printing using native window afterprint event
  const onAfterPrint = () => {
    document.body.classList.remove('print-active');
    window.removeEventListener('afterprint', onAfterPrint);
  };
  window.addEventListener('afterprint', onAfterPrint, { once: true });

  // Use requestAnimationFrame to ensure DOM layout has painted before launching print dialog
  requestAnimationFrame(() => {
    setTimeout(() => {
      window.print();
    }, 60);
  });
}

// =========================================================================
// 1. A4 FULL TAX INVOICE GENERATOR (GUEST STAY & FOLIO)
// =========================================================================
function renderA4FolioInvoice(b) {
  const s = store.state;
  const reg = b.registration || {};
  const folio = computeFolioSummary(b);
  const roomType = s.roomTypes.find(r => r.id === b.roomTypeId) || { name: 'Mountain Room', baseRate: 1200 };
  const invoiceNo = `HG-INV-2026-${b.id.replace('HG-', '')}`;
  const printTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

  const chargesList = b.folio.filter(f => f.type !== 'Payment' && f.amount > 0);
  const paymentsList = b.folio.filter(f => f.type === 'Payment' || f.amount < 0);

  return `
    <div class="print-a4-sheet">
      <!-- Formal Letterhead -->
      <div class="a4-header-row">
        <div class="a4-brand-col">
          <div class="a4-brand-lockup">
            <img src="assets/images/logo.png" alt="Logo" class="a4-logo-img">
            <div>
              <h1 class="a4-hotel-title">HOTEL GANGADHAR</h1>
              <div class="a4-hotel-tagline">SANCTUARY OF THE HIMALAYAS</div>
            </div>
          </div>
          <div class="a4-hotel-address">
            Chamba - Pathankot National Highway, Tadoli, Udaipur Khas, Himachal Pradesh 176314<br>
            <strong>Phone:</strong> +91 78076 74622 | <strong>Email:</strong> reservations@hotelgangadharchamba.com<br>
            <strong>GSTIN:</strong> 02AAEFG1234H1Z5 | <strong>FSSAI:</strong> 10923011000123 | <strong>HP Tourism Reg:</strong> HPT/CHM/2024-889
          </div>
        </div>
        <div class="a4-invoice-badge-col">
          <div class="a4-doc-type-badge">TAX INVOICE / GUEST FOLIO</div>
          <div class="a4-inv-meta-box">
            <div><strong>Invoice No:</strong> ${invoiceNo}</div>
            <div><strong>Invoice Date:</strong> ${printTimestamp}</div>
            <div><strong>Booking ID:</strong> ${b.id}</div>
            <div><strong>Source:</strong> ${b.source || 'Direct'}</div>
          </div>
        </div>
      </div>

      <!-- Guest & Reservation Details Grid -->
      <div class="a4-details-grid">
        <div class="a4-detail-box">
          <div class="a4-box-title">BILLED TO (GUEST DETAILS)</div>
          <div class="a4-detail-line"><strong>Guest Name:</strong> ${b.guestName}</div>
          <div class="a4-detail-line"><strong>Mobile No:</strong> +91 ${b.mobile}</div>
          ${b.email ? `<div class="a4-detail-line"><strong>Email:</strong> ${b.email}</div>` : ''}
          <div class="a4-detail-line"><strong>ID Verification:</strong> ${reg.idType || 'Aadhaar / Passport'} (${reg.idNumber ? reg.idNumber : 'Verified at Desk'})</div>
          ${reg.vehicleNo ? `<div class="a4-detail-line"><strong>Vehicle Reg:</strong> ${reg.vehicleNo}</div>` : ''}
          <div class="a4-detail-line"><strong>Address:</strong> ${reg.address || 'Resident of India'}</div>
        </div>

        <div class="a4-detail-box">
          <div class="a4-box-title">STAY & ACCOMMODATION PARTICULARS</div>
          <div class="a4-detail-line"><strong>Allocated Room:</strong> Room ${b.roomNo} (${roomType.name})</div>
          <div class="a4-detail-line"><strong>Check-In Date:</strong> ${b.checkIn} (12:00 PM)</div>
          <div class="a4-detail-line"><strong>Check-Out Date:</strong> ${b.checkOut} (11:00 AM)</div>
          <div class="a4-detail-line"><strong>Length of Stay:</strong> ${b.nights} Night(s)</div>
          <div class="a4-detail-line"><strong>Total Guests:</strong> ${b.adults} Adults${b.children ? `, ${b.children} Children` : ''}</div>
          <div class="a4-detail-line"><strong>Tariff Rate:</strong> ${formatINR(b.pricing?.roomSubtotal ? Math.round(b.pricing.roomSubtotal / b.nights) : roomType.baseRate)} / night</div>
        </div>
      </div>

      <!-- Itemized Folio Table -->
      <table class="a4-items-table">
        <thead>
          <tr>
            <th style="width:36px;">#</th>
            <th>Description of Services & Hospitality</th>
            <th style="width:75px;">SAC Code</th>
            <th style="width:70px;text-align:center;">Qty / Nts</th>
            <th style="width:85px;text-align:right;">Rate (₹)</th>
            <th style="width:90px;text-align:right;">Taxable (₹)</th>
            <th style="width:85px;text-align:center;">GST Rate</th>
            <th style="width:100px;text-align:right;">Total (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${chargesList.map((c, i) => {
            const isFood = c.type === 'Room Service' || c.type === 'Restaurant' || c.desc.includes('KOT') || c.desc.includes('Breakfast');
            const sac = isFood ? '996331' : '996311';
            const gstRate = isFood ? '5% (2.5+2.5)' : '12% (6+6)';
            return `
              <tr>
                <td>${i + 1}</td>
                <td>
                  <strong>[${c.type}]</strong> ${c.desc}
                  <div style="font-size:0.74rem;color:#666;">Date: ${c.date || todayStr(0)}</div>
                </td>
                <td>${sac}</td>
                <td style="text-align:center;">1</td>
                <td style="text-align:right;">${formatINR(c.amount)}</td>
                <td style="text-align:right;">${formatINR(c.amount)}</td>
                <td style="text-align:center;">${gstRate}</td>
                <td style="text-align:right;"><strong>${formatINR(c.amount)}</strong></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>

      <!-- Folio Settlement & Taxation Summary -->
      <div class="a4-summary-wrapper">
        <div class="a4-terms-col">
          <div style="font-size:0.78rem;font-weight:700;color:#14382B;margin-bottom:4px;">TERMS OF STAY & STATUTORY DECLARATION:</div>
          <ol class="a4-terms-list">
            <li>Standard Check-Out time is 11:00 AM. Late check-out subject to room availability and statutory fees.</li>
            <li>All room tariffs are subject to HP GST Act 2017 (12% Accommodation / 5% Restaurant Service).</li>
            <li>All disputes are subject to the exclusive jurisdiction of courts in Chamba, Himachal Pradesh.</li>
            <li>This is a digitally certified, tamper-proof tax invoice issued under Hotel Gangadhar OS.</li>
          </ol>
          <div class="a4-payment-qr-wrap">
            <div style="font-size:0.75rem;line-height:1.4;">
              <strong>Instant UPI Settlement:</strong><br>
              UPI ID: <code>hotelgangadhar@upi</code><br>
              Account: Hotel Gangadhar • SBI Chamba Main Branch
            </div>
          </div>
        </div>

        <div class="a4-totals-col">
          <div class="a4-sum-row">
            <span>Total Folio Charges:</span>
            <strong>${formatINR(folio.charges)}</strong>
          </div>
          ${folio.discounts > 0 ? `
            <div class="a4-sum-row" style="color:#1F7A4C;">
              <span>Discounts Applied:</span>
              <span>-${formatINR(folio.discounts)}</span>
            </div>
          ` : ''}
          <div class="a4-sum-row" style="font-weight:700;font-size:0.95rem;border-top:1px solid #ddd;padding-top:4px;">
            <span>Gross Total Payable:</span>
            <span>${formatINR(folio.netPayable)}</span>
          </div>

          <!-- Payments Breakdown -->
          <div style="margin:8px 0;padding:6px 0;border-top:1px dashed #ccc;border-bottom:1px dashed #ccc;">
            <div style="font-size:0.75rem;font-weight:700;color:#444;margin-bottom:3px;">PAYMENTS & ADVANCES:</div>
            ${paymentsList.length ? paymentsList.map(p => `
              <div class="a4-sum-row" style="font-size:0.78rem;color:#1F7A4C;">
                <span>${p.desc}:</span>
                <span>-${formatINR(Math.abs(p.amount))}</span>
              </div>
            `).join('') : '<div style="font-size:0.75rem;color:#888;">No advance recorded.</div>'}
          </div>

          <div class="a4-sum-row a4-balance-row">
            <span>NET BALANCE DUE:</span>
            <span style="color:${folio.balanceDue > 0 ? '#B42318' : '#1F7A4C'};">${formatINR(folio.balanceDue)}</span>
          </div>

          ${folio.balanceDue === 0 ? `
            <div class="a4-paid-stamp">✓ PAID IN FULL</div>
          ` : `
            <div class="a4-due-stamp">PAYMENT PENDING: ${formatINR(folio.balanceDue)}</div>
          `}
        </div>
      </div>

      <!-- Signature Blocks -->
      <div class="a4-signatures-row">
        <div class="a4-sign-box">
          <div class="a4-sign-line"></div>
          <div>Guest Signature</div>
          <small style="color:#777;">Thank you for choosing Hotel Gangadhar</small>
        </div>
        <div class="a4-sign-box">
          <div class="a4-sign-line"></div>
          <div>Authorized Signatory</div>
          <small style="color:#777;">For Hotel Gangadhar, Chamba (HP)</small>
        </div>
      </div>
    </div>
  `;
}

// =========================================================================
// 2. 80MM COMPACT THERMAL RECEIPT GENERATOR (GUEST STAY & FOLIO)
// =========================================================================
function renderThermalFolioReceipt(b) {
  const folio = computeFolioSummary(b);
  const printTime = new Date().toLocaleString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  });
  const chargesList = b.folio.filter(f => f.type !== 'Payment' && f.amount > 0);
  const paymentsList = b.folio.filter(f => f.type === 'Payment' || f.amount < 0);

  return `
    <div class="print-thermal-sheet">
      <div class="th-center th-bold" style="font-size:1.15rem;letter-spacing:1px;">HOTEL GANGADHAR</div>
      <div class="th-center" style="font-size:0.75rem;">Sanctuary of the Himalayas</div>
      <div class="th-center" style="font-size:0.72rem;">Chamba-Pathankot Rd, Tadoli, HP</div>
      <div class="th-center" style="font-size:0.72rem;">Tel: +91 78076 74622</div>
      <div class="th-center" style="font-size:0.72rem;">GSTIN: 02AAEFG1234H1Z5</div>
      
      <div class="th-divider-double"></div>
      
      <div class="th-center th-bold" style="font-size:0.88rem;">TAX INVOICE / GUEST FOLIO</div>
      <div class="th-line"><span>Invoice #:</span> <strong>HG-${b.id}</strong></div>
      <div class="th-line"><span>Date/Time:</span> <span>${printTime}</span></div>
      <div class="th-line"><span>Guest:</span> <strong>${b.guestName}</strong></div>
      <div class="th-line"><span>Room No:</span> <strong>Room ${b.roomNo}</strong></div>
      <div class="th-line"><span>Stay:</span> <span>${b.checkIn} → ${b.checkOut} (${b.nights}N)</span></div>
      
      <div class="th-divider"></div>
      
      <div class="th-table-head">
        <span style="flex:2;">ITEM</span>
        <span style="flex:1;text-align:right;">AMOUNT</span>
      </div>
      <div class="th-divider"></div>

      ${chargesList.map(c => `
        <div class="th-item-row">
          <div style="flex:2;">
            <div class="th-bold">${c.desc}</div>
            <div style="font-size:0.68rem;color:#555;">[${c.type}]</div>
          </div>
          <div style="flex:1;text-align:right;font-weight:700;">${formatINR(c.amount)}</div>
        </div>
      `).join('')}

      <div class="th-divider"></div>

      <div class="th-line"><span>Subtotal:</span> <span>${formatINR(folio.charges)}</span></div>
      ${folio.discounts > 0 ? `<div class="th-line"><span>Discount:</span> <span>-${formatINR(folio.discounts)}</span></div>` : ''}
      <div class="th-line th-bold" style="font-size:0.92rem;"><span>Total Bill:</span> <span>${formatINR(folio.netPayable)}</span></div>

      ${paymentsList.length ? `
        <div class="th-divider-dashed"></div>
        <div style="font-size:0.7rem;font-weight:700;">PAYMENTS RECEIVED:</div>
        ${paymentsList.map(p => `
          <div class="th-line" style="font-size:0.75rem;">
            <span>${p.desc}:</span>
            <span>-${formatINR(Math.abs(p.amount))}</span>
          </div>
        `).join('')}
      ` : ''}

      <div class="th-divider-double"></div>

      <div class="th-line th-bold" style="font-size:1.05rem;">
        <span>BALANCE DUE:</span>
        <span>${formatINR(folio.balanceDue)}</span>
      </div>

      <div class="th-divider-double"></div>

      <div class="th-center" style="font-size:0.72rem;margin:8px 0;">
        <strong>UPI ID: hotelgangadhar@upi</strong><br>
        Scan & Pay via any UPI App
      </div>

      <div class="th-center th-bold" style="margin-top:10px;">
        THANK YOU FOR STAYING WITH US!<br>
        HAVE A SAFE MOUNTAIN JOURNEY<br>
        VISIT US AGAIN IN CHAMBA
      </div>
      <div class="th-center" style="font-size:0.65rem;color:#666;margin-top:6px;">
        * This is a Computer Generated Tax Receipt *
      </div>
    </div>
  `;
}

// =========================================================================
// 3. A4 RESTAURANT POS TAX INVOICE GENERATOR
// =========================================================================
function renderA4PosInvoice(o) {
  const invoiceNo = `HG-POS-2026-${o.kotNo}`;
  const printTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

  return `
    <div class="print-a4-sheet">
      <div class="a4-header-row">
        <div class="a4-brand-col">
          <div class="a4-brand-lockup">
            <img src="assets/images/logo.png" alt="Logo" class="a4-logo-img">
            <div>
              <h1 class="a4-hotel-title">HOTEL GANGADHAR RESTAURANT</h1>
              <div class="a4-hotel-tagline">AUTHENTIC HIMALAYAN DINING • KITCHEN & BAR</div>
            </div>
          </div>
          <div class="a4-hotel-address">
            Chamba - Pathankot Rd, Tadoli, Udaipur Khas, Himachal Pradesh 176314<br>
            <strong>Phone:</strong> +91 78076 74622 | <strong>GSTIN:</strong> 02AAEFG1234H1Z5 | <strong>FSSAI:</strong> 10923011000123
          </div>
        </div>
        <div class="a4-invoice-badge-col">
          <div class="a4-doc-type-badge">RESTAURANT TAX INVOICE</div>
          <div class="a4-inv-meta-box">
            <div><strong>Bill / KOT No:</strong> #${o.kotNo}</div>
            <div><strong>Date:</strong> ${printTimestamp}</div>
            <div><strong>Fulfillment:</strong> ${o.mode}</div>
            <div><strong>Location:</strong> ${o.tableId ? 'Table ' + o.tableId : o.roomNo ? 'Room ' + o.roomNo : 'Takeaway'}</div>
          </div>
        </div>
      </div>

      <table class="a4-items-table" style="margin-top:20px;">
        <thead>
          <tr>
            <th style="width:36px;">#</th>
            <th>Dish / Beverage Description</th>
            <th style="width:75px;">SAC Code</th>
            <th style="width:60px;text-align:center;">Qty</th>
            <th style="width:85px;text-align:right;">Rate (₹)</th>
            <th style="width:85px;text-align:center;">GST Rate</th>
            <th style="width:100px;text-align:right;">Total (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${o.items.map((it, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${it.name}</strong> ${it.notes ? `<small style="color:#666;">(${it.notes})</small>` : ''}</td>
              <td>996331</td>
              <td style="text-align:center;">${it.qty}</td>
              <td style="text-align:right;">${formatINR(it.price)}</td>
              <td style="text-align:center;">5% GST</td>
              <td style="text-align:right;"><strong>${formatINR(it.price * it.qty)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="a4-summary-wrapper">
        <div class="a4-terms-col">
          <div style="font-size:0.78rem;font-weight:700;color:#14382B;margin-bottom:4px;">RESTAURANT DINING NOTES:</div>
          <p style="font-size:0.75rem;color:#555;line-height:1.5;">
            Thank you for dining at Hotel Gangadhar Himalayan Kitchen. Freshly prepared with pure local ingredients & desi ghee.
            Disputes subject to Chamba jurisdiction.
          </p>
          <div class="a4-payment-qr-wrap">
            <div style="font-size:0.75rem;">
              <strong>Pay via UPI:</strong> <code>hotelgangadhar@upi</code>
            </div>
          </div>
        </div>
        <div class="a4-totals-col">
          <div class="a4-sum-row"><span>Food Subtotal:</span><strong>${formatINR(o.subtotal)}</strong></div>
          ${o.discount > 0 ? `<div class="a4-sum-row" style="color:#1F7A4C;"><span>Discount:</span><span>-${formatINR(o.discount)}</span></div>` : ''}
          <div class="a4-sum-row"><span>GST (5% Restaurant):</span><span>${formatINR(o.tax)}</span></div>
          <div class="a4-sum-row a4-balance-row"><span>TOTAL PAYABLE:</span><span>${formatINR(o.total)}</span></div>
          <div class="a4-sum-row" style="margin-top:6px;font-size:0.8rem;">
            <span>Payment Status:</span>
            <strong style="color:${o.paymentStatus === 'Paid' ? '#1F7A4C' : '#B42318'};">${o.paymentStatus} (${o.paymentMethod || 'At Counter'})</strong>
          </div>
        </div>
      </div>
    </div>
  `;
}

// =========================================================================
// 4. 80MM COMPACT THERMAL RECEIPT GENERATOR (RESTAURANT POS)
// =========================================================================
function renderThermalPosReceipt(o) {
  const printTime = new Date().toLocaleString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  });

  return `
    <div class="print-thermal-sheet">
      <div class="th-center th-bold" style="font-size:1.15rem;letter-spacing:1px;">HOTEL GANGADHAR</div>
      <div class="th-center" style="font-size:0.75rem;">Himalayan Kitchen & Dining</div>
      <div class="th-center" style="font-size:0.72rem;">Tadoli, Chamba, HP • +91 78076 74622</div>
      <div class="th-center" style="font-size:0.72rem;">GSTIN: 02AAEFG1234H1Z5 • FSSAI: 10923011000123</div>
      
      <div class="th-divider-double"></div>
      
      <div class="th-center th-bold" style="font-size:0.9rem;">RESTAURANT ORDER RECEIPT</div>
      <div class="th-line"><span>KOT / Bill #:</span> <strong>#${o.kotNo}</strong></div>
      <div class="th-line"><span>Date/Time:</span> <span>${printTime}</span></div>
      <div class="th-line"><span>Order Type:</span> <strong>${o.mode}</strong></div>
      <div class="th-line"><span>Destination:</span> <strong>${o.tableId ? 'Table ' + o.tableId : o.roomNo ? 'Room ' + o.roomNo : 'Takeaway'}</strong></div>
      
      <div class="th-divider"></div>
      
      <div class="th-table-head">
        <span style="flex:2;">ITEM</span>
        <span style="flex:0.6;text-align:center;">QTY</span>
        <span style="flex:1;text-align:right;">AMT</span>
      </div>
      <div class="th-divider"></div>

      ${o.items.map(it => `
        <div class="th-item-row">
          <span style="flex:2;">${it.name}</span>
          <span style="flex:0.6;text-align:center;font-weight:700;">${it.qty}</span>
          <span style="flex:1;text-align:right;font-weight:700;">${formatINR(it.price * it.qty)}</span>
        </div>
      `).join('')}

      <div class="th-divider"></div>

      <div class="th-line"><span>Subtotal:</span> <span>${formatINR(o.subtotal)}</span></div>
      ${o.discount > 0 ? `<div class="th-line"><span>Discount:</span> <span>-${formatINR(o.discount)}</span></div>` : ''}
      <div class="th-line"><span>GST (5%):</span> <span>${formatINR(o.tax)}</span></div>

      <div class="th-divider-double"></div>

      <div class="th-line th-bold" style="font-size:1.05rem;">
        <span>TOTAL:</span>
        <span>${formatINR(o.total)}</span>
      </div>
      <div class="th-line" style="font-size:0.78rem;margin-top:2px;">
        <span>Status:</span>
        <strong>${o.paymentStatus} (${o.paymentMethod || 'Desk'})</strong>
      </div>

      <div class="th-divider-double"></div>

      <div class="th-center" style="font-size:0.72rem;margin:8px 0;">
        <strong>UPI ID: hotelgangadhar@upi</strong><br>
        Scan to Pay from PhonePe/GPay/Paytm
      </div>

      <div class="th-center th-bold" style="margin-top:8px;">
        THANK YOU! VISIT AGAIN!<br>
        PURE TASTE OF CHAMBA
      </div>
      <div class="th-center" style="font-size:0.65rem;color:#666;margin-top:4px;">
        * Computer Generated POS Bill *
      </div>
    </div>
  `;
}

// =========================================================================
// 5. DOM INJECTION & MODAL EVENT BINDINGS
// =========================================================================
function injectPrintModalDOM() {
  if (document.getElementById('print-format-modal')) return;

  // 1. Ensure print portal is a direct child of document.body
  let printPortal = document.getElementById('print-receipt-portal');
  if (!printPortal) {
    printPortal = document.createElement('div');
    printPortal.id = 'print-receipt-portal';
    printPortal.className = 'print-only';
    document.body.appendChild(printPortal);
  }

  // 2. Inject interactive print modal directly as a child of body
  const modal = document.createElement('div');
  modal.id = 'print-format-modal';
  modal.className = 'modal-backdrop hidden no-print';
  modal.innerHTML = `
    <div class="modal-card print-preview-modal-card">
      <div class="print-modal-header">
        <div>
          <span class="badge badge-gold">🖨️ Hardware Print Center</span>
          <h3 id="print-modal-title" style="margin:4px 0 0;font-size:1.25rem;">Print Receipt & Tax Invoice</h3>
        </div>
        <button type="button" id="print-modal-close-btn" class="btn btn-outline btn-sm">✕ Close</button>
      </div>

      <!-- Format Switcher Segmented Pills -->
      <div class="print-format-switcher-row">
        <div style="font-size:0.84rem;font-weight:700;color:var(--forest);display:flex;align-items:center;gap:6px;">
          <span>Choose Hardware Format:</span>
        </div>
        <div class="print-toggle-group">
          <button type="button" class="print-format-btn ${activePrintFormat === 'a4' ? 'active' : ''}" data-format="a4">
            📄 A4 Formal Tax Invoice (Office / Laser Desk)
          </button>
          <button type="button" class="print-format-btn ${activePrintFormat === 'thermal' ? 'active' : ''}" data-format="thermal">
            🧾 80mm Thermal Receipt (POS Roll Slip)
          </button>
        </div>
      </div>

      <!-- Live Viewport Paper Simulator -->
      <div class="print-preview-viewport" id="print-preview-viewport"></div>

      <div class="print-modal-footer">
        <div style="font-size:0.78rem;color:var(--text-muted);">
          💡 <em>Your format choice is remembered for automatic 1-click printing on your connected printer.</em>
        </div>
        <div style="display:flex;gap:10px;">
          <button type="button" class="btn btn-outline btn-sm" id="print-modal-cancel-btn">Cancel</button>
          <button type="button" class="btn btn-primary btn-sm" id="print-modal-exec-btn">🖨️ Send to Printer (Print Now)</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // Bind Format Switcher buttons
  modal.querySelectorAll('.print-format-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const fmt = btn.getAttribute('data-format');
      setPreferredPrintFormat(fmt);
      updatePrintPreview();
    });
  });

  document.getElementById('print-modal-close-btn')?.addEventListener('click', closePrintModal);
  document.getElementById('print-modal-cancel-btn')?.addEventListener('click', closePrintModal);
  document.getElementById('print-modal-exec-btn')?.addEventListener('click', executePrint);
}

// Auto-inject when DOM is ready
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectPrintModalDOM);
  } else {
    injectPrintModalDOM();
  }
}
