/* ==========================================================================
   NYNM EDITORIAL CINEMA ENGINE — Lenis, GSAP Split-Type, Velocity Skew, Cursor
   ========================================================================== */
(function () {
  // Toast
  const toastEl = document.getElementById('toast');
  let toastT = null;
  window.NYNMToast = function (msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { toastEl.hidden = true; }, 2800);
  };

  // Sound Toggle
  const soundBtn = document.getElementById('soundToggle');
  soundBtn?.addEventListener('click', () => {
    const on = window.NYNMSound?.toggle();
    soundBtn.setAttribute('aria-pressed', String(!!on));
    soundBtn.textContent = on ? 'Sound on' : 'Sound off';
  });

  // Wire extra Meme Studio buttons
  ['openMemeStudioNavBtn', 'openMemeStudioFooterBtn'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      document.getElementById('openMemeStudioBtn')?.click();
    });
  });

  // =========================================================================
  // CRISP CURTAIN PRELOADER (0.55s) + HERO TYPE RISE
  // =========================================================================
  const curtain = document.getElementById('curtain');
  setTimeout(() => {
    curtain?.classList.add('is-up');
    if (window.gsap) {
      gsap.from('.rise', {
        yPercent: 105,
        duration: 0.9,
        stagger: 0.11,
        ease: 'power4.out'
      });
      gsap.from('.hero-lead, .hero-links', {
        y: 16,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        delay: 0.18,
        ease: 'power3.out'
      });
    }
  }, 560);

  function bindCursorLabels() {}

  // =========================================================================
  // ARCHIVE FILMSTRIP & LIGHTBOX
  // =========================================================================
  const REEL_ITEMS = [
    { title: '5:00 AM Gym', src: 'assets/152_hero_5am_gym.jpg' },
    { title: 'First Sunrise Train', src: 'assets/139_ht_first_sunrise_train.jpg' },
    { title: 'Snowy Bridge', src: 'assets/153_hero_snowy_bridge.jpg' },
    { title: 'Cliff Horizon', src: 'assets/154_hero_cliff_ocean.jpg' },
    { title: 'Midnight Clock', src: 'assets/141_ht_imax_monument_clock.jpg' },
    { title: 'The Gathering', src: 'assets/151_hero_cult_gathering.jpg' }
  ];

  const reelTrack = document.getElementById('reelTrack');
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightboxImg');
  const lbTitle = document.getElementById('lightboxTitle');
  const lbDl = document.getElementById('lightboxDl');
  const lbClose = document.getElementById('lightboxClose');
  const lbBg = document.getElementById('lightboxBackdrop');

  function openLb(item) {
    lbImg.src = item.src;
    lbTitle.textContent = item.title;
    lbDl.href = item.src;
    lbDl.setAttribute('download', item.src.split('/').pop());
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeLb() { lightbox.hidden = true; document.body.style.overflow = ''; }
  lbClose?.addEventListener('click', closeLb);
  lbBg?.addEventListener('click', closeLb);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lightbox.hidden) closeLb(); });

  const reelItemEls = [];
  if (reelTrack) {
    REEL_ITEMS.forEach((item) => {
      const el = document.createElement('article');
      el.className = 'reel-item';

      const ph = document.createElement('div');
      ph.className = 'reel-photo';
      ph.setAttribute('data-cursor', 'VIEW');
      const im = document.createElement('img');
      im.src = item.src; im.alt = item.title; im.loading = 'lazy';
      ph.appendChild(im);
      ph.addEventListener('click', () => openLb(item));

      const info = document.createElement('div');
      info.className = 'reel-info';
      const name = document.createElement('span');
      name.className = 'reel-name';
      name.textContent = item.title;
      const dl = document.createElement('a');
      dl.className = 'link-line';
      dl.href = item.src;
      dl.setAttribute('download', item.src.split('/').pop());
      dl.textContent = 'Download ↓';
      dl.addEventListener('click', (e) => { e.stopPropagation(); window.NYNMSound?.click(); });
      info.appendChild(name);
      info.appendChild(dl);

      el.appendChild(ph);
      el.appendChild(info);
      reelTrack.appendChild(el);
      reelItemEls.push(el);
    });
  }

  bindCursorLabels();

  // =========================================================================
  // LENIS + GSAP SCROLL CHOREOGRAPHY (SPLIT-TYPE + CURTAIN WIPES + VELOCITY SKEW)
  // =========================================================================
  if (window.Lenis) {
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true, touchMultiplier: 1.5 });
    let skewVal = 0;

    lenis.on('scroll', (e) => {
      if (window.ScrollTrigger) ScrollTrigger.update();
      const targetSkew = Math.max(-5, Math.min(5, (e.velocity || 0) * 0.14));
      skewVal += (targetSkew - skewVal) * 0.2;
      reelItemEls.forEach((card) => {
        card.style.transform = `skewX(${skewVal.toFixed(2)}deg)`;
      });
    });

    function raf(t) {
      lenis.raf(t);
      if (Math.abs(skewVal) > 0.02) {
        skewVal *= 0.9;
        reelItemEls.forEach((card) => {
          card.style.transform = `skewX(${skewVal.toFixed(2)}deg)`;
        });
      }
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const id = link.getAttribute('href');
        const target = id && document.querySelector(id);
        if (target) { e.preventDefault(); lenis.scrollTo(target, { duration: 1.2 }); }
      });
    });

    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);

      // Curtain clip-path reveals for editorial plates
      document.querySelectorAll('[data-curtain]').forEach((box) => {
        gsap.fromTo(box,
          { clipPath: 'inset(14% 0% 14% 0%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: 1.1,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: box,
              start: 'top 85%',
              once: true,
              onEnter: () => box.classList.add('is-revealed')
            }
          }
        );
      });

      // Smooth native horizontal scroll strip (no stuck pin-spacer gap or nav desync)
    }
  }
})();
