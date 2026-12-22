(() => {
  "use strict";

  // 52 Languages of "I love you" with labels for live hover readout
  const LANGUAGES = [
    ["English", "I love you"],
    ["Hindi", "मैं तुमसे प्यार करता हूँ"],
    ["Spanish", "Te amo"],
    ["French", "Je t'aime"],
    ["German", "Ich liebe dich"],
    ["Italian", "Ti amo"],
    ["Portuguese", "Eu te amo"],
    ["Japanese", "愛してる"],
    ["Korean", "사랑해"],
    ["Chinese", "我爱你"],
    ["Russian", "Я тебя люблю"],
    ["Arabic", "أحبك"],
    ["Bengali", "আমি তোমায় ভালোবাসি"],
    ["Tamil", "நான் உன்னை காதலிக்கிறேன்"],
    ["Telugu", "నేను నిన్ను ప్రేమిస్తున్నాను"],
    ["Kannada", "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ"],
    ["Gujarati", "હું તને પ્રેમ કરું છું"],
    ["Marathi", "मी तुझ्यावर प्रेम करतो"],
    ["Punjabi", "ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ"],
    ["Malayalam", "ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു"],
    ["Odia", "ମୁଁ ତୁମକୁ ଭଲ ପାଏ"],
    ["Urdu", "میں تم سے پیار کرتا ہوں"],
    ["Thai", "ฉันรักคุณ"],
    ["Vietnamese", "Anh yêu em"],
    ["Indonesian", "Aku cinta kamu"],
    ["Tagalog", "Mahal kita"],
    ["Turkish", "Seni seviyorum"],
    ["Greek", "Σ' αγαπώ"],
    ["Polish", "Kocham cię"],
    ["Dutch", "Ik hou van jou"],
    ["Swedish", "Jag älskar dig"],
    ["Norwegian", "Jeg elsker deg"],
    ["Danish", "Jeg elsker dig"],
    ["Finnish", "Rakastan sinua"],
    ["Hungarian", "Szeretlek"],
    ["Romanian", "Te iubesc"],
    ["Czech", "Miluji tě"],
    ["Swahili", "Nakupenda"],
    ["Hawaiian", "Aloha au iā ʻoe"],
    ["Hebrew", "אני אוהב אותך"],
    ["Spanish (Alt)", "Te quiero"],
    ["Catalan", "T'estimo"],
    ["Italian (Alt)", "Ti voglio bene"],
    ["Yoruba", "Mo nifẹ rẹ"],
    ["Zulu", "Ngiyakuthanda"],
    ["Afrikaans", "Ek het jou lief"],
    ["Irish", "Tá grá agam duit"],
    ["Welsh", "Rwy'n dy garu di"],
    ["Croatian", "Volim te"],
    ["Slovenian", "Ljubim te"],
    ["Bulgarian", "Obicham te"],
    ["Estonian", "Ma armastan sind"],
  ];

  const BURST_COLORS = ["#fbcfe8", "#fde68a", "#f9a8d4", "#c4b5fd", "#ffffff", "#fda4af"];
  const W = 1080;
  const H = 1920;

  const els = {
    canvas: document.getElementById("sceneCanvas"),
    frame: document.getElementById("reelFrame"),
    langText: document.getElementById("langText"),
    hintChip: document.getElementById("hintChip"),
    radiusSlider: document.getElementById("radiusSlider"),
    modeButtons: Array.from(document.querySelectorAll(".pill-btn")),
    resetViewBtn: document.getElementById("resetViewBtn"),
    uploadBtn: document.getElementById("uploadBtn"),
    fileInput: document.getElementById("fileInput"),
    snapshotBtn: document.getElementById("snapshotBtn"),
  };

  const ctx = els.canvas.getContext("2d");

  const bwLayer = document.createElement("canvas");
  const colorLayer = document.createElement("canvas");
  const spotMask = document.createElement("canvas");
  bwLayer.width = colorLayer.width = spotMask.width = W;
  bwLayer.height = colorLayer.height = spotMask.height = H;

  // Interactive spatial hit-test list of placed words
  let wordBoxes = [];

  // Interactive click bursts & subtle ambient dust
  const bursts = [];
  const ripples = [];
  const ambient = Array.from({ length: 28 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H * 0.85,
    vx: (Math.random() - 0.5) * 10,
    vy: -5 - Math.random() * 10,
    r: 1 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
  }));

  const state = {
    mode: "spotlight", // spotlight | color | bw | invert
    radius: 165,
    wordCount: 0,

    // Target vs smoothed camera (zoom + center pan in world coords)
    zoom: 1,
    targetZoom: 1,
    camX: W * 0.5,
    camY: H * 0.5,
    targetCamX: W * 0.5,
    targetCamY: H * 0.5,

    // Target vs smoothed cursor in world coords
    pointerScreenX: W * 0.39,
    pointerScreenY: H * 0.35,
    spotX: W * 0.39,
    spotY: H * 0.35,
    targetSpotX: W * 0.39,
    targetSpotY: H * 0.35,
    pointerInside: false,
    hasInteracted: false,

    // Drag to pan
    dragging: false,
    dragMoved: false,
    lastDragX: 0,
    lastDragY: 0,

    hoveredLang: LANGUAGES[0],
    lastTs: 0,
  };

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function screenToWorld(sx, sy) {
    return [
      (sx - W / 2) / state.zoom + state.camX,
      (sy - H / 2) / state.zoom + state.camY,
    ];
  }

  function clampCameraTargets() {
    const halfW = W / (2 * state.targetZoom);
    const halfH = H / (2 * state.targetZoom);
    state.targetCamX = clamp(state.targetCamX, halfW, W - halfW);
    state.targetCamY = clamp(state.targetCamY, halfH, H - halfH);
  }

  // Pre-bake dual B&W & Color typographic portraits + hit-test word map
  function bakePortraitLayers(img, autoRemoveBg) {
    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = W;
    srcCanvas.height = H;
    const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
    sctx.fillStyle = "#000000";
    sctx.fillRect(0, 0, W, H);

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = W / H;
    let dw, dh, dx, dy;
    if (imgRatio > canvasRatio) {
      dh = H; dw = dh * imgRatio; dx = (W - dw) / 2; dy = 0;
    } else {
      dw = W; dh = dw / imgRatio; dx = 0; dy = (H - dh) * 0.16;
    }
    sctx.drawImage(img, dx, dy, dw, dh);

    const imgData = sctx.getImageData(0, 0, W, H);
    const data = imgData.data;

    if (autoRemoveBg) {
      const corners = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]];
      let sr = 0, sg = 0, sb = 0;
      for (const [cx, cy] of corners) {
        const i = (cy * W + cx) * 4;
        sr += data[i]; sg += data[i + 1]; sb += data[i + 2];
      }
      sr /= 4; sg /= 4; sb /= 4;
      const visited = new Uint8Array(W * H);
      const stack = [];
      const push = (x, y) => {
        if (x < 0 || x >= W || y < 0 || y >= H) return;
        const p = y * W + x;
        if (visited[p]) return;
        const i = p * 4;
        const dr = data[i] - sr, dg = data[i + 1] - sg, db = data[i + 2] - sb;
        if (dr * dr + dg * dg + db * db < 52 * 52) {
          visited[p] = 1;
          stack.push(p);
        }
      };
      for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
      for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
      while (stack.length) {
        const p = stack.pop();
        data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = 0;
        const x = p % W, y = (p - x) / W;
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
      }
      sctx.putImageData(imgData, 0, 0);
    }

    const bctx = bwLayer.getContext("2d");
    const cctx = colorLayer.getContext("2d");
    bctx.fillStyle = "#000000";
    bctx.fillRect(0, 0, W, H);
    cctx.fillStyle = "#000000";
    cctx.fillRect(0, 0, W, H);

    // Pure typographic portrait: NO underlying photo drawn, ONLY written text
    const fontSize = 7.4;
    const lineHeight = 6.9;
    const fontFamily = '"Segoe UI", "Nirmala UI", "Noto Sans", "Microsoft YaHei", "Malgun Gothic", "Yu Gothic", sans-serif';
    bctx.font = `800 ${fontSize}px ${fontFamily}`;
    cctx.font = `800 ${fontSize}px ${fontFamily}`;
    bctx.textBaseline = "middle";
    cctx.textBaseline = "middle";
    bctx.textAlign = "left";
    cctx.textAlign = "left";

    const sep = " ";
    let pi = 0;
    let row = 0;
    wordBoxes = [];

    const readPixel = (x, y) => {
      const ix = clamp(Math.round(x), 0, W - 1);
      const iy = clamp(Math.round(y), 0, H - 1);
      const i = (iy * W + ix) * 4;
      return [data[i], data[i + 1], data[i + 2]];
    };

    const sample = (x, y) => {
      // Soft 3-tap vertical average keeps eyes/brows/lips crisp while reducing noise
      const [r0, g0, b0] = readPixel(x, y - 1.5);
      const [r1, g1, b1] = readPixel(x, y);
      const [r2, g2, b2] = readPixel(x, y + 1.5);
      const r = r0 * 0.22 + r1 * 0.56 + r2 * 0.22;
      const g = g0 * 0.22 + g1 * 0.56 + g2 * 0.22;
      const b = b0 * 0.22 + b1 * 0.56 + b2 * 0.22;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luma < 5) return null;

      // Boost contrast & midtone brightness so pure text forms sharp features
      const norm = clamp((luma - 5) / 225, 0, 1);
      const bwVal = Math.round(clamp(Math.pow(norm, 0.72) * 255, 0, 255));
      const bwAlpha = clamp(0.28 + Math.pow(norm, 0.60) * 0.72, 0.25, 1);

      let cr = r * 1.28, cg = g * 1.22, cb = b * 1.24;
      const cl = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
      cr = clamp(Math.round(cl + (cr - cl) * 1.32), 0, 255);
      cg = clamp(Math.round(cl + (cg - cl) * 1.32), 0, 255);
      cb = clamp(Math.round(cl + (cb - cl) * 1.32), 0, 255);
      const cAlpha = clamp(0.38 + Math.pow(norm, 0.55) * 0.62, 0.35, 1);

      return { bwVal, bwAlpha, cr, cg, cb, cAlpha };
    };

    for (let y = fontSize * 0.5; y <= H; y += lineHeight) {
      let x = -((row * 37) % 110);
      while (x < W) {
        const entry = LANGUAGES[pi % LANGUAGES.length];
        const phrase = entry[1];
        pi++;
        const w = bctx.measureText(phrase + sep).width;
        if (w <= 0) { x += 24; continue; }

        // Dense horizontal gradient stops (1 per ~5px) preserve script shaping AND fine detail
        const steps = clamp(Math.ceil(w / 5), 2, 24);
        let anyVisible = false;
        const pts = [];
        for (let sIdx = 0; sIdx <= steps; sIdx++) {
          const s = sIdx / steps;
          const info = sample(x + w * s, y);
          if (info) anyVisible = true;
          pts.push({ s, info });
        }

        if (anyVisible) {
          const bwGrad = bctx.createLinearGradient(x, 0, x + w, 0);
          const colGrad = cctx.createLinearGradient(x, 0, x + w, 0);
          for (const p of pts) {
            if (p.info) {
              const { bwVal, bwAlpha, cr, cg, cb, cAlpha } = p.info;
              bwGrad.addColorStop(p.s, `rgba(${bwVal},${bwVal},${bwVal},${bwAlpha.toFixed(3)})`);
              colGrad.addColorStop(p.s, `rgba(${cr},${cg},${cb},${cAlpha.toFixed(3)})`);
            } else {
              bwGrad.addColorStop(p.s, "rgba(0,0,0,0)");
              colGrad.addColorStop(p.s, "rgba(0,0,0,0)");
            }
          }
          bctx.fillStyle = bwGrad;
          bctx.fillText(phrase, x, y);
          cctx.fillStyle = colGrad;
          cctx.fillText(phrase, x, y);

          wordBoxes.push({ x, y: y - lineHeight / 2, w, h: lineHeight, entry });
        }

        x += w;
      }
      row++;
    }

    state.wordCount = wordBoxes.length;
  }

  function findHoveredLanguage(wx, wy) {
    for (let i = 0; i < wordBoxes.length; i++) {
      const b = wordBoxes[i];
      if (wy >= b.y && wy <= b.y + b.h && wx >= b.x && wx <= b.x + b.w) {
        return b.entry;
      }
    }
    return null;
  }

  function spawnBurst(wx, wy) {
    ripples.push({ x: wx, y: wy, r: 10, maxR: state.radius * 1.45, alpha: 0.9 });
    for (let i = 0; i < 8; i++) {
      const entry = LANGUAGES[Math.floor(Math.random() * LANGUAGES.length)];
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
      const speed = 35 + Math.random() * 75;
      bursts.push({
        x: wx,
        y: wy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        text: entry[1],
        color: BURST_COLORS[i % BURST_COLORS.length],
        size: 13 + Math.random() * 8,
        life: 1.0,
        decay: 0.42 + Math.random() * 0.25,
      });
    }
  }

  function drawCursor(sx, sy) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 21);
    ctx.lineTo(5.6, 15.8);
    ctx.lineTo(10, 24);
    ctx.lineTo(13.2, 22.3);
    ctx.lineTo(8.8, 14.2);
    ctx.lineTo(15.6, 14.2);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#111";
    ctx.stroke();
    ctx.restore();
  }

  function updateHUD() {
    const [langName, phrase] = state.hoveredLang;
    els.langText.textContent = `${langName} · ${phrase}`;
  }

  function renderFrame(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min((ts - state.lastTs) / 1000, 0.05);
    state.lastTs = ts;

    // Gentle idle breathing glow before first pointer interaction
    if (!state.hasInteracted && !state.pointerInside) {
      state.targetSpotX = W * 0.39 + Math.sin(ts * 0.0007) * 32;
      state.targetSpotY = H * 0.35 + Math.cos(ts * 0.00055) * 28;
      const idleHit = findHoveredLanguage(state.targetSpotX, state.targetSpotY);
      if (idleHit) state.hoveredLang = idleHit;
    }

    // Smooth spring interpolation
    const ease = 1 - Math.exp(-12 * dt);
    state.zoom = lerp(state.zoom, state.targetZoom, ease);
    state.camX = lerp(state.camX, state.targetCamX, ease);
    state.camY = lerp(state.camY, state.targetCamY, ease);
    state.spotX = lerp(state.spotX, state.targetSpotX, 1 - Math.exp(-16 * dt));
    state.spotY = lerp(state.spotY, state.targetSpotY, 1 - Math.exp(-16 * dt));

    ctx.save();
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);

    // Camera transform
    ctx.translate(W / 2, H / 2);
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.camX, -state.camY);

    const r = state.radius / Math.pow(state.zoom, 0.35);

    if (state.mode === "color") {
      ctx.drawImage(colorLayer, 0, 0);
    } else if (state.mode === "bw") {
      ctx.drawImage(bwLayer, 0, 0);
    } else {
      const baseLayer = state.mode === "invert" ? colorLayer : bwLayer;
      const revealLayer = state.mode === "invert" ? bwLayer : colorLayer;

      ctx.drawImage(baseLayer, 0, 0);

      // Feathered circular reveal mask
      const mctx = spotMask.getContext("2d");
      mctx.globalCompositeOperation = "source-over";
      mctx.clearRect(0, 0, W, H);
      mctx.drawImage(revealLayer, 0, 0);
      mctx.globalCompositeOperation = "destination-in";
      const maskGrad = mctx.createRadialGradient(
        state.spotX, state.spotY, r * 0.14,
        state.spotX, state.spotY, r
      );
      maskGrad.addColorStop(0, "rgba(255,255,255,1)");
      maskGrad.addColorStop(0.58, "rgba(255,255,255,0.94)");
      maskGrad.addColorStop(1, "rgba(255,255,255,0)");
      mctx.fillStyle = maskGrad;
      mctx.fillRect(0, 0, W, H);
      mctx.globalCompositeOperation = "source-over";

      ctx.drawImage(spotMask, 0, 0);

      // Soft warm/rose glow halo
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const halo = ctx.createRadialGradient(
        state.spotX, state.spotY, 6,
        state.spotX, state.spotY, r * 1.24
      );
      halo.addColorStop(0, state.mode === "invert" ? "rgba(255,255,255,0.22)" : "rgba(255,224,210,0.34)");
      halo.addColorStop(0.45, state.mode === "invert" ? "rgba(200,200,220,0.12)" : "rgba(244,114,182,0.24)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(state.spotX, state.spotY, r * 1.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Click ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 260 * dt;
      rp.alpha -= 1.15 * dt;
      if (rp.alpha <= 0) { ripples.splice(i, 1); continue; }
      ctx.save();
      ctx.strokeStyle = `rgba(249,168,212,${rp.alpha.toFixed(3)})`;
      ctx.lineWidth = 2.5 / state.zoom;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Click bursts of floating multilingual phrases
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy -= 18 * dt;
      b.life -= b.decay * dt;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = clamp(b.life, 0, 1);
      ctx.font = `italic 700 ${(b.size / Math.pow(state.zoom, 0.35)).toFixed(1)}px "Georgia", "Nirmala UI", sans-serif`;
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.textAlign = "center";
      ctx.fillText(b.text, b.x, b.y);
      ctx.restore();
    }

    ctx.restore();

    // Subtle ambient shimmer dust
    ctx.save();
    for (const a of ambient) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.y < -10) { a.y = H * 0.85; a.x = Math.random() * W; }
      const tw = 0.4 + 0.6 * Math.sin(ts * 0.002 + a.phase);
      ctx.globalAlpha = 0.25 * tw;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Custom crisp cursor arrow inside frame
    if (state.pointerInside && !state.dragging) {
      drawCursor(state.pointerScreenX, state.pointerScreenY);
    }

    updateHUD();
    requestAnimationFrame(renderFrame);
  }

  function resetView() {
    state.targetZoom = 1;
    state.targetCamX = W * 0.5;
    state.targetCamY = H * 0.5;
  }

  function bindEvents() {
    const getCanvasPos = (e) => {
      const rect = els.frame.getBoundingClientRect();
      return [
        clamp(((e.clientX - rect.left) / rect.width) * W, 0, W),
        clamp(((e.clientY - rect.top) / rect.height) * H, 0, H),
      ];
    };

    const dismissHint = () => {
      if (!state.hasInteracted) {
        state.hasInteracted = true;
        els.hintChip.classList.add("hidden");
      }
    };

    els.frame.addEventListener("pointerenter", (e) => {
      if (e.target.closest(".bottom-dock")) return;
      state.pointerInside = true;
    });

    els.frame.addEventListener("pointerleave", () => {
      state.pointerInside = false;
      state.dragging = false;
      els.frame.classList.remove("dragging");
    });

    els.frame.addEventListener("pointermove", (e) => {
      if (e.target.closest(".bottom-dock")) {
        state.pointerInside = false;
        return;
      }
      dismissHint();
      state.pointerInside = true;
      const [sx, sy] = getCanvasPos(e);
      state.pointerScreenX = sx;
      state.pointerScreenY = sy;

      if (state.dragging && state.targetZoom > 1.02) {
        const dx = (sx - state.lastDragX) / state.zoom;
        const dy = (sy - state.lastDragY) / state.zoom;
        if (Math.hypot(sx - state.lastDragX, sy - state.lastDragY) > 2) state.dragMoved = true;
        state.targetCamX -= dx;
        state.targetCamY -= dy;
        clampCameraTargets();
        state.lastDragX = sx;
        state.lastDragY = sy;
      }

      const [wx, wy] = screenToWorld(sx, sy);
      state.targetSpotX = wx;
      state.targetSpotY = wy;
      const hit = findHoveredLanguage(wx, wy);
      if (hit) state.hoveredLang = hit;
    });

    els.frame.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".bottom-dock")) return;
      dismissHint();
      const [sx, sy] = getCanvasPos(e);
      state.dragging = true;
      state.dragMoved = false;
      state.lastDragX = sx;
      state.lastDragY = sy;
      if (state.targetZoom > 1.02) els.frame.classList.add("dragging");
    });

    window.addEventListener("pointerup", (e) => {
      if (!state.dragging) return;
      const wasMoved = state.dragMoved;
      state.dragging = false;
      els.frame.classList.remove("dragging");
      if (!wasMoved && !e.target.closest?.(".bottom-dock") && els.frame.contains(e.target)) {
        const [sx, sy] = getCanvasPos(e);
        const [wx, wy] = screenToWorld(sx, sy);
        spawnBurst(wx, wy);
      }
    });

    els.frame.addEventListener("dblclick", (e) => {
      if (e.target.closest(".bottom-dock")) return;
      resetView();
    });

    // Scroll wheel zoom centered right on the cursor
    els.frame.addEventListener("wheel", (e) => {
      if (e.target.closest(".bottom-dock")) return;
      e.preventDefault();
      dismissHint();
      const [sx, sy] = getCanvasPos(e);
      const [wxBefore, wyBefore] = screenToWorld(sx, sy);
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      state.targetZoom = clamp(state.targetZoom * factor, 1, 16);
      // Adjust camera target so cursor stays locked to the same word
      state.targetCamX = wxBefore - (sx - W / 2) / state.targetZoom;
      state.targetCamY = wyBefore - (sy - H / 2) / state.targetZoom;
      clampCameraTargets();
    }, { passive: false });

    // Mode buttons
    els.modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mode = btn.dataset.mode;
        els.modeButtons.forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    // Glow radius slider
    els.radiusSlider.addEventListener("input", () => {
      state.radius = Number(els.radiusSlider.value);
    });

    // Reset view
    els.resetViewBtn.addEventListener("click", resetView);

    // Upload photo
    const handleFile = (file) => {
      if (!file || !file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const img = await loadImage(ev.target.result);
        bakePortraitLayers(img, true);
        resetView();
      };
      reader.readAsDataURL(file);
    };
    els.uploadBtn.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", (e) => {
      if (e.target.files?.[0]) handleFile(e.target.files[0]);
      e.target.value = "";
    });

    ["dragenter", "dragover"].forEach((evt) => {
      els.frame.addEventListener(evt, (e) => {
        e.preventDefault();
        els.frame.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      els.frame.addEventListener(evt, (e) => {
        e.preventDefault();
        els.frame.classList.remove("dragover");
      });
    });
    els.frame.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFile(f);
    });

    // Snapshot PNG
    els.snapshotBtn.addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = "love-letter-interactive.png";
      link.href = els.canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "r" || e.key === "R") resetView();
    });
  }

  async function init() {
    bindEvents();
    const src = window.DEFAULT_PORTRAIT?.cutout;
    if (src) {
      const img = await loadImage(src);
      bakePortraitLayers(img, false);
    }
    requestAnimationFrame(renderFrame);
  }

  init();
})();
