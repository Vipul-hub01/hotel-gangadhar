/**
 * HOTEL GANGADHAR OS — CENTRAL REAL-TIME DATABASE & SYNC ENGINE
 * Shared state across Customer OS, Room QR Portal, Staff OS, Kitchen KDS, and Owner OS.
 * Persists in localStorage and syncs live across browser tabs via BroadcastChannel.
 */

const STORAGE_KEY = 'hotel_gangadhar_os_v2';
const CHANNEL_NAME = 'hotel_gangadhar_os_sync';

export const ALL_STAFF_PERMISSIONS = [
  { key: 'dashboard', label: 'Reception Dashboard' },
  { key: 'reservations', label: 'Reservations' },
  { key: 'rooms', label: 'Room Board' },
  { key: 'frontdesk', label: 'Check-In / Checkout' },
  { key: 'pos', label: 'Restaurant POS' },
  { key: 'kds', label: 'Kitchen Display (KDS)' },
  { key: 'housekeeping', label: 'Housekeeping' },
  { key: 'requests', label: 'Service Requests' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'inventory', label: 'Inventory & Stock' },
  { key: 'shifts', label: 'Staff & Shifts' },
  { key: 'closing', label: 'Shift Closing' },
  { key: 'manage_config', label: 'Edit Rooms, Tables & Menu' }
];

export const ROLE_DEFAULT_PERMISSIONS = {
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

const todayStr = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
};

const nowISO = () => new Date().toISOString();

function createInitialState() {
  const today = todayStr(0);
  const tomorrow = todayStr(1);
  const dayAfter = todayStr(2);
  const yesterday = todayStr(-1);

  return {
    meta: {
      version: 1,
      businessDate: today,
      lastNightAudit: yesterday,
      lastUpdated: nowISO(),
      kotCounter: 104,
      bookingCounter: 1005,
      invoiceCounter: 204
    },

    settings: {
      hotelName: 'Hotel Gangadhar',
      tagline: 'Sanctuary of the Himalayas',
      address: 'Chamba - Pathankot Rd, Tadoli, Udaipur Khas, Himachal Pradesh 176314',
      phone: '+91 78076 74622',
      whatsapp: '917807674622',
      email: 'reservations@hotelgangadharchamba.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      restaurantHours: '7:00 AM – 10:30 PM',
      currency: 'INR',
      currencySymbol: '₹',
      roomGstPct: 12,
      restaurantGstPct: 5,
      extraGuestFee: 400,
      breakfastRate: 150,
      earlyCheckInFee: 500,
      lateCheckOutFee: 500,
      holdDurationMinutes: 10,
      advanceDepositPct: 30,
      cancellationPolicy: 'Free cancellation up to 24 hours before check-in. 1 night charge within 24 hours.',
      upiId: 'hotelgangadhar@upi',
      upiName: 'Hotel Gangadhar Chamba'
    },

    cms: {
      heroEyebrow: 'TADOLI, CHAMBA • HIMACHAL PRADESH • 4.9 ★ (99+ REVIEWS)',
      heroTitle: 'A Tranquil Himalayan Sanctuary on Chamba–Pathankot Road',
      heroSubtitle: '10 boutique AC & Non-AC rooms, authentic Himachali Chamba Madra, private highway parking, and seamless digital hospitality.',
      specialOfferBanner: 'Direct Booking Benefit: Use code DIRECT10 for 10% off on 2+ night stays.',
      seoTitle: 'Hotel Gangadhar | Himalayan Mountain Hotel & OS | Chamba, HP',
      seoDescription: 'Official Hotel Gangadhar platform in Tadoli, Chamba. Book AC & Non-AC rooms with real-time availability, order Pahadi food, and explore Khajjiar & Chamera Lake.'
    },

    roomTypes: [
      {
        id: 'non-ac',
        name: 'Non-AC Mountain Room',
        shortName: 'Non-AC Room',
        baseRate: 1200,
        weekendRate: 1350,
        maxGuests: 3,
        sizeSqFt: 220,
        bedType: 'Double Bed',
        acType: 'Natural Alpine Air + Ceiling Fan',
        description: 'Naturally cool mountain room with large windows overlooking terraced green fields, clean warm quilts, flat-screen TV, Wi-Fi, and 24/7 hot water geyser.',
        amenities: ['Natural Mountain Breeze', 'Ceiling Fan', 'Green Valley View', 'Free High-Speed Wi-Fi', 'LED TV', '24/7 Hot Water Geyser'],
        image: 'assets/images/real-room-coffee.webp',
        gallery: ['assets/images/real-room-coffee.webp', 'assets/images/real-room-chocolate.webp', 'assets/images/real-room-mustard.webp']
      },
      {
        id: 'ac-luxury',
        name: 'AC Luxury Front River View Room',
        shortName: 'AC Front River View',
        baseRate: 2200,
        weekendRate: 2500,
        maxGuests: 3,
        sizeSqFt: 300,
        bedType: 'King Bed + Luxury Linen',
        acType: 'Hot & Cold All-Weather AC',
        description: 'Premium Front River View rooms (301, 302, 401, 402) with all-weather Hot & Cold AC, designer accent walls, LED cove ceiling, king bed, dressing wardrobe, and seating lounge.',
        amenities: ['Front River View', 'Hot & Cold Split AC', 'LED Cove Ceiling', 'King Bed & Warm Quilts', 'Mirror Dressing Wardrobe', 'Free High-Speed Wi-Fi'],
        image: 'assets/images/real-room-orange.webp',
        gallery: ['assets/images/real-room-orange.webp', 'assets/images/real-room-blue.webp', 'assets/images/real-room-emerald.webp', 'assets/images/real-room-green-cove.webp']
      }
    ],

    rooms: [
      { roomNo: '301', floor: 3, typeId: 'ac-luxury', status: 'Occupied', hkStatus: 'Inspected', qrToken: 'HG-301-R1', image: 'assets/images/real-room-orange.webp', notes: 'AC • Front River View (3rd Floor)' },
      { roomNo: '302', floor: 3, typeId: 'ac-luxury', status: 'Available', hkStatus: 'Inspected', qrToken: 'HG-302-R2', image: 'assets/images/real-room-blue.webp', notes: 'AC • Front River View (3rd Floor)' },
      { roomNo: '303', floor: 3, typeId: 'non-ac', status: 'Occupied', hkStatus: 'Inspected', qrToken: 'HG-303-M3', image: 'assets/images/real-room-coffee.webp', notes: 'Non-AC • Terraced Mountain View' },
      { roomNo: '304', floor: 3, typeId: 'non-ac', status: 'Dirty', hkStatus: 'Dirty', qrToken: 'HG-304-M4', image: 'assets/images/real-room-chocolate.webp', notes: 'Non-AC • Checkout cleaning pending' },
      { roomNo: '305', floor: 3, typeId: 'non-ac', status: 'Available', hkStatus: 'Inspected', qrToken: 'HG-305-M5', image: 'assets/images/real-room-mustard.webp', notes: 'Non-AC • Quiet Corner Room' },
      { roomNo: '401', floor: 4, typeId: 'ac-luxury', status: 'Reserved', hkStatus: 'Inspected', qrToken: 'HG-401-R1', image: 'assets/images/real-room-emerald.webp', notes: 'AC • Front River View (Top Floor)' },
      { roomNo: '402', floor: 4, typeId: 'ac-luxury', status: 'Available', hkStatus: 'Inspected', qrToken: 'HG-402-R2', image: 'assets/images/real-room-green-cove.webp', notes: 'AC • Front River View (Top Floor)' },
      { roomNo: '403', floor: 4, typeId: 'non-ac', status: 'Available', hkStatus: 'Inspected', qrToken: 'HG-403-M3', image: 'assets/images/real-room-coffee.webp', notes: 'Non-AC • Valley & Hill View' },
      { roomNo: '404', floor: 4, typeId: 'non-ac', status: 'Available', hkStatus: 'Inspected', qrToken: 'HG-404-M4', image: 'assets/images/real-room-chocolate.webp', notes: 'Non-AC • Valley & Hill View' },
      { roomNo: '405', floor: 4, typeId: 'non-ac', status: 'Maintenance', hkStatus: 'Dirty', qrToken: 'HG-405-M5', image: 'assets/images/real-room-mustard.webp', notes: 'Non-AC • Geyser servicing' }
    ],

    coupons: [
      { code: 'DIRECT10', type: 'percent', value: 10, minNights: 2, active: true, label: '10% Off Direct Stay (2+ Nights)' },
      { code: 'CHAMBA15', type: 'percent', value: 15, minNights: 3, active: true, label: '15% Off Long Mountain Stay (3+ Nights)' },
      { code: 'WELCOME200', type: 'flat', value: 200, minNights: 1, active: true, label: '₹200 Off First Direct Booking' }
    ],

    pricingRules: [
      { id: 'pr-1', name: 'Weekend Mountain Surge (Fri–Sun)', type: 'weekend', multiplier: 1.15, active: false },
      { id: 'pr-2', name: 'Peak Summer / Minjar Fair Season', type: 'seasonal', multiplier: 1.25, active: false },
      { id: 'pr-3', name: 'Long Stay Discount (4+ Nights)', type: 'longstay', discountPct: 12, active: true }
    ],

    holds: [],

    bookings: [
      {
        id: 'HG-1001',
        roomNo: '301',
        roomTypeId: 'ac-luxury',
        guestName: 'Rohit Goyal',
        mobile: '9816012345',
        email: 'rohit.goyal@example.com',
        adults: 2,
        children: 1,
        checkIn: yesterday,
        checkOut: tomorrow,
        nights: 2,
        source: 'Direct Website',
        status: 'CheckedIn',
        arrivalTime: '02:00 PM',
        extras: { breakfast: true, extraBed: false, earlyCheckIn: false, lateCheckOut: false },
        pricing: { roomSubtotal: 4400, extrasSubtotal: 900, discount: 0, tax: 573, grandTotal: 5873 },
        paidAmount: 2000,
        paymentMethod: 'UPI',
        couponCode: '',
        notes: 'Family trip to Khajjiar',
        registration: {
          completed: true,
          verifiedBy: 'Priya (Reception)',
          idType: 'Aadhaar Card',
          idNumber: 'XXXX-XXXX-4821',
          vehicleNo: 'HP-01-C-4421',
          address: 'Sector 17, Chandigarh',
          nationality: 'Indian',
          consent: true
        },
        folio: [
          { id: 'f-1', date: yesterday, type: 'Room', desc: 'AC Luxury Front River View (301) × 2 Nights', amount: 4400, paid: false },
          { id: 'f-2', date: yesterday, type: 'Breakfast', desc: 'Fresh Pahadi Breakfast (3 Guests × 2 Days)', amount: 900, paid: false },
          { id: 'f-3', date: yesterday, type: 'Tax', desc: 'GST (12% Room / 5% Food)', amount: 573, paid: false },
          { id: 'f-4', date: yesterday, type: 'Payment', desc: 'Advance Received via UPI', amount: -2000, paid: true }
        ],
        createdAt: yesterday + 'T10:30:00Z'
      },
      {
        id: 'HG-1002',
        roomNo: '303',
        roomTypeId: 'non-ac',
        guestName: 'Pooja Sharma',
        mobile: '9418055667',
        email: 'pooja.sharma@example.com',
        adults: 2,
        children: 0,
        checkIn: today,
        checkOut: dayAfter,
        nights: 2,
        source: 'Booking.com',
        status: 'CheckedIn',
        arrivalTime: '12:30 PM',
        extras: { breakfast: false, extraBed: false, earlyCheckIn: false, lateCheckOut: false },
        pricing: { roomSubtotal: 2400, extrasSubtotal: 0, discount: 0, tax: 288, grandTotal: 2688 },
        paidAmount: 2688,
        paymentMethod: 'Online Gateway',
        couponCode: '',
        notes: 'Prefers quiet valley window',
        registration: {
          completed: true,
          verifiedBy: 'Priya (Reception)',
          idType: 'Passport',
          idNumber: 'Z4910294',
          vehicleNo: 'DL-3C-AB-9910',
          address: 'Rohini, New Delhi',
          nationality: 'Indian',
          consent: true
        },
        folio: [
          { id: 'f-5', date: today, type: 'Room', desc: 'Non-AC Mountain Room (303) × 2 Nights', amount: 2400, paid: false },
          { id: 'f-6', date: today, type: 'Tax', desc: 'GST (12% Room)', amount: 288, paid: false },
          { id: 'f-7', date: today, type: 'Payment', desc: 'Prepaid via Booking.com', amount: -2688, paid: true }
        ],
        createdAt: today + 'T09:15:00Z'
      },
      {
        id: 'HG-1003',
        roomNo: '401',
        roomTypeId: 'ac-luxury',
        guestName: 'Vikramjit Singh',
        mobile: '9876543210',
        email: 'vikram@example.com',
        adults: 2,
        children: 0,
        checkIn: today,
        checkOut: tomorrow,
        nights: 1,
        source: 'WhatsApp',
        status: 'Confirmed',
        arrivalTime: '05:30 PM',
        extras: { breakfast: true, extraBed: false, earlyCheckIn: false, lateCheckOut: false },
        pricing: { roomSubtotal: 2200, extrasSubtotal: 300, discount: 0, tax: 279, grandTotal: 2779 },
        paidAmount: 1000,
        paymentMethod: 'UPI',
        couponCode: '',
        notes: 'Arriving from Pathankot',
        registration: { completed: false },
        folio: [
          { id: 'f-8', date: today, type: 'Room', desc: 'AC Luxury Front River View (401) × 1 Night', amount: 2200, paid: false },
          { id: 'f-9', date: today, type: 'Breakfast', desc: 'Fresh Pahadi Breakfast (2 Guests × 1 Day)', amount: 300, paid: false },
          { id: 'f-10', date: today, type: 'Tax', desc: 'GST (12% Room / 5% Food)', amount: 279, paid: false },
          { id: 'f-11', date: today, type: 'Payment', desc: 'Advance UPI Deposit', amount: -1000, paid: true }
        ],
        createdAt: today + 'T08:00:00Z'
      }
    ],

    menuCategories: [
      'Breakfast', 'Himachali Special', 'North Indian', 'Veg', 'Non-Veg', 'Snacks', 'Beverages', 'Tea & Coffee', 'Desserts'
    ],

    menuItems: [
      {
        id: 'm-1', name: 'Chamba Rajma Madra', category: 'Himachali Special', price: 240, costPrice: 75,
        veg: true, available: true, portion: 'Full Bowl (Serves 2)', prepTime: 18,
        description: 'Authentic Chamba delicacy slow-cooked in spiced yogurt gravy with pure desi ghee.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-3', qty: 0.2 }, { invId: 'inv-6', qty: 0.05 }]
      },
      {
        id: 'm-2', name: 'Himachali Dham Thali', category: 'Himachali Special', price: 360, costPrice: 120,
        veg: true, available: true, portion: 'Full Thali', prepTime: 22,
        description: 'Traditional festive platter: Chamba Madra, Khatta, Dal, Steamed Rice, Boondi Meetha & Rotis.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-5', qty: 0.25 }, { invId: 'inv-3', qty: 0.15 }]
      },
      {
        id: 'm-3', name: 'Aloo Paratha & Curd', category: 'Breakfast', price: 140, costPrice: 40,
        veg: true, available: true, portion: '2 Pcs + Butter & Curd', prepTime: 12,
        description: 'Hot tandoori stuffed potato flatbreads served with white butter and fresh mountain curd.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-5', qty: 0.2 }, { invId: 'inv-3', qty: 0.1 }]
      },
      {
        id: 'm-4', name: 'Pahadi Masala Omelette & Toast', category: 'Breakfast', price: 130, costPrice: 38,
        veg: false, available: true, portion: '3 Eggs + 2 Toasts', prepTime: 10,
        description: 'Fluffy 3-egg masala omelette with green chillies, coriander, and buttered toast.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-4', qty: 0.15 }]
      },
      {
        id: 'm-5', name: 'Kadai Paneer', category: 'North Indian', price: 260, costPrice: 95,
        veg: true, available: true, portion: 'Full Bowl', prepTime: 16,
        description: 'Fresh cottage cheese tossed with bell peppers, onions, and freshly ground kadai spices.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-3', qty: 0.25 }, { invId: 'inv-1', qty: 0.2 }]
      },
      {
        id: 'm-6', name: 'Dal Tadka & Jeera Rice', category: 'Veg', price: 210, costPrice: 55,
        veg: true, available: true, portion: 'Combo Bowl', prepTime: 15,
        description: 'Comforting yellow lentils tempered with garlic and cumin, paired with basmati jeera rice.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-5', qty: 0.25 }, { invId: 'inv-6', qty: 0.03 }]
      },
      {
        id: 'm-7', name: 'Pahadi Chicken Curry', category: 'Non-Veg', price: 340, costPrice: 135,
        veg: false, available: true, portion: '4 Pieces', prepTime: 25,
        description: 'Homestyle bone-in mountain chicken simmered in roasted whole spices and onion-tomato gravy.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-4', qty: 0.35 }, { invId: 'inv-1', qty: 0.15 }]
      },
      {
        id: 'm-8', name: 'Tandoori Butter Roti (2 Pcs)', category: 'North Indian', price: 60, costPrice: 15,
        veg: true, available: true, portion: '2 Pieces', prepTime: 8,
        description: 'Crisp whole-wheat rotis baked fresh in the clay oven and brushed with butter.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-5', qty: 0.12 }]
      },
      {
        id: 'm-9', name: 'Crispy Veg Pakora Platter', category: 'Snacks', price: 150, costPrice: 40,
        veg: true, available: true, portion: '8 Pieces', prepTime: 12,
        description: 'Assorted mountain vegetable fritters served hot with mint-coriander chutney.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-1', qty: 0.2 }, { invId: 'inv-5', qty: 0.1 }]
      },
      {
        id: 'm-10', name: 'Pahadi Ginger Cardamom Tea', category: 'Tea & Coffee', price: 50, costPrice: 12,
        veg: true, available: true, portion: '180 ml Cup', prepTime: 6,
        description: 'Steaming milk tea brewed with crushed fresh ginger and green cardamom.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-3', qty: 0.1 }, { invId: 'inv-6', qty: 0.02 }]
      },
      {
        id: 'm-11', name: 'Fresh Mint Lemon Soda', category: 'Beverages', price: 80, costPrice: 18,
        veg: true, available: true, portion: '300 ml Glass', prepTime: 5,
        description: 'Chilled sparkling mountain lime cooler with crushed Himalayan mint.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-7', qty: 1 }]
      },
      {
        id: 'm-12', name: 'Hot Gulab Jamun (2 Pcs)', category: 'Desserts', price: 90, costPrice: 25,
        veg: true, available: true, portion: '2 Pieces', prepTime: 5,
        description: 'Soft khoya dumplings soaked in warm saffron-cardamom syrup.',
        image: 'assets/images/himachali-dining.jpg',
        recipe: [{ invId: 'inv-3', qty: 0.08 }]
      }
    ],

    tables: [
      { id: 'T1', name: 'Table 1', seats: 2, status: 'Available', currentOrderId: null, assignedWaiter: 'Karan Negi' },
      { id: 'T2', name: 'Table 2', seats: 4, status: 'Occupied', currentOrderId: 'ORD-301', assignedWaiter: 'Karan Negi' },
      { id: 'T3', name: 'Table 3', seats: 6, status: 'Available', currentOrderId: null, assignedWaiter: 'Karan Negi' },
      { id: 'T4', name: 'Table 4', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Karan Negi' },
      { id: 'T5', name: 'Table 5', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Karan Negi' },
      { id: 'T6', name: 'Table 6', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Karan Negi' },
      { id: 'T7', name: 'Table 7', seats: 8, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' },
      { id: 'T8', name: 'Table 8', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' },
      { id: 'T9', name: 'Table 9', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' },
      { id: 'T10', name: 'Table 10', seats: 2, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' },
      { id: 'T11', name: 'Table 11', seats: 10, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' },
      { id: 'T12', name: 'Table 12', seats: 4, status: 'Available', currentOrderId: null, assignedWaiter: 'Sunil Thakur' }
    ],

    orders: [
      {
        id: 'ORD-301',
        kotNo: 103,
        mode: 'Dine-In',
        tableId: 'T2',
        roomNo: null,
        bookingId: null,
        customerName: 'Dine-in Guest',
        items: [
          { itemId: 'm-1', name: 'Chamba Rajma Madra', qty: 1, price: 240, notes: 'Medium spice', ready: true },
          { itemId: 'm-8', name: 'Tandoori Butter Roti (2 Pcs)', qty: 2, price: 60, notes: '', ready: false }
        ],
        subtotal: 360,
        discount: 0,
        tax: 18,
        total: 378,
        status: 'Preparing',
        paymentStatus: 'Pending',
        paymentMethod: null,
        inventoryDeducted: true,
        createdAt: nowISO(),
        acceptedAt: nowISO()
      },
      {
        id: 'ORD-302',
        kotNo: 104,
        mode: 'Room Service',
        tableId: null,
        roomNo: '301',
        bookingId: 'HG-1001',
        customerName: 'Rohit Goyal',
        items: [
          { itemId: 'm-10', name: 'Pahadi Ginger Cardamom Tea', qty: 2, price: 50, notes: 'Less sugar', ready: false },
          { itemId: 'm-9', name: 'Crispy Veg Pakora Platter', qty: 1, price: 150, notes: 'Extra mint chutney', ready: false }
        ],
        subtotal: 250,
        discount: 0,
        tax: 13,
        total: 263,
        status: 'New',
        paymentStatus: 'Room Bill',
        paymentMethod: 'Room Folio',
        inventoryDeducted: false,
        createdAt: nowISO()
      },
      {
        id: 'ORD-206',
        kotNo: 106,
        mode: 'Dine-In',
        tableId: 'T4',
        roomNo: null,
        bookingId: null,
        customerName: 'Amit Verma',
        items: [
          { itemId: 'm-4', name: 'Paneer Kali Mirch Tikka', qty: 2, price: 340, notes: 'Extra crispy', ready: true },
          { itemId: 'm-8', name: 'Butter Naan', qty: 2, price: 50, notes: '', ready: true }
        ],
        subtotal: 780,
        discount: 50,
        tax: 36.5,
        total: 730,
        status: 'Completed',
        paymentStatus: 'Paid',
        paymentMethod: 'Cash',
        inventoryDeducted: true,
        createdAt: todayStr(0) + 'T18:26:39.000Z',
        settledAt: todayStr(0) + 'T18:26:39.000Z'
      },
      {
        id: 'ORD-205',
        kotNo: 105,
        mode: 'Dine-In',
        tableId: 'T1',
        roomNo: null,
        bookingId: null,
        customerName: 'Dr. Rajesh Sharma',
        items: [
          { itemId: 'm-3', name: 'Himachali Paneer Malai Kofta', qty: 2, price: 380, notes: 'Mild gravy', ready: true },
          { itemId: 'm-8', name: 'Garlic Butter Roti', qty: 3, price: 70, notes: '', ready: true }
        ],
        subtotal: 970,
        discount: 0,
        tax: 48.5,
        total: 970,
        status: 'Completed',
        paymentStatus: 'Paid',
        paymentMethod: 'Cash',
        inventoryDeducted: true,
        createdAt: todayStr(0) + 'T18:25:52.000Z',
        settledAt: todayStr(0) + 'T18:25:52.000Z'
      },
      {
        id: 'ORD-202',
        kotNo: 102,
        mode: 'Takeaway',
        tableId: null,
        roomNo: null,
        bookingId: null,
        customerName: 'Pahadi Travellers',
        items: [
          { itemId: 'm-5', name: 'Butter Chicken & Rice Bowl', qty: 2, price: 320, notes: 'Pack tightly', ready: true },
          { itemId: 'm-8', name: 'Tandoori Roti (4 Pcs)', qty: 1, price: 50, notes: '', ready: true }
        ],
        subtotal: 690,
        discount: 0,
        tax: 34.5,
        total: 690,
        status: 'Completed',
        paymentStatus: 'Paid',
        paymentMethod: 'UPI',
        inventoryDeducted: true,
        createdAt: todayStr(0) + 'T11:49:48.000Z',
        settledAt: todayStr(0) + 'T11:49:48.000Z'
      }
    ],

    housekeepingTasks: [
      {
        id: 'HK-1', roomNo: '304', type: 'Checkout Cleaning', priority: 'High',
        assignedTo: 'Sunita Devi', status: 'Pending', dueTime: '01:00 PM',
        checklist: { bathroom: false, bedsheet: false, towels: false, toiletries: false, inspection: false },
        notes: 'Guest checked out at 10:45 AM', supervisorApproved: false
      },
      {
        id: 'HK-2', roomNo: '301', type: 'Stayover Refresh', priority: 'Normal',
        assignedTo: 'Sunita Devi', status: 'Completed', dueTime: '11:30 AM',
        checklist: { bathroom: true, bedsheet: true, towels: true, toiletries: true, inspection: true },
        notes: 'Towels & water replenished', supervisorApproved: true
      }
    ],

    serviceRequests: [
      {
        id: 'SR-1', roomNo: '301', category: 'Water', department: 'Housekeeping',
        title: '2 Packaged Drinking Water Bottles', priority: 'Normal', status: 'New',
        assignedTo: 'Sunita Devi', slaMinutes: 15, notes: 'Deliver to Room 301', createdAt: nowISO()
      },
      {
        id: 'SR-2', roomNo: '303', category: 'Travel Desk', department: 'Reception',
        title: 'Taxi Inquiry for Khajjiar Tomorrow 9 AM', priority: 'Normal', status: 'Assigned',
        assignedTo: 'Priya (Reception)', slaMinutes: 30, notes: 'Round trip sedan quote requested', createdAt: nowISO()
      }
    ],

    maintenanceTickets: [
      {
        id: 'MT-1', roomNo: '405', category: 'Geyser / Hot Water', equipment: 'Bathroom Geyser 405',
        issue: 'Thermostat inspection and descaling', priority: 'Medium',
        status: 'In Progress', assignedTo: 'Rakesh (Tech)', cost: 450,
        blocksRoom: true, createdAt: yesterday
      }
    ],

    inventory: [
      { id: 'inv-1', name: 'Fresh Vegetables (Mixed)', category: 'Vegetables', stock: 24, unit: 'kg', minStock: 8, costPerUnit: 60, supplierId: 'sup-1', expiry: todayStr(4) },
      { id: 'inv-2', name: 'Seasonal Fruits', category: 'Fruits', stock: 12, unit: 'kg', minStock: 4, costPerUnit: 110, supplierId: 'sup-1', expiry: todayStr(5) },
      { id: 'inv-3', name: 'Dairy (Milk, Curd, Paneer)', category: 'Dairy', stock: 18, unit: 'kg/L', minStock: 6, costPerUnit: 95, supplierId: 'sup-2', expiry: todayStr(2) },
      { id: 'inv-4', name: 'Fresh Chicken & Eggs', category: 'Meat', stock: 10, unit: 'kg', minStock: 4, costPerUnit: 240, supplierId: 'sup-2', expiry: todayStr(2) },
      { id: 'inv-5', name: 'Basmati Rice & Wheat Flour', category: 'Grains and Flour', stock: 45, unit: 'kg', minStock: 15, costPerUnit: 58, supplierId: 'sup-3', expiry: todayStr(90) },
      { id: 'inv-6', name: 'Whole Spices & Ghee', category: 'Spices', stock: 9, unit: 'kg', minStock: 3, costPerUnit: 420, supplierId: 'sup-3', expiry: todayStr(120) },
      { id: 'inv-7', name: 'Packaged Beverages & Soda', category: 'Beverages', stock: 48, unit: 'bottles', minStock: 15, costPerUnit: 18, supplierId: 'sup-4', expiry: todayStr(60) },
      { id: 'inv-8', name: 'Packaged Water (1L)', category: 'Packaged Goods', stock: 72, unit: 'bottles', minStock: 24, costPerUnit: 10, supplierId: 'sup-4', expiry: todayStr(180) },
      { id: 'inv-9', name: 'Floor & Bath Disinfectant', category: 'Cleaning Materials', stock: 14, unit: 'L', minStock: 5, costPerUnit: 140, supplierId: 'sup-4', expiry: todayStr(180) },
      { id: 'inv-10', name: 'Guest Toiletries Kit', category: 'Toiletries', stock: 38, unit: 'kits', minStock: 15, costPerUnit: 28, supplierId: 'sup-4', expiry: todayStr(365) },
      { id: 'inv-11', name: 'Fresh Bath Towels & Linens', category: 'Linen', stock: 30, unit: 'sets', minStock: 10, costPerUnit: 450, supplierId: 'sup-4', expiry: null },
      { id: 'inv-12', name: 'LED Bulbs & Plumbing Spares', category: 'Maintenance Supplies', stock: 16, unit: 'pcs', minStock: 5, costPerUnit: 120, supplierId: 'sup-4', expiry: null }
    ],

    suppliers: [
      { id: 'sup-1', name: 'Chamba Valley Fresh Produce', contact: '+91 94181 22334', category: 'Vegetables & Fruits', balance: 0 },
      { id: 'sup-2', name: 'Pahadi Dairy & Poultry Co.', contact: '+91 98162 77889', category: 'Dairy & Meat', balance: 2400 },
      { id: 'sup-3', name: 'Pathankot Wholesale Grains', contact: '+91 98761 44556', category: 'Grains & Spices', balance: 0 },
      { id: 'sup-4', name: 'Himachal Hospitality Supplies', contact: '+91 94180 99881', category: 'Beverages, Linen & Housekeeping', balance: 1800 }
    ],

    expenses: [
      { id: 'EXP-1', date: today, category: 'Food Purchases', desc: 'Morning fresh vegetables & dairy delivery', amount: 1850, method: 'Cash', recordedBy: 'Manager' },
      { id: 'EXP-2', date: yesterday, category: 'Electricity', desc: 'Monthly HPSEBL power bill installment', amount: 4200, method: 'Bank/UPI', recordedBy: 'Owner' },
      { id: 'EXP-3', date: yesterday, category: 'Maintenance', desc: 'AC 301 filter & coil servicing material', amount: 450, method: 'Cash', recordedBy: 'Rakesh (Tech)' }
    ],

    employees: [
      { id: 'emp-1', name: 'Priya Thakur', role: 'Receptionist', mobile: '9816000001', pin: '1111', shift: 'Morning (7 AM – 3 PM)', salary: 16000, status: 'On Duty', lastCheckIn: today + ' 07:02 AM', active: true },
      { id: 'emp-2', name: 'Arjun Verma', role: 'Manager', mobile: '9816000002', pin: '2222', shift: 'Day (9 AM – 7 PM)', salary: 26000, status: 'On Duty', lastCheckIn: today + ' 08:55 AM', active: true },
      { id: 'emp-8', name: 'Vikram Chauhan', role: 'Restaurant Manager', mobile: '9816000008', pin: '8888', shift: 'Full Day (11 AM – 11 PM)', salary: 24000, status: 'On Duty', lastCheckIn: today + ' 10:45 AM', assignedSection: 'Dining Hall & Bar', active: true },
      { id: 'emp-9', name: 'Pooja Sharma', role: 'Cashier', mobile: '9816000009', pin: '9999', shift: 'Day (10 AM – 10 PM)', salary: 16500, status: 'On Duty', lastCheckIn: today + ' 09:50 AM', assignedStation: 'Billing Counter POS-1', active: true },
      { id: 'emp-5', name: 'Karan Negi', role: 'Waiter', mobile: '9816000005', pin: '5555', shift: 'Lunch & Dinner (11 AM – 11 PM)', salary: 14500, status: 'On Duty', lastCheckIn: today + ' 11:00 AM', assignedTables: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'], active: true },
      { id: 'emp-10', name: 'Sunil Thakur', role: 'Waiter', mobile: '9816000010', pin: '1010', shift: 'Evening (3 PM – 11 PM)', salary: 14000, status: 'On Duty', lastCheckIn: today + ' 03:00 PM', assignedTables: ['T7', 'T8', 'T9', 'T10', 'T11', 'T12'], active: true },
      { id: 'emp-3', name: 'Chef Mahender', role: 'Chef', mobile: '9816000003', pin: '3333', shift: 'Kitchen (7 AM – 10 PM)', salary: 22000, status: 'On Duty', lastCheckIn: today + ' 06:50 AM', assignedStation: 'Tandoor & Curry Station', active: true },
      { id: 'emp-4', name: 'Sunita Devi', role: 'Housekeeping', mobile: '9816000004', pin: '4444', shift: 'Morning (8 AM – 4 PM)', salary: 13000, status: 'On Duty', lastCheckIn: today + ' 07:58 AM', active: true },
      { id: 'emp-6', name: 'Rakesh Kumar', role: 'Maintenance', mobile: '9816000006', pin: '6666', shift: 'Day (9 AM – 5 PM)', salary: 15000, status: 'On Duty', lastCheckIn: today + ' 09:00 AM', active: true },
      { id: 'emp-7', name: 'Suresh Gupta', role: 'Accountant', mobile: '9816000007', pin: '7777', shift: 'Day (10 AM – 6 PM)', salary: 20000, status: 'Off Duty', lastCheckIn: yesterday + ' 10:00 AM', active: true }
    ],

    shiftClosings: [],
    nightAudits: [],
    feedback: [
      { id: 'fb-1', guestName: 'Rohit Goyal', rating: 5, comment: 'Every thing is best: Rooms, Services, Location, Staff. The view from the room window was fantastic.', date: yesterday, source: 'Google' },
      { id: 'fb-2', guestName: 'Pooja Sharma', rating: 5, comment: 'Meal served was yummy! Very clean hotel with bright interiors and helpful staff.', date: yesterday, source: 'Google' },
      { id: 'fb-3', guestName: 'Amit Kumar', rating: 5, comment: 'Good room, good service, I love Chamba! Highway parking makes it super easy.', date: yesterday, source: 'Google' }
    ],

    automationRules: [
      { id: 'ar-1', event: 'New booking', action: 'Notify reception', enabled: true },
      { id: 'ar-2', event: 'Booking confirmed', action: 'Send WhatsApp/Digital confirmation', enabled: true },
      { id: 'ar-3', event: 'Guest check-in', action: 'Activate room QR portal', enabled: true },
      { id: 'ar-4', event: 'Food order placed', action: 'Send KOT to kitchen display', enabled: true },
      { id: 'ar-5', event: 'Food ready', action: 'Notify service staff', enabled: true },
      { id: 'ar-6', event: 'Checkout', action: 'Create housekeeping task', enabled: true },
      { id: 'ar-7', event: 'Low stock', action: 'Alert manager & owner', enabled: true },
      { id: 'ar-8', event: 'Maintenance reported', action: 'Notify maintenance & update board', enabled: true },
      { id: 'ar-9', event: 'Payment overdue', action: 'Notify reception', enabled: true },
      { id: 'ar-10', event: 'Checkout completed', action: 'Send feedback request', enabled: true }
    ],

    notifications: [
      { id: 'ntf-1', target: 'Kitchen', message: 'New Room Service Order #ORD-302 from Room 301', time: nowISO(), read: false },
      { id: 'ntf-2', target: 'Reception', message: 'Vikramjit Singh (HG-1003) arriving at 05:30 PM for Room 401', time: nowISO(), read: false }
    ],

    auditLogs: [
      { id: 'aud-1', time: nowISO(), actor: 'System', role: 'OS', action: 'INIT', detail: 'Hotel Gangadhar OS initialized with 10-room live inventory' }
    ]
  };
}

class HotelStore {
  constructor() {
    this.listeners = new Set();
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
    this.state = this.load();

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'STATE_UPDATED') {
          this.state = this.load();
          this.notify(ev.data.meta);
        }
      };
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        this.state = this.load();
        this.notify({ source: 'storage' });
      }
    });
  }

  load() {
    try {
      localStorage.removeItem('hotel_gangadhar_os_v1');
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = createInitialState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      const parsed = JSON.parse(raw);
      if (parsed?.rooms?.some(r => r.roomNo === '101' || r.roomNo === '201')) {
        const init = createInitialState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      if (Array.isArray(parsed?.employees)) {
        parsed.employees.forEach(emp => {
          if (!Array.isArray(emp.permissions)) {
            emp.permissions = [...(ROLE_DEFAULT_PERMISSIONS[emp.role] || ['dashboard'])];
          }
        });
      }
      if (!Array.isArray(parsed?.tables) || parsed.tables.length < 12) {
        const fullTables = createInitialState().tables;
        const existingMap = new Map((parsed.tables || []).map(t => [t.id, t]));
        parsed.tables = fullTables.map(ft => existingMap.get(ft.id) || ft);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); } catch (_) {}
      }
      return parsed;
    } catch (e) {
      console.error('Failed to load store, resetting:', e);
      const init = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }
  }

  save(meta = {}) {
    this.state.meta.lastUpdated = nowISO();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    if (this.channel) {
      this.channel.postMessage({ type: 'STATE_UPDATED', meta });
    }
    this.notify(meta);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(meta = {}) {
    this.listeners.forEach((fn) => {
      try { fn(this.state, meta); } catch (err) { console.error(err); }
    });
  }

  resetDemoData() {
    this.state = createInitialState();
    this.save({ action: 'RESET' });
  }

  logAudit(actor, role, action, detail) {
    this.state.auditLogs.unshift({
      id: 'aud-' + Date.now() + '-' + Math.floor(Math.random() * 100),
      time: nowISO(),
      actor: actor || 'System',
      role: role || 'Staff',
      action,
      detail
    });
    if (this.state.auditLogs.length > 300) {
      this.state.auditLogs.length = 300;
    }
  }

  pushNotification(target, message) {
    this.state.notifications.unshift({
      id: 'ntf-' + Date.now() + '-' + Math.floor(Math.random() * 100),
      target,
      message,
      time: nowISO(),
      read: false
    });
    if (this.state.notifications.length > 80) {
      this.state.notifications.length = 80;
    }
  }

  // Clean expired holds
  pruneHolds() {
    const now = Date.now();
    const before = this.state.holds.length;
    this.state.holds = this.state.holds.filter(h => new Date(h.expiresAt).getTime() > now);
    if (this.state.holds.length !== before) {
      this.save({ action: 'PRUNE_HOLDS' });
    }
  }

  // Real-time overlap check (prevents double bookings & respects holds + maintenance)
  isRoomAvailable(roomNo, checkIn, checkOut, excludeBookingId = null) {
    const room = this.state.rooms.find(r => r.roomNo === roomNo);
    if (!room) return false;
    if (room.status === 'OutOfOrder' || room.status === 'Maintenance') return false;

    const reqStart = new Date(checkIn).getTime();
    const reqEnd = new Date(checkOut).getTime();
    if (isNaN(reqStart) || isNaN(reqEnd) || reqEnd <= reqStart) return false;

    // Check active bookings
    const conflictBooking = this.state.bookings.some(b => {
      if (b.id === excludeBookingId) return false;
      if (['Cancelled', 'NoShow', 'CheckedOut'].includes(b.status)) return false;
      if (b.roomNo !== roomNo) return false;
      const bStart = new Date(b.checkIn).getTime();
      const bEnd = new Date(b.checkOut).getTime();
      return reqStart < bEnd && reqEnd > bStart;
    });
    if (conflictBooking) return false;

    // Check active holds
    const now = Date.now();
    const conflictHold = this.state.holds.some(h => {
      if (new Date(h.expiresAt).getTime() <= now) return false;
      if (h.roomNo !== roomNo) return false;
      const hStart = new Date(h.checkIn).getTime();
      const hEnd = new Date(h.checkOut).getTime();
      return reqStart < hEnd && reqEnd > hStart;
    });
    return !conflictHold;
  }

  getAvailableRooms(roomTypeId, checkIn, checkOut) {
    return this.state.rooms.filter(r => {
      if (roomTypeId && roomTypeId !== 'all' && r.typeId !== roomTypeId) return false;
      return this.isRoomAvailable(r.roomNo, checkIn, checkOut);
    });
  }

  createHold(roomNo, checkIn, checkOut, sessionId) {
    this.pruneHolds();
    if (!this.isRoomAvailable(roomNo, checkIn, checkOut)) return null;
    const mins = this.state.settings.holdDurationMinutes || 10;
    const hold = {
      id: 'hold-' + Date.now(),
      roomNo,
      checkIn,
      checkOut,
      sessionId,
      expiresAt: new Date(Date.now() + mins * 60000).toISOString()
    };
    this.state.holds.push(hold);
    this.save({ action: 'CREATE_HOLD' });
    return hold;
  }

  releaseHold(holdId) {
    this.state.holds = this.state.holds.filter(h => h.id !== holdId);
    this.save({ action: 'RELEASE_HOLD' });
  }
}

export const store = new HotelStore();
export { todayStr, nowISO };
