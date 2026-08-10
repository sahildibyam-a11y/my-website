/**
 * ═══════════════════════════════════════════════════════════════════
 * SONY WH-1000XM6 + LINKBUDS ULTRA — Scrollytelling Engine
 *
 * Dual canvas architecture:
 *   • Canvas A: Headphone zone — 300 frames from ./ezgif-frame-NNN.jpg
 *   • Canvas B: Earbud zone   — 300 frames from ./earbud/ezgif-frame-NNN.jpg
 *
 * Each canvas has its own:
 *   - Independent scroll progress calculation
 *   - Independent frame draw loop
 *   - Independent story panels
 *   - Background color matched to image frames
 * ═══════════════════════════════════════════════════════════════════
 */

'use strict';

/* ──────────────────────────────────────────────
   GLOBAL CONFIG
────────────────────────────────────────────── */
const HEADPHONE_FRAME_COUNT = 300;
const EARBUD_FRAME_COUNT    = 300;

const BEATS = {
  hero:        [0.00, 0.18],
  engineering: [0.15, 0.43],
  nc:          [0.40, 0.67],
  sound:       [0.63, 0.87],
  cta:         [0.83, 1.00],
};

/* ──────────────────────────────────────────────
   HEADPHONE CANVAS ENGINE
────────────────────────────────────────────── */
const HP = {
  images: new Array(HEADPHONE_FRAME_COUNT).fill(null),
  loadedCount: 0,
  currentFrame: 0,
  bgColor: '#BEBFC0',
  frameTemplate: (n) => `ezgif-frame-${String(n).padStart(3, '0')}.jpg`,

  canvas: null,
  ctx: null,
  zone: null,

  panels: {},
};

/* ──────────────────────────────────────────────
   EARBUD CANVAS ENGINE
────────────────────────────────────────────── */
const EB = {
  images: new Array(EARBUD_FRAME_COUNT).fill(null),
  loadedCount: 0,
  currentFrame: 0,
  bgColor: '#3C4147',
  frameTemplate: (n) => `earbud/ezgif-frame-${String(n).padStart(3, '0')}.jpg`,

  canvas: null,
  ctx: null,
  zone: null,

  panels: {},
};

/* ──────────────────────────────────────────────
   SHARED STATE
────────────────────────────────────────────── */
const state = {
  rafPending: false,
  totalLoaded: 0,
  totalFrames: HEADPHONE_FRAME_COUNT + EARBUD_FRAME_COUNT,
};

/* ──────────────────────────────────────────────
   DOM REFERENCES
────────────────────────────────────────────── */
const dom = {
  navbar:          document.getElementById('navbar'),
  loadingOverlay:  document.getElementById('loading-overlay'),
  loadingBarFill:  document.getElementById('loading-bar-fill'),
  loadingText:     document.getElementById('loading-text'),
  hpProgressFill:  document.getElementById('scroll-progress-fill'),
  ebProgressFill:  document.getElementById('earbud-progress-fill'),
  mobileNavBtn:    document.getElementById('nav-menu-btn'),
  mobileNav:       document.getElementById('mobile-nav'),
  mobileNavClose:  document.getElementById('mobile-nav-close'),
  toggleHp:        document.getElementById('toggle-headphones'),
  toggleEb:        document.getElementById('toggle-earbuds'),
};

/* ──────────────────────────────────────────────
   INIT DOM REFERENCES (after DOMContentLoaded)
────────────────────────────────────────────── */
function initDomRefs() {
  // Headphone canvas
  HP.canvas = document.getElementById('product-canvas');
  HP.ctx    = HP.canvas?.getContext('2d');
  HP.zone   = document.querySelector('.canvas-zone:not(.earbud-canvas-zone)');

  HP.panels = {
    hero:        document.getElementById('panel-hero'),
    engineering: document.getElementById('panel-engineering'),
    nc:          document.getElementById('noise-cancelling'),
    sound:       document.getElementById('panel-sound'),
    cta:         document.getElementById('panel-cta'),
  };

  // Earbud canvas
  EB.canvas = document.getElementById('earbud-canvas');
  EB.ctx    = EB.canvas?.getContext('2d');
  EB.zone   = document.querySelector('.earbud-canvas-zone');

  EB.panels = {
    hero:        document.getElementById('earbud-panel-hero'),
    engineering: document.getElementById('earbud-panel-engineering'),
    nc:          document.getElementById('earbud-panel-nc'),
    sound:       document.getElementById('earbud-panel-sound'),
    cta:         document.getElementById('earbud-panel-cta'),
  };
}

/* ──────────────────────────────────────────────
   CANVAS SETUP — Size both canvases
────────────────────────────────────────────── */
function setupCanvas(engine) {
  const resize = () => {
    if (!engine.canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    engine.canvas.width  = w * dpr;
    engine.canvas.height = h * dpr;
    engine.canvas.style.width  = w + 'px';
    engine.canvas.style.height = h + 'px';
    engine.ctx.scale(dpr, dpr);

    if (engine.images[engine.currentFrame]) {
      drawFrame(engine, engine.currentFrame);
    }
  };
  resize();
  return resize;
}

/* ──────────────────────────────────────────────
   CANVAS DRAW
────────────────────────────────────────────── */
function drawFrame(engine, frameIndex) {
  const img = engine.images[frameIndex];
  if (!img || !engine.ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const w = engine.canvas.width  / dpr;
  const h = engine.canvas.height / dpr;

  engine.ctx.fillStyle = engine.bgColor;
  engine.ctx.fillRect(0, 0, w, h);

  const imgAR    = img.naturalWidth / img.naturalHeight;
  const canvasAR = w / h;

  let drawW, drawH, drawX, drawY;
  if (imgAR > canvasAR) {
    drawH = h;
    drawW = drawH * imgAR;
    drawX = (w - drawW) / 2;
    drawY = 0;
  } else {
    drawW = w;
    drawH = drawW / imgAR;
    drawX = 0;
    drawY = (h - drawH) / 2;
  }

  engine.ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

/* ──────────────────────────────────────────────
   IMAGE LOADER — Single image
────────────────────────────────────────────── */
function loadImage(engine, index) {
  return new Promise((resolve) => {
    if (engine.images[index]) { resolve(engine.images[index]); return; }

    const img = new Image();
    img.onload = () => {
      engine.images[index] = img;
      engine.loadedCount++;
      state.totalLoaded++;
      updateLoadingProgress();
      resolve(img);
    };
    img.onerror = () => {
      engine.loadedCount++;
      state.totalLoaded++;
      updateLoadingProgress();
      resolve(null);
    };
    img.src = engine.frameTemplate(index + 1);
  });
}

/* ──────────────────────────────────────────────
   LOADING PROGRESS
────────────────────────────────────────────── */
function updateLoadingProgress() {
  const pct = Math.min(100, Math.round((state.totalLoaded / state.totalFrames) * 100));
  if (dom.loadingBarFill) dom.loadingBarFill.style.width = pct + '%';

  if (dom.loadingText) {
    if (pct < 25)       dom.loadingText.textContent = 'Loading experience...';
    else if (pct < 55)  dom.loadingText.textContent = 'Preparing animations...';
    else if (pct < 80)  dom.loadingText.textContent = 'Almost ready...';
    else                dom.loadingText.textContent = 'Launch sequence initiated.';
  }
}

/* ──────────────────────────────────────────────
   PRELOAD — Priority-batched for both engines
────────────────────────────────────────────── */
async function preloadAll() {
  // Phase 1: First 25 frames of each product (hero shots) in parallel
  const phase1 = [];
  for (let i = 0; i < Math.min(25, HEADPHONE_FRAME_COUNT); i++) phase1.push(loadImage(HP, i));
  for (let i = 0; i < Math.min(25, EARBUD_FRAME_COUNT);    i++) phase1.push(loadImage(EB, i));
  await Promise.all(phase1);

  // Draw first frames
  if (HP.images[0]) drawFrame(HP, 0);
  if (EB.images[0]) drawFrame(EB, 0);

  // Show the page
  hideLoadingOverlay();

  // Phase 2: Load remaining frames in alternating batches (headphone then earbud)
  const BATCH = 15;
  const hpRemaining = Array.from({length: HEADPHONE_FRAME_COUNT - 25}, (_, i) => i + 25);
  const ebRemaining = Array.from({length: EARBUD_FRAME_COUNT    - 25}, (_, i) => i + 25);

  for (let i = 0; i < Math.max(hpRemaining.length, ebRemaining.length); i += BATCH) {
    const hpBatch = hpRemaining.slice(i, i + BATCH).map(idx => loadImage(HP, idx));
    const ebBatch = ebRemaining.slice(i, i + BATCH).map(idx => loadImage(EB, idx));
    await Promise.allSettled([...hpBatch, ...ebBatch]);
    await new Promise(r => setTimeout(r, 8));
  }

  console.log(`[Engine] All frames loaded — HP: ${HP.loadedCount}, EB: ${EB.loadedCount}`);
}

/* ──────────────────────────────────────────────
   SCROLL PROGRESS CALCULATOR
────────────────────────────────────────────── */
function getScrollProgress(zone) {
  if (!zone) return 0;
  const rect  = zone.getBoundingClientRect();
  const total = zone.offsetHeight - window.innerHeight;
  const scrolled = -rect.top;
  return Math.max(0, Math.min(1, scrolled / total));
}

function isZoneActive(zone) {
  if (!zone) return false;
  const rect = zone.getBoundingClientRect();
  return rect.top <= 0 && rect.bottom >= window.innerHeight;
}

/* ──────────────────────────────────────────────
   PANEL VISIBILITY
────────────────────────────────────────────── */
function updatePanels(engine, progress) {
  Object.entries(engine.panels).forEach(([key, el]) => {
    if (!el) return;
    const beat = BEATS[key];
    if (!beat) return;
    const visible = progress >= beat[0] && progress <= beat[1];

    if (visible && !el.classList.contains('visible')) {
      el.classList.remove('exiting');
      el.classList.add('visible');
    } else if (!visible && el.classList.contains('visible')) {
      el.classList.remove('visible');
      el.classList.add('exiting');
      setTimeout(() => el.classList.remove('exiting'), 600);
    }
  });
}

/* ──────────────────────────────────────────────
   NAVBAR STATE
────────────────────────────────────────────── */
function updateNavbar() {
  const scrollY      = window.scrollY;
  const hpActive     = isZoneActive(HP.zone);
  const ebActive     = isZoneActive(EB.zone);
  const isScrolled   = scrollY > 50;

  dom.navbar.classList.toggle('scrolled',   isScrolled && !hpActive && !ebActive);
  dom.navbar.classList.toggle('on-canvas',  hpActive);
  dom.navbar.classList.toggle('on-earbud',  ebActive);
}

/* ──────────────────────────────────────────────
   MAIN SCROLL UPDATE — Called on rAF
────────────────────────────────────────────── */
function updateAll() {
  // ── Headphone zone ──
  const hpProgress = getScrollProgress(HP.zone);
  const hpFrame = Math.round(hpProgress * (HEADPHONE_FRAME_COUNT - 1));
  if (hpFrame !== HP.currentFrame || isZoneActive(HP.zone)) {
    HP.currentFrame = hpFrame;
    drawFrame(HP, hpFrame);
  }
  if (dom.hpProgressFill) dom.hpProgressFill.style.width = (hpProgress * 100) + '%';
  updatePanels(HP, hpProgress);

  // ── Earbud zone ──
  const ebProgress = getScrollProgress(EB.zone);
  const ebFrame = Math.round(ebProgress * (EARBUD_FRAME_COUNT - 1));
  if (ebFrame !== EB.currentFrame || isZoneActive(EB.zone)) {
    EB.currentFrame = ebFrame;
    drawFrame(EB, ebFrame);
  }
  if (dom.ebProgressFill) dom.ebProgressFill.style.width = (ebProgress * 100) + '%';
  updatePanels(EB, ebProgress);

  // ── Navbar ──
  updateNavbar();
}

function onScroll() {
  if (!state.rafPending) {
    state.rafPending = true;
    requestAnimationFrame(() => {
      updateAll();
      state.rafPending = false;
    });
  }
}

/* ──────────────────────────────────────────────
   LOADING OVERLAY
────────────────────────────────────────────── */
function hideLoadingOverlay() {
  setTimeout(() => {
    if (dom.loadingOverlay) dom.loadingOverlay.classList.add('hidden');
  }, 300);
}

/* ──────────────────────────────────────────────
   MOBILE NAV
────────────────────────────────────────────── */
function setupMobileNav() {
  if (!dom.mobileNavBtn || !dom.mobileNav || !dom.mobileNavClose) return;

  const openNav = () => {
    dom.mobileNav.classList.add('open');
    dom.mobileNavBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };
  const closeNav = () => {
    dom.mobileNav.classList.remove('open');
    dom.mobileNavBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  dom.mobileNavBtn.addEventListener('click', openNav);
  dom.mobileNavClose.addEventListener('click', closeNav);
  dom.mobileNav.querySelectorAll('.mobile-nav-link, .mobile-nav-cta').forEach(l => l.addEventListener('click', closeNav));
  dom.mobileNav.addEventListener('click', e => { if (e.target === dom.mobileNav) closeNav(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && dom.mobileNav.classList.contains('open')) closeNav(); });
}

/* ──────────────────────────────────────────────
   PRODUCT TOGGLE (scroll to section)
────────────────────────────────────────────── */
function setupProductToggle() {
  if (!dom.toggleHp || !dom.toggleEb) return;

  const scrollToSection = (sectionId, activeBtn, inactiveBtn) => {
    const section = document.getElementById(sectionId);
    if (!section) return;
    activeBtn.classList.add('active');
    activeBtn.setAttribute('aria-selected', 'true');
    inactiveBtn.classList.remove('active');
    inactiveBtn.setAttribute('aria-selected', 'false');
    const navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-height') || '48');
    window.scrollTo({ top: section.offsetTop - navH, behavior: 'smooth' });
  };

  dom.toggleHp.addEventListener('click', () => scrollToSection('technology', dom.toggleHp, dom.toggleEb));
  dom.toggleEb.addEventListener('click', () => scrollToSection('earbud-canvas-zone', dom.toggleEb, dom.toggleHp));

  // Auto-update active toggle based on scroll
  window.addEventListener('scroll', () => {
    const hpActive = isZoneActive(HP.zone);
    const ebActive = isZoneActive(EB.zone);
    if (hpActive) {
      dom.toggleHp.classList.add('active');
      dom.toggleEb.classList.remove('active');
    } else if (ebActive) {
      dom.toggleEb.classList.add('active');
      dom.toggleHp.classList.remove('active');
    }
  }, { passive: true });
}

/* ──────────────────────────────────────────────
   SMOOTH ANCHOR SCROLLING
────────────────────────────────────────────── */
function setupSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      const navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-height') || '48');
      window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - navH), behavior: 'smooth' });
    });
  });
}

/* ──────────────────────────────────────────────
   CURSOR GLOW (desktop only)
────────────────────────────────────────────── */
function setupCursorGlow() {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  const glow = document.createElement('div');
  glow.style.cssText = `position:fixed;width:400px;height:400px;border-radius:50%;background:radial-gradient(ellipse,rgba(0,214,255,0.04) 0%,transparent 70%);pointer-events:none;z-index:9998;transform:translate(-50%,-50%);mix-blend-mode:screen;will-change:left,top;`;
  document.body.appendChild(glow);
  document.addEventListener('mousemove', e => {
    glow.style.left = e.clientX + 'px';
    glow.style.top  = e.clientY + 'px';
  }, { passive: true });
}

/* ──────────────────────────────────────────────
   REVEAL ANIMATIONS
────────────────────────────────────────────── */
function setupRevealAnimations() {
  const targets = document.querySelectorAll('.spec-card, .feature-item, .section-header, .buy-content');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('reveal', 'revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  targets.forEach(el => {
    el.classList.add('reveal');
    observer.observe(el);
  });
}

/* ──────────────────────────────────────────────
   SPEC CARD HOVER EFFECT
────────────────────────────────────────────── */
function setupSpecCardEffects() {
  document.querySelectorAll('.spec-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top)  / rect.height) * 100;
      card.style.background = `radial-gradient(ellipse at ${x}% ${y}%, rgba(0,80,255,0.09), #16161C 60%)`;
    });
    card.addEventListener('mouseleave', () => { card.style.background = ''; });
  });
}

/* ──────────────────────────────────────────────
   KEYBOARD SHORTCUTS
────────────────────────────────────────────── */
document.addEventListener('keydown', e => {
  const onAnyCanvas = isZoneActive(HP.zone) || isZoneActive(EB.zone);
  if (e.key === 'ArrowDown' && onAnyCanvas) { e.preventDefault(); window.scrollBy({ top: 300, behavior: 'smooth' }); }
  if (e.key === 'ArrowUp'   && onAnyCanvas) { e.preventDefault(); window.scrollBy({ top: -300, behavior: 'smooth' }); }
});

/* ──────────────────────────────────────────────
   INIT — Boot sequence
────────────────────────────────────────────── */
async function init() {
  console.log('[Sony Scrollytelling] Initializing dual-product experience...');

  initDomRefs();

  // Setup both canvases
  const resizeHP = setupCanvas(HP);
  const resizeEB = setupCanvas(EB);
  window.addEventListener('resize', () => { resizeHP(); resizeEB(); }, { passive: true });

  // UI setup
  setupMobileNav();
  setupSmoothScroll();
  setupProductToggle();
  setupRevealAnimations();
  setupSpecCardEffects();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReducedMotion) setupCursorGlow();

  // Scroll listener
  window.addEventListener('scroll', onScroll, { passive: true });

  // Initial render
  updateAll();

  // Preload all frames
  await preloadAll();

  console.log('[Sony Scrollytelling] Experience fully loaded.');
}

/* ──────────────────────────────────────────────
   BOOT
────────────────────────────────────────────── */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
