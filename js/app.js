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
        yPercent: 110,
        duration: 0.95,
        stagger: 0.12,
        ease: 'power4.out'
      });
      gsap.from('.hero-lead, .hero-links', {
        y: 20,
        opacity: 0,
        duration: 0.75,
        stagger: 0.1,
        delay: 0.2,
        ease: 'power3.out'
      });
    }
  }, 560);

  // =========================================================================
  // HERO SPOTLIGHT & SUBTLE MAGNETIC CURSOR (DESKTOP)
  // =========================================================================
  const heroSpotlight = document.getElementById('heroSpotlight');
  const heroImg = document.getElementById('heroImg');
  const cursorDot = document.getElementById('cursorDot');
  const cursorText = document.getElementById('cursorText');

  let mx = window.innerWidth * 0.5, my = window.innerHeight * 0.4;
  let cx = mx, cy = my;

  window.addEventListener('pointermove', (e) => {
    mx = e.clientX;
    my = e.clientY;
    cursorDot?.classList.add('is-visible');

    if (heroSpotlight && window.scrollY < window.innerHeight) {
      const px = (e.clientX / window.innerWidth) * 100;
      const py = (e.clientY / window.innerHeight) * 100;
      heroSpotlight.style.setProperty('--mx', `${px}%`);
      heroSpotlight.style.setProperty('--my', `${py}%`);
      if (heroImg) {
        const dx = (e.clientX / window.innerWidth - 0.5) * -14;
        const dy = (e.clientY / window.innerHeight - 0.5) * -10;
        heroImg.style.transform = `scale(1.06) translate3d(${dx}px, ${dy}px, 0)`;
      }
    }
  }, { passive: true });

  function animateCursor() {
    cx += (mx - cx) * 0.18;
    cy += (my - cy) * 0.18;
    if (cursorDot) cursorDot.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%)`;
    requestAnimationFrame(animateCursor);
  }
  requestAnimationFrame(animateCursor);

  function bindCursorLabels() {
    document.querySelectorAll('[data-cursor]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        if (!cursorDot || !cursorText) return;
        cursorText.textContent = el.dataset.cursor;
        cursorDot.classList.add('is-label');
      });
      el.addEventListener('pointerleave', () => {
        if (!cursorDot || !cursorText) return;
        cursorText.textContent = '';
        cursorDot.classList.remove('is-label');
      });
    });
  }

  // =========================================================================
  // ARCHIVE FILMSTRIP & LIGHTBOX
  // =========================================================================
  const REEL_ITEMS = [
    { title: 'The March to Jan 1', src: 'assets/99_nynm_jan1_2027_crowd_march.jpg' },
    { title: 'Knockout Old Habits', src: 'assets/89_knockout_old_habits_nynm.png' },
    { title: 'Bringing Down 2026', src: 'assets/90_samson_pillars_2026_nynm.png' },
    { title: 'Brand New World', src: 'assets/92_moon_new_world_nynm.png' },
    { title: 'Dawn Overlook', src: 'assets/103_wojak_nynm_banner_mirror_dawn.jpg' },
    { title: 'Final Battle Before 00:00', src: 'assets/93_midnight_battle_nynm.png' },
    { title: 'Metropolis 00:00', src: 'assets/94_metropolis_0000_nynm.png' },
    { title: 'Official Wojak PFP', src: 'assets/102_wojak_nynm_pfp_emblem.jpg' },
    { title: 'Rooftop 00:00 Poster', src: 'assets/98_nynm_jan1_2027_hero_launch.jpg' },
    { title: 'X Header (1500x500)', src: 'assets/103_x_header_1500x500.jpg' }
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
      if (cursorDot?.classList.contains('is-label')) {
        cursorDot.classList.remove('is-label');
        if (cursorText) cursorText.textContent = '';
      }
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

      // Kinetic Split-Type gliding left/right on scroll
      gsap.to('#kRow1', {
        xPercent: -10,
        ease: 'none',
        scrollTrigger: { trigger: '.kinetic-band', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
      gsap.to('#kRow2', {
        xPercent: 10,
        ease: 'none',
        scrollTrigger: { trigger: '.kinetic-band', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
      gsap.to('#kRow3', {
        xPercent: -8,
        ease: 'none',
        scrollTrigger: { trigger: '.kinetic-band', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });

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

      // Horizontal pinned archive filmstrip on Desktop (> 960px)
      const mm = gsap.matchMedia();
      mm.add('(min-width: 961px)', () => {
        const track = document.getElementById('reelTrack');
        const cont = document.getElementById('reelContainer');
        if (!track || !cont) return;
        const dist = Math.max(0, track.scrollWidth - cont.clientWidth + 60);
        if (dist <= 0) return;

        gsap.to(track, {
          x: -dist,
          ease: 'none',
          scrollTrigger: {
            trigger: '#archive',
            start: 'top top',
            end: () => `+=${dist * 0.9}`,
            scrub: 0.65,
            pin: true,
            invalidateOnRefresh: true
          }
        });
      });
    }
  }
})();
