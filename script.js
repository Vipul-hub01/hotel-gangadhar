/**
 * HOTEL GANGADHAR — FULL-WEBSITE 300-FRAME CINEMATIC SCROLLING BACKGROUND
 * High-performance 300-Frame WebP fixed canvas sequencer that scrubs across
 * the full page scroll height (from Hero to Footer), with progressive streaming,
 * 60fps sub-pixel lerp interpolation, Web Audio soundscape, and WhatsApp booking engine.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initial State & Elements
  const TOTAL_FRAMES = 300;
  const canvas = document.getElementById('scroll-canvas');
  const ctx = canvas.getContext('2d');
  const loader = document.getElementById('canvas-loader');
  const loaderPct = document.getElementById('loader-pct');
  const hudChNum = document.getElementById('hud-chapter-num');
  const hudChName = document.getElementById('hud-chapter-name');
  const hudProgressFill = document.getElementById('hud-progress-fill');
  const scrollHint = document.getElementById('scroll-hint');
  const nav = document.getElementById('main-nav');

  // 6 Cinematic Chapters Mapped Across the Entire Website Scroll Journey
  const CHAPTERS = [
    { num: "CHAPTER 01", name: "ALPINE MEADOWS", minProg: 0.0, maxProg: 0.16 },
    { num: "CHAPTER 02", name: "MISTY RIDGE FLIGHT", minProg: 0.16, maxProg: 0.33 },
    { num: "CHAPTER 03", name: "CHAMBA VALLEY DEPTHS", minProg: 0.33, maxProg: 0.50 },
    { num: "CHAPTER 04", name: "PIR PANJAL HORIZON", minProg: 0.50, maxProg: 0.67 },
    { num: "CHAPTER 05", name: "SNOW-CAPPED PEAKS", minProg: 0.67, maxProg: 0.84 },
    { num: "CHAPTER 06", name: "HIMALAYAN PANORAMA", minProg: 0.84, maxProg: 1.0 }
  ];

  // Master Chapter Fallback Keyframes
  const fallbackImages = [
    "assets/images/drone-hero-start.webp",
    "assets/images/drone-hero-mid.webp",
    "assets/images/real-room-orange.webp",
    "assets/images/himachali-dining.jpg",
    "assets/images/drone-hero-peaks.webp",
    "assets/images/real-exterior-night.webp"
  ].map(src => {
    const img = new Image();
    img.src = src;
    return img;
  });

  // Frame Cache & Scrubbing State
  const frames = new Array(TOTAL_FRAMES + 1);
  let loadedCount = 0;
  let targetFrame = 1;
  let currentFrame = 1;

  // Set Current Year in Footer
  const curYearEl = document.getElementById('cur-year');
  if (curYearEl) curYearEl.textContent = new Date().getFullYear();

  // =========================================================================
  // 2. CANVAS RESIZING (HiDPI RETINA SUPPORT & INSTANT FIRST PAINT)
  // =========================================================================
  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderFrame(Math.round(currentFrame));
  }
  window.addEventListener('resize', resizeCanvas);

  // Instant First Paint with drone-hero-start.webp
  const initialHeroImg = new Image();
  initialHeroImg.src = "assets/images/drone-hero-start.webp";
  initialHeroImg.onload = () => {
    resizeCanvas();
    drawFallbackImage(initialHeroImg);
  };

  function drawFallbackImage(img) {
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const screenAspect = w / h;

    let renderW, renderH, offsetX, offsetY;

    if (screenAspect > imgAspect) {
      renderW = w;
      renderH = w / imgAspect;
      offsetX = 0;
      offsetY = (h - renderH) / 2;
    } else {
      renderH = h;
      renderW = h * imgAspect;
      offsetX = (w - renderW) / 2;
      offsetY = 0;
    }

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, offsetX, offsetY, renderW, renderH);
  }

  // =========================================================================
  // 3. PROGRESSIVE FRAME STREAMING ENGINE (300 FRAMES)
  // =========================================================================
  function preloadFrames() {
    // Priority Tier 1: First 30 frames for immediate interactive start
    loadFrameBatch(1, 30, () => {
      // Tier 2: Next 70 frames
      loadFrameBatch(31, 100, () => {
        // Tier 3: Remaining 200 frames in background
        loadFrameBatch(101, TOTAL_FRAMES, () => {
          console.log("All 300 cinematic frames loaded into GPU memory!");
        });
      });
    });
  }

  function loadFrameBatch(start, end, onComplete) {
    let batchLoaded = 0;
    const batchTotal = end - start + 1;

    for (let i = start; i <= end; i++) {
      const img = new Image();
      const frameNum = String(i).padStart(3, '0');
      img.src = `assets/frames/frame_${frameNum}.webp`;

      img.onload = () => {
        loadedCount++;
        batchLoaded++;
        const pct = Math.min(100, Math.round((loadedCount / TOTAL_FRAMES) * 100));
        if (loaderPct) loaderPct.textContent = `${pct}%`;

        if (i === 1) {
          renderFrame(1);
        }

        if (loadedCount >= 15 && loader) {
          loader.style.opacity = '0';
          setTimeout(() => { loader.style.display = 'none'; }, 400);
        }

        if (batchLoaded === batchTotal && onComplete) {
          onComplete();
        }
      };

      img.onerror = () => {
        loadedCount++;
        batchLoaded++;
        if (batchLoaded === batchTotal && onComplete) {
          onComplete();
        }
      };

      frames[i] = img;
    }
  }

  // =========================================================================
  // 4. FRAME RENDERING (HIGH-PERFORMANCE COVER MATH)
  // =========================================================================
  function renderFrame(frameIndex) {
    let img = frames[frameIndex];

    // Fallback if target frame is still decoding
    if (!img || !img.complete || img.naturalWidth === 0) {
      // Find nearest loaded frame
      for (let offset = 1; offset <= 20; offset++) {
        const lower = frames[frameIndex - offset];
        if (lower && lower.complete && lower.naturalWidth > 0) {
          img = lower;
          break;
        }
        const higher = frames[frameIndex + offset];
        if (higher && higher.complete && higher.naturalWidth > 0) {
          img = higher;
          break;
        }
      }
      if (!img || !img.complete) {
        const chIdx = Math.min(Math.floor(((frameIndex - 1) / TOTAL_FRAMES) * CHAPTERS.length), CHAPTERS.length - 1);
        img = fallbackImages[chIdx] || initialHeroImg;
      }
    }

    if (!img || !img.complete || img.naturalWidth === 0) return;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;

    const imgAspect = img.naturalWidth / img.naturalHeight;
    const screenAspect = w / h;

    let renderW, renderH, offsetX, offsetY;

    if (screenAspect > imgAspect) {
      renderW = w;
      renderH = w / imgAspect;
      offsetX = 0;
      offsetY = (h - renderH) / 2;
    } else {
      renderH = h;
      renderW = h * imgAspect;
      offsetX = (w - renderW) / 2;
      offsetY = 0;
    }

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, offsetX, offsetY, renderW, renderH);
  }

  // =========================================================================
  // 5. FULL-WEBSITE SCROLL PROGRESS SCRUBBER (0% -> 100% ACROSS ENTIRE PAGE)
  // =========================================================================
  function calculateScrollProgress() {
    const docHeight = document.documentElement.scrollHeight || document.body.scrollHeight;
    const winHeight = window.innerHeight || 800;
    const totalScrollable = Math.max(1, docHeight - winHeight);
    const currentScrolled = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;

    let progress = currentScrolled / totalScrollable;
    progress = Math.max(0, Math.min(1, progress));

    // Map 0 -> 1 progress across the entire page to frame 1 -> 300
    targetFrame = 1 + progress * (TOTAL_FRAMES - 1);

    if (hudProgressFill) {
      hudProgressFill.style.width = `${progress * 100}%`;
    }

    if (scrollHint) {
      if (progress > 0.02) {
        scrollHint.style.opacity = '0';
      } else {
        scrollHint.style.opacity = '0.85';
      }
    }

    // Determine current visual chapter milestone
    for (let i = 0; i < CHAPTERS.length; i++) {
      const ch = CHAPTERS[i];
      if (progress >= ch.minProg && (progress <= ch.maxProg || i === CHAPTERS.length - 1)) {
        if (hudChNum) hudChNum.textContent = ch.num;
        if (hudChName) hudChName.textContent = ch.name;
        break;
      }
    }
  }

  // Silky 60fps Lerp animation loop
  function animationLoop() {
    const diff = targetFrame - currentFrame;
    if (Math.abs(diff) > 0.005) {
      currentFrame += diff * 0.16;
      renderFrame(Math.round(currentFrame));
    }
    requestAnimationFrame(animationLoop);
  }

  // Active Scroll Listener for Dynamic Background Video Scrubbing
  window.addEventListener('scroll', () => {
    calculateScrollProgress();

    if (window.scrollY > 40) {
      nav.classList.add('scrolled');
    } else {
      nav.classList.remove('scrolled');
    }
  }, { passive: true });

  // =========================================================================
  // 6. SCROLL REVEAL INTERSECTION OBSERVER & MICRO-PARALLAX ENGINE
  // =========================================================================
  const revealElements = document.querySelectorAll('[data-reveal]');
  
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      });
    }, {
      root: null,
      rootMargin: '0px 0px -60px 0px',
      threshold: 0.1
    });

    revealElements.forEach(el => revealObserver.observe(el));
  } else {
    revealElements.forEach(el => el.classList.add('revealed'));
  }

  // Subtle floating motion for badges
  const parallaxBadges = document.querySelectorAll('.parallax-badge');
  window.addEventListener('scroll', () => {
    if (parallaxBadges.length > 0) {
      const scrollY = window.scrollY || window.pageYOffset;
      parallaxBadges.forEach((badge, idx) => {
        const floatOffset = Math.sin((scrollY + idx * 100) * 0.004) * 6;
        badge.style.transform = `translateY(${floatOffset}px)`;
      });
    }
  }, { passive: true });

  // =========================================================================
  // 7. WEB AUDIO AMBIENT SOUNDSCAPE SYNTHESIZER (PINE WIND & MOUNTAIN STREAM)
  // =========================================================================
  const soundBtn = document.getElementById('soundscape-toggle');
  let audioCtx = null;
  let isSoundOn = false;
  let masterGain = null;
  let windNoiseNode = null;

  function initSoundscape() {
    if (audioCtx) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.01, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);

      const bufferSize = audioCtx.sampleRate * 2;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        output[i] *= 0.035;
        b6 = white * 0.115926;
      }

      windNoiseNode = audioCtx.createBufferSource();
      windNoiseNode.buffer = noiseBuffer;
      windNoiseNode.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, audioCtx.currentTime);

      windNoiseNode.connect(filter);
      filter.connect(masterGain);
      windNoiseNode.start();
    } catch (e) {
      console.warn("Web Audio not supported or blocked:", e);
    }
  }

  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      initSoundscape();
      if (!audioCtx) return;

      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const iconOff = soundBtn.querySelector('.sound-off');
      const iconOn = soundBtn.querySelector('.sound-on');

      if (!isSoundOn) {
        masterGain.gain.setTargetAtTime(0.12, audioCtx.currentTime, 0.4);
        isSoundOn = true;
        soundBtn.classList.add('playing');
        if (iconOff) iconOff.classList.add('hidden');
        if (iconOn) iconOn.classList.remove('hidden');
      } else {
        masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.3);
        isSoundOn = false;
        soundBtn.classList.remove('playing');
        if (iconOff) iconOff.classList.remove('hidden');
        if (iconOn) iconOn.classList.add('hidden');
      }
    });
  }

  // =========================================================================
  // 7. ROOM TABS FILTER
  // =========================================================================
  const roomTabs = document.querySelectorAll('.room-tab');
  const roomCards = document.querySelectorAll('.room-card');

  roomTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      roomTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const target = tab.getAttribute('data-target');

      roomCards.forEach(card => {
        if (target === 'suite-all') {
          card.style.display = 'flex';
        } else {
          if (card.getAttribute('data-category') === target) {
            card.style.display = 'flex';
          } else {
            card.style.display = 'none';
          }
        }
      });
    });
  });

  window.quickSelectRoom = function(roomName, price) {
    const roomSelect = document.getElementById('room-select');
    if (roomSelect) {
      for (let i = 0; i < roomSelect.options.length; i++) {
        if (roomSelect.options[i].value == price) {
          roomSelect.selectedIndex = i;
          break;
        }
      }
      calculateBooking();
    }
    const bookSec = document.getElementById('book-calculator');
    if (bookSec) {
      bookSec.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // =========================================================================
  // 8. INTERACTIVE BOOKING ESTIMATOR & WHATSAPP ENGINE
  // =========================================================================
  const checkInInput = document.getElementById('check-in');
  const checkOutInput = document.getElementById('check-out');
  const roomSelect = document.getElementById('room-select');
  const guestsSelect = document.getElementById('guests-count');
  const roomsSelect = document.getElementById('rooms-count');
  const addBreakfast = document.getElementById('add-breakfast');
  const guestNameInput = document.getElementById('guest-name');

  const sumRoomName = document.getElementById('sum-room-name');
  const sumNights = document.getElementById('sum-nights');
  const sumGuestsRooms = document.getElementById('sum-guests-rooms');
  const sumBasePrice = document.getElementById('sum-base-price');
  const sumAddonRow = document.getElementById('sum-addon-row');
  const sumAddonPrice = document.getElementById('sum-addon-price');
  const sumGrandTotal = document.getElementById('sum-grand-total');
  const waBookingBtn = document.getElementById('wa-booking-btn');

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  function formatDate(d) {
    return d.toISOString().split('T')[0];
  }

  if (checkInInput && checkOutInput) {
    checkInInput.value = formatDate(today);
    checkInInput.min = formatDate(today);
    checkOutInput.value = formatDate(tomorrow);
    checkOutInput.min = formatDate(tomorrow);
  }

  function calculateBooking() {
    if (!checkInInput || !checkOutInput || !roomSelect) return;

    const inDate = new Date(checkInInput.value);
    const outDate = new Date(checkOutInput.value);
    
    let nights = Math.ceil((outDate - inDate) / (1000 * 60 * 60 * 24));
    if (isNaN(nights) || nights < 1) nights = 1;

    const selectedOption = roomSelect.options[roomSelect.selectedIndex];
    const roomRate = parseInt(roomSelect.value, 10) || 2200;
    const roomName = selectedOption ? (selectedOption.getAttribute('data-name') || "AC Luxury Mountain Room") : "AC Luxury Mountain Room";

    const numRooms = parseInt(roomsSelect.value, 10) || 1;
    const numGuests = parseInt(guestsSelect.value, 10) || 2;

    let extraGuestFee = 0;
    if (numGuests === 3) extraGuestFee = 400 * nights;
    if (numGuests >= 4) extraGuestFee = 800 * nights;

    const baseRoomTotal = (roomRate * numRooms * nights) + extraGuestFee;

    let addonTotal = 0;
    let addonDetails = [];

    if (addBreakfast && addBreakfast.checked) {
      const bfCost = 150 * numGuests * nights;
      addonTotal += bfCost;
      addonDetails.push(`Breakfast (₹${bfCost})`);
    }

    const grandTotal = baseRoomTotal + addonTotal;

    if (sumRoomName) sumRoomName.textContent = roomName;
    if (sumNights) sumNights.textContent = `${nights} Night${nights > 1 ? 's' : ''}`;
    if (sumGuestsRooms) sumGuestsRooms.textContent = `${numGuests} Guest${numGuests > 1 ? 's' : ''} • ${numRooms} Room${numRooms > 1 ? 's' : ''}`;
    if (sumBasePrice) sumBasePrice.textContent = `₹${baseRoomTotal.toLocaleString('en-IN')}`;

    if (sumAddonRow && sumAddonPrice) {
      if (addonTotal > 0) {
        sumAddonRow.style.display = 'flex';
        sumAddonPrice.textContent = `₹${addonTotal.toLocaleString('en-IN')}`;
      } else {
        sumAddonRow.style.display = 'none';
      }
    }

    if (sumGrandTotal) sumGrandTotal.textContent = `₹${grandTotal.toLocaleString('en-IN')}`;

    const guestName = (guestNameInput && guestNameInput.value.trim()) ? guestNameInput.value.trim() : 'Guest';
    let waMsg = `Hi Hotel Gangadhar! 👋\nI would like to reserve a room with the following details:\n\n`;
    waMsg += `🏨 *Room:* ${roomName}\n`;
    waMsg += `📅 *Check-In:* ${checkInInput.value}\n`;
    waMsg += `📅 *Check-Out:* ${checkOutInput.value} (${nights} night${nights > 1 ? 's' : ''})\n`;
    waMsg += `👥 *Guests:* ${numGuests} | *Rooms:* ${numRooms}\n`;
    if (addonDetails.length > 0) {
      waMsg += `✨ *Add-ons:* ${addonDetails.join(', ')}\n`;
    }
    waMsg += `💰 *Estimated Total:* ₹${grandTotal.toLocaleString('en-IN')}\n`;
    waMsg += `👤 *Name:* ${guestName}\n\n`;
    waMsg += `Please confirm room availability and payment details. Thank you!`;

    if (waBookingBtn) {
      waBookingBtn.href = `https://wa.me/917807674622?text=${encodeURIComponent(waMsg)}`;
    }
  }

  [checkInInput, checkOutInput, roomSelect, guestsSelect, roomsSelect, addBreakfast, guestNameInput].forEach(el => {
    if (el) {
      el.addEventListener('change', calculateBooking);
      el.addEventListener('input', calculateBooking);
    }
  });

  calculateBooking();

  // =========================================================================
  // 9. TESTIMONIALS SLIDER
  // =========================================================================
  const testiTrack = document.getElementById('testimonial-track');
  const prevBtn = document.getElementById('testi-prev');
  const nextBtn = document.getElementById('testi-next');
  const dotsContainer = document.getElementById('testi-dots');

  if (testiTrack) {
    const cards = testiTrack.querySelectorAll('.testi-card');
    let currentSlide = 0;
    const totalSlides = cards.length;

    for (let i = 0; i < totalSlides; i++) {
      const d = document.createElement('span');
      d.classList.add('dot');
      if (i === 0) d.classList.add('active');
      d.addEventListener('click', () => goToSlide(i));
      dotsContainer.appendChild(d);
    }

    function updateSlider() {
      const cardWidth = cards[0].offsetWidth + 24;
      testiTrack.style.transform = `translateX(-${currentSlide * cardWidth}px)`;
      
      const dots = dotsContainer.querySelectorAll('.dot');
      dots.forEach((dot, idx) => {
        dot.classList.toggle('active', idx === currentSlide);
      });
    }

    function goToSlide(index) {
      currentSlide = (index + totalSlides) % totalSlides;
      updateSlider();
    }

    if (prevBtn) prevBtn.addEventListener('click', () => goToSlide(currentSlide - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => goToSlide(currentSlide + 1));

    let sliderTimer = setInterval(() => goToSlide(currentSlide + 1), 6000);
    testiTrack.parentElement.addEventListener('mouseenter', () => clearInterval(sliderTimer));
    testiTrack.parentElement.addEventListener('mouseleave', () => {
      sliderTimer = setInterval(() => goToSlide(currentSlide + 1), 6000);
    });
  }

  // =========================================================================
  // 10. PHOTO GALLERY FILTER & LIGHTBOX MODAL
  // =========================================================================
  const galFilters = document.querySelectorAll('.gal-filter');
  const galItems = document.querySelectorAll('.gal-item');
  const lightbox = document.getElementById('lightbox-modal');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');

  galFilters.forEach(filter => {
    filter.addEventListener('click', () => {
      galFilters.forEach(f => f.classList.remove('active'));
      filter.classList.add('active');

      const cat = filter.getAttribute('data-filter');
      galItems.forEach(item => {
        if (cat === 'all' || item.getAttribute('data-category') === cat) {
          item.style.display = 'block';
        } else {
          item.style.display = 'none';
        }
      });
    });
  });

  window.openLightbox = function(src, caption) {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = src;
    if (lightboxCaption) lightboxCaption.textContent = caption;
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  window.closeLightbox = function(e) {
    if (lightbox) {
      lightbox.classList.remove('open');
      document.body.style.overflow = '';
    }
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.closeLightbox();
    }
  });

  // =========================================================================
  // 11. LUXURY OFF-CANVAS MENU DRAWER CONTROLLER
  // =========================================================================
  const menuDrawerBtn = document.getElementById('menu-drawer-btn');
  const menuDrawer = document.getElementById('menu-drawer');
  const menuDrawerBackdrop = document.getElementById('menu-drawer-backdrop');
  const closeMenuDrawer = document.getElementById('close-menu-drawer');

  function openMenuDrawer() {
    if (menuDrawer && menuDrawerBackdrop) {
      menuDrawer.classList.add('open');
      menuDrawerBackdrop.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeMenuDrawerFunc() {
    if (menuDrawer && menuDrawerBackdrop) {
      menuDrawer.classList.remove('open');
      menuDrawerBackdrop.classList.remove('open');
      document.body.style.overflow = '';
    }
  }

  if (menuDrawerBtn) menuDrawerBtn.addEventListener('click', openMenuDrawer);
  if (closeMenuDrawer) closeMenuDrawer.addEventListener('click', closeMenuDrawerFunc);
  if (menuDrawerBackdrop) menuDrawerBackdrop.addEventListener('click', closeMenuDrawerFunc);

  if (menuDrawer) {
    menuDrawer.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        closeMenuDrawerFunc();
      });
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuDrawer && menuDrawer.classList.contains('open')) {
      closeMenuDrawerFunc();
    }
  });

  // =========================================================================
  // 12. DIGITAL BROCHURE MODAL & PRINT CONTROLLER
  // =========================================================================
  const brochureModal = document.getElementById('brochure-modal');
  const previewBrochureBtn = document.getElementById('preview-brochure-btn');
  const closeBrochureModal = document.getElementById('close-brochure-modal');
  const brochureBackdrop = document.getElementById('brochure-modal-backdrop');
  const printBrochureTrigger = document.getElementById('print-brochure-trigger');

  function openBrochure() {
    if (brochureModal) {
      brochureModal.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeBrochure() {
    if (brochureModal) {
      brochureModal.classList.remove('open');
      document.body.style.overflow = '';
    }
  }

  if (previewBrochureBtn) previewBrochureBtn.addEventListener('click', openBrochure);
  if (closeBrochureModal) closeBrochureModal.addEventListener('click', closeBrochure);
  if (brochureBackdrop) brochureBackdrop.addEventListener('click', closeBrochure);
  if (printBrochureTrigger) {
    printBrochureTrigger.addEventListener('click', () => {
      window.print();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && brochureModal && brochureModal.classList.contains('open')) {
      closeBrochure();
    }
  });

  // 13. Kick off
  resizeCanvas();
  preloadFrames();
  calculateScrollProgress();
  requestAnimationFrame(animationLoop);
});
