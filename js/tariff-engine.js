/**
 * HOTEL GANGADHAR OS — CENTRALIZED TARIFF, PRICING & GST ENGINE
 * Guarantees identical pricing, taxes, discounts, and folio math across
 * Customer Website, Staff Reception Desk, and Owner Dashboard.
 */

export function calculateNights(checkIn, checkOut) {
  const d1 = new Date(checkIn);
  const d2 = new Date(checkOut);
  const diff = Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24));
  return isNaN(diff) || diff < 1 ? 1 : diff;
}

export function isWeekendStay(checkIn) {
  const day = new Date(checkIn).getDay(); // 0=Sun, 5=Fri, 6=Sat
  return day === 5 || day === 6 || day === 0;
}

export function calculateStayQuote(state, params) {
  const {
    roomTypeId,
    checkIn,
    checkOut,
    adults = 2,
    children = 0,
    numRooms = 1,
    breakfast = false,
    extraBed = false,
    earlyCheckIn = false,
    lateCheckOut = false,
    couponCode = ''
  } = params;

  const settings = state.settings;
  const roomType = state.roomTypes.find(t => t.id === roomTypeId) || state.roomTypes[0];
  const nights = calculateNights(checkIn, checkOut);

  let perNightRate = roomType.baseRate;

  // Apply active pricing rules
  const weekendRule = state.pricingRules.find(r => r.type === 'weekend' && r.active);
  const seasonalRule = state.pricingRules.find(r => r.type === 'seasonal' && r.active);
  const longstayRule = state.pricingRules.find(r => r.type === 'longstay' && r.active);

  if (weekendRule && isWeekendStay(checkIn)) {
    perNightRate = Math.round(roomType.baseRate * (weekendRule.multiplier || 1.15));
  }
  if (seasonalRule) {
    perNightRate = Math.round(perNightRate * (seasonalRule.multiplier || 1.25));
  }

  const roomBaseTotal = perNightRate * nights * numRooms;

  // Extra adult / bed charges (beyond 2 adults per room)
  const totalGuests = Number(adults) + Number(children);
  const includedAdults = 2 * numRooms;
  const extraAdults = Math.max(0, Number(adults) - includedAdults);
  const extraGuestCharges = (extraAdults * (settings.extraGuestFee || 400) * nights) +
    (extraBed ? (settings.extraGuestFee || 400) * nights : 0);

  // Extras
  const breakfastCost = breakfast ? (settings.breakfastRate || 150) * totalGuests * nights : 0;
  const earlyCheckInCost = earlyCheckIn ? (settings.earlyCheckInFee || 500) : 0;
  const lateCheckOutCost = lateCheckOut ? (settings.lateCheckOutFee || 500) : 0;
  const extrasSubtotal = extraGuestCharges + breakfastCost + earlyCheckInCost + lateCheckOutCost;

  // Discounts
  let discount = 0;
  let appliedCoupon = null;

  if (longstayRule && nights >= 4) {
    discount += Math.round(roomBaseTotal * ((longstayRule.discountPct || 10) / 100));
  }

  const cleanCode = (couponCode || '').trim().toUpperCase();
  if (cleanCode) {
    const coupon = state.coupons.find(c => c.code === cleanCode && c.active);
    if (coupon && nights >= (coupon.minNights || 1)) {
      appliedCoupon = coupon;
      if (coupon.type === 'percent') {
        discount += Math.round(roomBaseTotal * (coupon.value / 100));
      } else {
        discount += Math.min(roomBaseTotal, coupon.value);
      }
    }
  }

  const taxableRoom = Math.max(0, roomBaseTotal - discount) + extraGuestCharges + earlyCheckInCost + lateCheckOutCost;
  const roomGst = Math.round(taxableRoom * ((settings.roomGstPct || 12) / 100));
  const foodGst = Math.round(breakfastCost * ((settings.restaurantGstPct || 5) / 100));
  const tax = roomGst + foodGst;

  const grandTotal = Math.max(0, roomBaseTotal + extrasSubtotal - discount + tax);
  const advanceDeposit = Math.round(grandTotal * ((settings.advanceDepositPct || 30) / 100));

  return {
    roomType,
    nights,
    perNightRate,
    roomBaseTotal,
    extraGuestCharges,
    breakfastCost,
    earlyCheckInCost,
    lateCheckOutCost,
    extrasSubtotal,
    discount,
    appliedCoupon,
    roomGst,
    foodGst,
    tax,
    grandTotal,
    advanceDeposit,
    balanceAtHotel: grandTotal - advanceDeposit
  };
}

export function calculateOrderTotals(state, items, discountPct = 0) {
  const subtotal = items.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const discount = Math.round(subtotal * (discountPct / 100));
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * ((state.settings.restaurantGstPct || 5) / 100));
  const total = taxable + tax;
  return { subtotal, discount, tax, total };
}

export function computeFolioSummary(booking) {
  const entries = booking.folio || [];
  let charges = 0;
  let payments = 0;
  let discounts = 0;

  entries.forEach(e => {
    if (e.type === 'Payment') {
      payments += Math.abs(e.amount);
    } else if (e.type === 'Discount' || e.amount < 0) {
      discounts += Math.abs(e.amount);
    } else {
      charges += e.amount;
    }
  });

  const netPayable = Math.max(0, charges - discounts);
  const balanceDue = Math.max(0, netPayable - payments);
  return { charges, discounts, payments, netPayable, balanceDue };
}

export function formatINR(amount) {
  const num = Number(amount) || 0;
  return '₹' + num.toLocaleString('en-IN');
}

export function getDishPricing(dish, portionIndex = 0) {
  const hasVariants = dish.pricingMode === 'plate' && Array.isArray(dish.variants) && dish.variants.length > 0;
  const activeVariant = hasVariants ? (dish.variants[portionIndex] || dish.variants[0]) : null;
  const basePrice = activeVariant ? Number(activeVariant.price) : Number(dish.price || 0);
  const portionLabel = activeVariant ? activeVariant.label : (dish.portion || 'Standard');
  const discountPct = Math.max(0, Math.min(90, Number(dish.discountPct || 0)));
  const finalPrice = discountPct > 0 ? Math.round(basePrice * (1 - discountPct / 100)) : basePrice;
  return { hasVariants, portionLabel, basePrice, discountPct, finalPrice };
}
