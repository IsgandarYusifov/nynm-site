/* ==========================================================================
   THE 2027 PACT — STARK NIKE / A24 HIGH-CONTRAST B&W POSTER GENERATOR
   ========================================================================== */
(function () {
  const DEFAULT_RULES = [
    { id: 'r1', text: 'Leave 2026 excuses behind', on: true, custom: false },
    { id: 'r2', text: 'Finish everything I start', on: true, custom: false },
    { id: 'r3', text: 'Protect my sleep, focus, and energy', on: true, custom: false },
    { id: 'r4', text: 'Show up long after January 1', on: true, custom: false },
    { id: 'r5', text: 'Cut toxic noise and dead habits', on: false, custom: false },
    { id: 'r6', text: 'Build something I actually respect', on: false, custom: false }
  ];

  let rules = DEFAULT_RULES.map((r) => ({ ...r }));
  let locked = false;
  let serial = String(Math.floor(1000 + Math.random() * 8900));

  const emblem = new Image();
  emblem.src = 'assets/102_wojak_nynm_pfp_emblem.jpg';

  const togglesEl = document.getElementById('pactToggles');
  const handleEl = document.getElementById('pactHandle');
  const droppedEl = document.getElementById('pactDropped');
  const customInput = document.getElementById('customGoalInput');
  const addBtn = document.getElementById('addGoalBtn');
  const lockBtn = document.getElementById('commitLockBtn');
  const dlBtn = document.getElementById('downloadPactBtn');
  const shareBtn = document.getElementById('sharePactBtn');
  const counterEl = document.getElementById('pactCounterLabel');
  const flashEl = document.getElementById('commitFlash');
  const canvas = document.getElementById('pactCanvas');

  if (!canvas || !togglesEl) return;
  const ctx = canvas.getContext('2d');
  emblem.onload = () => drawPoster();

  function activeRules() { return rules.filter((r) => r.on).slice(0, 6); }

  function renderToggles() {
    togglesEl.innerHTML = '';
    const count = activeRules().length;
    if (counterEl) counterEl.textContent = `${count} standard${count === 1 ? '' : 's'} ${locked ? 'signed' : 'selected'}`;

    rules.forEach((rule) => {
      const row = document.createElement('div');
      row.className = 'stmt-row' + (rule.on ? ' is-on' : '');
      row.setAttribute('role', 'checkbox');
      row.setAttribute('aria-checked', String(rule.on));
      row.tabIndex = 0;

      const txt = document.createElement('span');
      txt.className = 'stmt-text';
      txt.textContent = rule.text;

      const st = document.createElement('span');
      st.className = 'stmt-state';
      st.textContent = rule.on ? 'Locked' : '+';

      row.appendChild(txt);
      if (rule.custom) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'stmt-rm';
        rm.textContent = '×';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          rules = rules.filter((x) => x.id !== rule.id);
          window.NYNMSound?.click();
          renderToggles();
          drawPoster();
        });
        row.appendChild(rm);
      } else {
        row.appendChild(st);
      }

      const flip = () => {
        if (!rule.on && activeRules().length >= 6) {
          window.NYNMToast?.('Up to 6 standards fit cleanly on the poster.');
          return;
        }
        rule.on = !rule.on;
        locked = false;
        window.NYNMSound?.click();
        renderToggles();
        drawPoster();
      };

      row.addEventListener('click', flip);
      row.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
      });

      togglesEl.appendChild(row);
    });

    updateShare();
  }

  function drawPoster() {
    const W = canvas.width, H = canvas.height;

    // Pure Stark Gallery Black
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, W, H);

    // Crisp outer editorial hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // Top Header Row
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.font = '600 18px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DAY 1  ·  #NYNM', 72, 92);
    ctx.textAlign = 'right';
    ctx.fillText(`No. ${serial}`, W - 72, 92);

    // Monumental Editorial Title (Archivo Heavy + Instrument Serif Italic)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px "Archivo", Helvetica, Arial, sans-serif';
    ctx.fillText('New Year,', 68, 202);
    ctx.font = 'italic 400 108px "Instrument Serif", Georgia, serif';
    ctx.fillText('New Me.', 68, 294);

    // Crisp Circular Wojak Emblem top-right
    const ex = W - 134, ey = 212, er = 62;
    ctx.save();
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.clip();
    if (emblem.complete && emblem.naturalWidth > 0) {
      ctx.drawImage(emblem, ex - er, ey - er, er * 2, er * 2);
    }
    ctx.restore();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.stroke();

    // Pure White Editorial Rule
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(72, 338, W - 144, 2);

    // Identity + Strikethrough 2026 Weight (smart fit & zero collision)
    function fitText(str, maxW) {
      let s = str;
      if (ctx.measureText(s).width <= maxW) return s;
      while (s.length > 2 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      return s.trimEnd() + '…';
    }

    const handle = handleEl.value.trim() || 'Anonymous';
    const dropped = droppedEl.value.trim() || 'Excuses and hesitation';

    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.font = '500 16px "DM Sans", sans-serif';
    ctx.fillText('Signed by', 72, 384);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px "Archivo", sans-serif';
    ctx.fillText(fitText(handle, 340), 72, 422);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.font = '500 16px "DM Sans", sans-serif';
    ctx.fillText('Left in 2026', W - 72, 384);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '700 23px "DM Sans", sans-serif';
    const dTxt = fitText(dropped, 370);
    const dW = ctx.measureText(dTxt).width;
    ctx.fillText(dTxt, W - 72, 420);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W - 72 - dW - 6, 412);
    ctx.lineTo(W - 66, 412);
    ctx.stroke();

    // Standards List (auto-shrink font + clean ellipsis so nothing clips mid-word)
    ctx.textAlign = 'left';
    let y = 502;
    activeRules().forEach((item, idx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.44)';
      ctx.font = '700 16px "Archivo", sans-serif';
      ctx.fillText(`0${idx + 1}`, 72, y);

      const maxRuleW = W - 200;
      let fs = 32;
      ctx.font = `800 ${fs}px "Archivo", sans-serif`;
      while (fs > 21 && ctx.measureText(item.text).width > maxRuleW) {
        fs -= 2;
        ctx.font = `800 ${fs}px "Archivo", sans-serif`;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fitText(item.text, maxRuleW), 124, y + 2);

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(72, y + 24); ctx.lineTo(W - 72, y + 24); ctx.stroke();
      y += 74;
    });

    // Stark Solid White Signed Bar
    if (locked) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(72, H - 178, 250, 48);
      ctx.fillStyle = '#000000';
      ctx.font = '800 17px "Archivo", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SIGNED FOR 2027 ✓', 197, H - 148);
    }

    // Minimalist Footer
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(72, H - 100); ctx.lineTo(W - 72, H - 100); ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Archivo", sans-serif';
    ctx.fillText('New Year, New Me.', 72, H - 62);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 17px "DM Sans", sans-serif';
    ctx.fillText('#NYNM · @newyearnewmeX_', W - 72, H - 62);
  }

  function updateShare() {
    const dropped = droppedEl.value.trim() || 'old excuses';
    const text = `Day 1 starts January 1.\n\nleaving ${dropped.toLowerCase()} in 2026.\n\n#NYNM @newyearnewmeX_`;
    if (shareBtn) shareBtn.href = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  }

  function addCustom() {
    const val = customInput.value.trim();
    if (!val) return;
    rules.unshift({ id: 'c' + Date.now(), text: val, on: activeRules().length < 6, custom: true });
    customInput.value = '';
    locked = false;
    window.NYNMSound?.click();
    renderToggles();
    drawPoster();
  }

  addBtn.addEventListener('click', addCustom);
  customInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
  handleEl.addEventListener('input', () => { drawPoster(); updateShare(); });
  droppedEl.addEventListener('input', () => { drawPoster(); updateShare(); });

  lockBtn.addEventListener('click', () => {
    if (activeRules().length === 0) { window.NYNMToast?.('Select at least one standard.'); return; }
    locked = true;
    serial = String(Math.floor(1000 + Math.random() * 8900));
    window.NYNMSound?.impact();
    renderToggles();
    drawPoster();
    flashEl.classList.remove('is-flashing');
    void flashEl.offsetWidth;
    flashEl.classList.add('is-flashing');
    window.NYNMToast?.('Signed for 2027 — poster ready to download.');
  });

  dlBtn.addEventListener('click', () => {
    if (!locked) { locked = true; renderToggles(); drawPoster(); }
    const a = document.createElement('a');
    a.download = `NYNM_2027_Pact_${serial}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    window.NYNMSound?.click();
    window.NYNMToast?.('Poster downloaded.');
  });

  renderToggles();
  drawPoster();
})();
