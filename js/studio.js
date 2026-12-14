/* ==========================================================================
   MODAL NYNM MEME & PFP STUDIO (Cleanly tucked in modal, zero main-page clutter)
   ========================================================================== */
(function () {
  const modal = document.getElementById('studioModal');
  const openBtn = document.getElementById('openMemeStudioBtn');
  const closeBtn = document.getElementById('closeStudioBtn');
  const backdrop = document.getElementById('studioBackdrop');
  const canvas = document.getElementById('memeCanvas');
  if (!modal || !canvas) return;

  const ctx = canvas.getContext('2d');
  const TEMPLATES = [
    'assets/04_taking_out_bad_habits.jpg',
    'assets/13_wojak_mirror_reset.jpg',
    'assets/15_bloomer_sunrise_walk.jpg',
    'assets/16_bloomer_open_door.jpg',
    'assets/02_midnight_window_manifesto.jpg',
    'assets/102_wojak_nynm_pfp_emblem.jpg'
  ];

  const strip = document.getElementById('memeTemplateStrip');
  const fileInput = document.getElementById('memeFileInput');
  const headerInput = document.getElementById('memeHeaderText');
  const l1Input = document.getElementById('memeLabel1');
  const l2Input = document.getElementById('memeLabel2');
  const toggleHeader = document.getElementById('toggleHeader');
  const toggleNoir = document.getElementById('toggleNoir');
  const toggleHat = document.getElementById('toggleHat');
  const hatScale = document.getElementById('hatScale');
  const hatRotate = document.getElementById('hatRotate');
  const dlBtn = document.getElementById('downloadMemeBtn');
  const copyBtn = document.getElementById('copyMemeBtn');
  const aspectBtns = document.querySelectorAll('[data-meme-aspect]');

  const st = {
    img: new Image(),
    hat: { x: 0.5, y: 0.28, s: 1.0, r: 0 },
    l1: { x: 0.28, y: 0.36 },
    l2: { x: 0.72, y: 0.75 },
    drag: null,
    ox: 0,
    oy: 0
  };

  function loadImg(src) {
    const im = new Image();
    im.onload = () => { st.img = im; draw(); };
    im.src = src;
  }

  TEMPLATES.forEach((src, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tpl-btn' + (i === 0 ? ' is-active' : '');
    const im = document.createElement('img');
    im.src = src;
    b.appendChild(im);
    b.addEventListener('click', () => {
      strip.querySelectorAll('.tpl-btn').forEach((x) => x.classList.remove('is-active'));
      b.classList.add('is-active');
      loadImg(src);
    });
    strip.appendChild(b);
  });

  function drawLabel(text, x, y) {
    if (!text) return;
    ctx.save();
    ctx.font = '900 54px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#09090b';
    ctx.fillStyle = '#ffffff';
    ctx.strokeText(text.toUpperCase(), x, y);
    ctx.fillText(text.toUpperCase(), x, y);
    ctx.restore();
  }

  function drawHat(cx, cy, s, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(s, s);
    ctx.fillStyle = '#f0efe9';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-62, 56); ctx.lineTo(62, 56); ctx.lineTo(0, -94); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -100, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#09090b';
    ctx.font = '900 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HAPPY', 0, -12);
    ctx.fillText('NEW', 0, 8);
    ctx.fillText('YEAR', 0, 28);
    ctx.restore();
  }

  function draw() {
    const W = canvas.width, H = canvas.height;
    const hh = toggleHeader.checked ? Math.round(H * 0.105) : 0;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, W, H);

    if (st.img.complete && st.img.naturalWidth) {
      const ah = H - hh;
      const sc = Math.max(W / st.img.naturalWidth, ah / st.img.naturalHeight);
      const dw = st.img.naturalWidth * sc, dh = st.img.naturalHeight * sc;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, hh, W, ah); ctx.clip();
      if (toggleNoir.checked) ctx.filter = 'grayscale(100%) contrast(135%) brightness(88%)';
      ctx.drawImage(st.img, (W - dw) / 2, hh + (ah - dh) / 2, dw, dh);
      ctx.filter = 'none';
      ctx.restore();
    }

    if (toggleHeader.checked) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, W, hh);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(W * 0.056)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((headerInput.value || 'NEW YEAR, NEW ME.').toUpperCase(), W / 2, hh / 2 + 2);
    }

    if (toggleHat.checked) drawHat(st.hat.x * W, st.hat.y * H, st.hat.s, st.hat.r);
    drawLabel(l1Input.value.trim(), st.l1.x * W, st.l1.y * H);
    drawLabel(l2Input.value.trim(), st.l2.x * W, st.l2.y * H);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('@newyearnewmeX_', 24, H - 22);
  }

  function coords(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = coords(e);
    const W = canvas.width, H = canvas.height;
    const list = [
      { k: 'l1', x: st.l1.x * W, y: st.l1.y * H, r: 95, on: !!l1Input.value.trim() },
      { k: 'l2', x: st.l2.x * W, y: st.l2.y * H, r: 95, on: !!l2Input.value.trim() },
      { k: 'hat', x: st.hat.x * W, y: st.hat.y * H, r: 95 * st.hat.s, on: toggleHat.checked }
    ];
    let hit = null, best = Infinity;
    list.forEach((t) => {
      if (!t.on) return;
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      if (d < t.r && d < best) { best = d; hit = t; }
    });
    if (hit) {
      st.drag = hit.k; st.ox = p.x - hit.x; st.oy = p.y - hit.y;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!st.drag) return;
    const p = coords(e);
    st[st.drag].x = Math.max(0.05, Math.min(0.95, (p.x - st.ox) / canvas.width));
    st[st.drag].y = Math.max(0.08, Math.min(0.94, (p.y - st.oy) / canvas.height));
    draw();
  });
  ['pointerup', 'pointercancel'].forEach((ev) => canvas.addEventListener(ev, () => { st.drag = null; }));

  fileInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => loadImg(ev.target.result);
    r.readAsDataURL(f);
  });

  aspectBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      aspectBtns.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      canvas.width = btn.dataset.memeAspect === '1:1' ? 1000 : 900;
      canvas.height = btn.dataset.memeAspect === '1:1' ? 1000 : 1125;
      draw();
    });
  });

  [headerInput, l1Input, l2Input].forEach((el) => el.addEventListener('input', draw));
  [toggleHeader, toggleNoir, toggleHat].forEach((el) => el.addEventListener('change', draw));
  hatScale.addEventListener('input', () => { st.hat.s = Number(hatScale.value) / 100; draw(); });
  hatRotate.addEventListener('input', () => { st.hat.r = Number(hatRotate.value); draw(); });

  dlBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `NYNM_Meme_${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    window.NYNMToast?.('MEME DOWNLOADED');
  });

  copyBtn.addEventListener('click', async () => {
    try {
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      window.NYNMToast?.('COPIED — PASTE INTO X OR TELEGRAM');
    } catch {
      window.NYNMToast?.('USE DOWNLOAD PNG ON THIS BROWSER');
    }
  });

  function open() { modal.hidden = false; document.body.style.overflow = 'hidden'; draw(); }
  function close() { modal.hidden = true; document.body.style.overflow = ''; }
  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  backdrop?.addEventListener('click', close);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });

  loadImg(TEMPLATES[0]);
})();
