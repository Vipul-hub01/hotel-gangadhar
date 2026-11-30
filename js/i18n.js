/**
 * HOTEL GANGADHAR OS — ENGLISH / HINDI BILINGUAL DICTIONARY
 */

export const TRANSLATIONS = {
  en: {
    nav_rooms: 'Rooms',
    nav_dining: 'Restaurant',
    nav_explore: 'Explore',
    nav_mybookings: 'My Stay',
    nav_roomportal: 'Room Portal',
    nav_staff: 'Staff Portal',
    nav_owner: 'Owner Dashboard',
    book_now: 'Book Now →',
    check_in: 'Check-In',
    check_out: 'Check-Out',
    adults: 'Adults',
    children: 'Children',
    rooms: 'Rooms',
    category: 'Room Category',
    check_availability: 'Check Availability',
    rooms_heading: 'Featured Rooms & Suites',
    dining_heading: 'In-House Himachali Kitchen & Ordering',
    explore_heading: 'Explore Chamba, Khajjiar & Dalhousie',
    reviews_heading: 'Verified Guest Reviews (4.9 ★)',
    location_heading: 'Highway Location & Direct Contact',
    my_bookings_heading: 'Guest Booking Portal & Digital Check-In',
    checkout_heading: 'Guest Checkout & Consolidated Folio'
  },
  hi: {
    nav_rooms: 'कमरे',
    nav_dining: 'रेस्तरां',
    nav_explore: 'भ्रमण',
    nav_mybookings: 'मेरी बुकिंग',
    nav_roomportal: 'रूम पोर्टल',
    nav_staff: 'स्टाफ पोर्टल',
    nav_owner: 'मालिक डैशबोर्ड',
    book_now: 'बुक करें →',
    check_in: 'चेक-इन',
    check_out: 'चेक-आउट',
    adults: 'वयस्क',
    children: 'बच्चे',
    rooms: 'कमरे',
    category: 'कमरे की श्रेणी',
    check_availability: 'उपलब्धता जांचें',
    rooms_heading: 'प्रमुख कमरे और सुइट्स',
    dining_heading: 'हिमाचली रसोई और ऑनलाइन ऑर्डर',
    explore_heading: 'चंबा, खज्जियार और डलहौज़ी की सैर',
    reviews_heading: 'सत्यापित अतिथि समीक्षाएं (4.9 ★)',
    location_heading: 'स्थान और सीधा संपर्क',
    my_bookings_heading: 'मेहमान बुकिंग पोर्टल और डिजिटल चेक-इन',
    checkout_heading: 'अतिथि चेक-आउट और संपूर्ण बिल'
  }
};

export function applyLanguage(lang) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  localStorage.setItem('hg_lang', lang);
}
