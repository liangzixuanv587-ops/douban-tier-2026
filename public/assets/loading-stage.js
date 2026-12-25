/**
 * Act 2 Loading Stage + Integral Growing Hero Ribbon Engine:
 *  1. Interactive 3D Volumetric Particle Typography morphing continuously between
 *     「夯」 (Chartreuse #d8ff3e) and 「拉」 (Crimson #ff3b30), floating & gently spinning
 *     in mid-air while responding smoothly to mouse movement in 3D space!
 *  2. Modular Grid-Tile Matrix Transition (Act 1 -> Act 2 cyber frame wipe).
 *  3. Unified Integral Growing Brand-Palette Ribbon Arrow on full-screen HiDPI Canvas:
 *     - Strictly uses our main visual palette (#d8ff3e -> #f7aa34 -> #f28065 -> #ff3b30)
 *     - Sculpted arrowhead is seamlessly integrated with the 108px ribbon body and
 *       continuously leads the growing tip from start to finish (never pops in abruptly!)
 *     - Persists crisp behind Act 3's frosted-glass windows!
 */
(function (global) {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    const x = clamp(t, 0, 1);
    return 1 - Math.pow(1 - x, 3);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgb(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t)),
    ];
  }

  function evalCubic(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    return {
      x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
      y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
    };
  }

  /**
   * Sample a bold CJK character into a true 3D volumetric point cloud
   * (multi-layer Z depth extrusion + slightly denser glowing rim particles).
   */
  function buildCharPointCloud(char, targetCount = 1550) {
    const size = 240;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 186px "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Heiti SC", sans-serif';
    ctx.fillText(char, size / 2, size / 2 + 8);

    const img = ctx.getImageData(0, 0, size, size).data;
    const surfacePts = [];
    const step = 3;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alpha = img[(y * size + x) * 4 + 3];
        if (alpha > 110) {
          // Detect stroke edges for crisp glowing volumetric rim
          const leftA = x >= step ? img[(y * size + (x - step)) * 4 + 3] : 0;
          const rightA = x + step < size ? img[(y * size + (x + step)) * 4 + 3] : 0;
          const topA = y >= step ? img[((y - step) * size + x) * 4 + 3] : 0;
          const botA = y + step < size ? img[((y + step) * size + x) * 4 + 3] : 0;
          const isEdge = leftA < 110 || rightA < 110 || topA < 110 || botA < 110;
          surfacePts.push({
            x: (x - size / 2) * 1.95,
            y: (y - size / 2) * 1.95,
            isEdge,
          });
        }
      }
    }

    if (surfacePts.length === 0) {
      return Array.from({ length: targetCount }, (_, i) => ({
        x: Math.cos(i) * 80,
        y: Math.sin(i) * 80,
        z: 0,
        isEdge: true,
      }));
    }

    // Extrude into 5 depth layers [-42 .. +42] for unmistakable 3D solid typography!
    const layers = [-40, -20, 0, 20, 40];
    const pool = [];
    for (const p of surfacePts) {
      // Edge points populate all 5 depth slices (forming crisp 3D side walls), interior populates front/mid/back
      const useLayers = p.isEdge ? layers : [-40, 0, 40];
      for (const lz of useLayers) {
        pool.push({
          x: p.x + (Math.random() - 0.5) * 4.5,
          y: p.y + (Math.random() - 0.5) * 4.5,
          z: lz + (Math.random() - 0.5) * 6,
          isEdge: p.isEdge || Math.abs(lz) >= 35,
        });
      }
    }

    // Shuffle deterministically & sample exact targetCount
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const out = [];
    for (let i = 0; i < targetCount; i++) {
      out.push(pool[i % pool.length]);
    }
    // Sort by (x + y * 0.3) so morphing flows gracefully across space
    out.sort((a, b) => (a.x + a.y * 0.35) - (b.x + b.y * 0.35));
    return out;
  }

  /**
   * Sample the monumental Image-2 inspired ribbon path in normalized [1440 x 900] space
   * with uniform arc-length parameterization for buttery-smooth integral growth.
   */
  function sampleGrandRibbonPoints(W, H) {
    const sx = W / 1440;
    const sy = H / 900;
    const pt = (x, y) => ({ x: x * sx, y: y * sy });

    const segs = [
      [pt(210, -70), pt(268, 255), pt(580, 422), pt(1070, 316)],
      [pt(1070, 316), pt(1375, 250), pt(1495, 386), pt(1342, 498)],
      [pt(1342, 498), pt(1182, 614), pt(852, 480), pt(894, 702)],
      [pt(894, 702), pt(908, 772), pt(930, 808), pt(950, 842)],
    ];

    const raw = [];
    for (const [p0, p1, p2, p3] of segs) {
      const steps = 80;
      for (let i = 0; i < steps; i++) raw.push(evalCubic(p0, p1, p2, p3, i / steps));
    }
    raw.push(segs[segs.length - 1][3]);

    const cum = [0];
    for (let i = 1; i < raw.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
    }
    const totalLen = cum[cum.length - 1] || 1;
    const samples = 340;
    const pts = [];
    let j = 0;
    for (let i = 0; i <= samples; i++) {
      const d = (i / samples) * totalLen;
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const segL = cum[j + 1] - cum[j] || 1;
      const f = (d - cum[j]) / segL;
      pts.push({
        x: raw[j].x + (raw[j + 1].x - raw[j].x) * f,
        y: raw[j].y + (raw[j + 1].y - raw[j].y) * f,
      });
    }
    return pts;
  }

  /**
   * Pure Brand Color Stops along the Ribbon:
   * 夯 (#d8ff3e) -> 顶级 (#f7aa34) -> 人上人 (#f28065) -> 拉完了 (#ff3b30)
   */
  const BRAND_STOPS = [
    { u: 0.0, rgb: [216, 255, 62] },   // #d8ff3e 夯
    { u: 0.36, rgb: [247, 170, 52] },  // #f7aa34 顶级
    { u: 0.68, rgb: [242, 128, 101] }, // #f28065 人上人
    { u: 1.0, rgb: [255, 59, 48] },    // #ff3b30 拉完了
  ];

  function sampleBrandColor(u) {
    const t = clamp(u, 0, 1);
    for (let i = 0; i < BRAND_STOPS.length - 1; i++) {
      const a = BRAND_STOPS[i];
      const b = BRAND_STOPS[i + 1];
      if (t >= a.u && t <= b.u) {
        const local = (t - a.u) / Math.max(0.0001, b.u - a.u);
        const rgb = lerpRgb(a.rgb, b.rgb, local);
        return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      }
    }
    return 'rgb(255, 59, 48)';
  }

  class LoadingStageController {
    constructor(opts) {
      this.stageEl = opts.stageEl;
      this.particleCanvas = opts.particleCanvas;
      this.pCtx = this.particleCanvas.getContext('2d');
      this.ribbonCanvas = opts.ribbonCanvas;
      this.rCtx = this.ribbonCanvas.getContext('2d');
      this.statusTextEl = opts.statusTextEl;
      this.dotsZhEl = opts.dotsZhEl;
      this.dotsEnEl = opts.dotsEnEl;

      this.running = false;
      this.rafId = null;
      this.ribbonVisible = false;
      this.ribbonProgress = 0;
      this.ribbonPts = [];

      // 3D Particle Sculpture state ("夯" <-> "拉")
      this.cloudHang = buildCharPointCloud('夯', 1550);
      this.cloudLa = buildCharPointCloud('拉', 1550);
      this.particles = this.cloudHang.map((p, i) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        seed: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
        size: p.isEdge ? (1.9 + Math.random() * 1.4) : (1.2 + Math.random() * 1.1),
        vortexDir: (i % 2 === 0 ? 1 : -1) * (0.6 + Math.random() * 0.8),
        scatterR: 45 + Math.random() * 95,
      }));

      this.morphCycleStart = performance.now();
      this.mouseTargetX = 0;
      this.mouseTargetY = 0;
      this.mouseCurX = 0;
      this.mouseCurY = 0;
      this.fadeAlpha = 1;
      this.fadingOut = false;

      this._onPointerMove = (e) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        this.mouseTargetX = clamp(nx, -1, 1);
        this.mouseTargetY = clamp(ny, -1, 1);
      };
      this._onResize = () => this._handleResize();

      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
      window.addEventListener('resize', this._onResize, { passive: true });
      this._handleResize();
    }

    _handleResize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = window.innerWidth || 1280;
      this.h = window.innerHeight || 720;

      for (const c of [this.particleCanvas, this.ribbonCanvas]) {
        c.width = Math.round(this.w * dpr);
        c.height = Math.round(this.h * dpr);
        c.style.width = `${this.w}px`;
        c.style.height = `${this.h}px`;
      }
      this.pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.rCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.ribbonPts = sampleGrandRibbonPoints(this.w, this.h);
      if (this.ribbonVisible) {
        this._drawGrandRibbon(this.ribbonProgress);
      }
    }

    start(statusMsg = '正在连接豆瓣...') {
      this._handleResize();
      this.running = true;
      this.fadingOut = false;
      this.fadeAlpha = 1;
      this.morphCycleStart = performance.now();
      this.setStatus(statusMsg);
      this.resetGrandArrow();

      let lastNow = performance.now();
      const tick = (now) => {
        if (!this.running) return;
        const dt = Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000));
        lastNow = now;
        this._frameParticles(now, dt);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.pCtx.clearRect(0, 0, this.w, this.h);
    }

    setProgress() {
      // Ellipsis + subtle status line handle loading indication cleanly
    }

    setStatus(text) {
      if (this.statusTextEl) this.statusTextEl.textContent = text;
    }

    _frameParticles(now, dt) {
      const ctx = this.pCtx;
      const W = this.w;
      const H = this.h;
      const t = now / 1000;

      // Animate cycling ellipsis ("." -> ".." -> "..." -> "....")
      const dotStep = Math.floor(t * 2.4) % 4 + 1;
      const dots = '.'.repeat(dotStep);
      if (this.dotsZhEl) this.dotsZhEl.textContent = dots;
      if (this.dotsEnEl) this.dotsEnEl.textContent = dots;

      if (this.fadingOut) {
        this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.8);
      }

      ctx.clearRect(0, 0, W, H);
      if (this.fadeAlpha <= 0.01) return;

      // Cycle smoothly: Hold 夯 (1.6s) -> Morph 夯->拉 (1.1s) -> Hold 拉 (1.6s) -> Morph 拉->夯 (1.1s)
      const cycleDur = 5.4;
      const cyc = ((now - this.morphCycleStart) / 1000) % cycleDur;
      let morphT = 0; // 0 = 夯, 1 = 拉
      let scatterAmt = 0;
      if (cyc < 1.6) {
        morphT = 0;
        scatterAmt = 0;
      } else if (cyc < 2.7) {
        const m = (cyc - 1.6) / 1.1;
        morphT = easeInOutCubic(m);
        scatterAmt = Math.sin(m * Math.PI);
      } else if (cyc < 4.3) {
        morphT = 1;
        scatterAmt = 0;
      } else {
        const m = (cyc - 4.3) / 1.1;
        morphT = 1 - easeInOutCubic(m);
        scatterAmt = Math.sin(m * Math.PI);
      }

      // Smooth spring mouse-driven 3D rotation + gentle autonomous levitation spin
      this.mouseCurX += (this.mouseTargetX - this.mouseCurX) * Math.min(1, dt * 7.5);
      this.mouseCurY += (this.mouseTargetY - this.mouseCurY) * Math.min(1, dt * 7.5);

      const rotY = Math.sin(t * 0.65) * 0.45 + this.mouseCurX * 0.96;
      const rotX = Math.cos(t * 0.48) * 0.14 - this.mouseCurY * 0.62;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const scaleFactor = clamp(Math.min(W, H) / 720, 0.62, 1.32);
      const focal = 720;
      const cx = W / 2;
      const cy = H / 2 - 10 + Math.sin(t * 1.45) * 10;

      // Soft ambient nebula bloom behind the 3D particle glyph matching current morph color
      const hangRgb = [216, 255, 62];
      const laRgb = [255, 59, 48];
      const midRgb = [247, 170, 52];
      const coreRgb = morphT < 0.5
        ? lerpRgb(hangRgb, midRgb, morphT * 2)
        : lerpRgb(midRgb, laRgb, (morphT - 0.5) * 2);

      ctx.save();
      ctx.globalAlpha = this.fadeAlpha;
      const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(W, H) * 0.44);
      halo.addColorStop(0, `rgba(${coreRgb[0]}, ${coreRgb[1]}, ${coreRgb[2]}, 0.16)`);
      halo.addColorStop(0.55, `rgba(${coreRgb[0]}, ${coreRgb[1]}, ${coreRgb[2]}, 0.04)`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      // Project & render all 3D volumetric particles with additive sparkle
      ctx.globalCompositeOperation = 'lighter';
      const n = this.particles.length;
      for (let i = 0; i < n; i++) {
        const pt = this.particles[i];
        const a = this.cloudHang[i];
        const b = this.cloudLa[i];

        // 3D Morph + swirling curl-vortex dispersion mid-transition
        let px = lerp(a.x, b.x, morphT);
        let py = lerp(a.y, b.y, morphT);
        let pz = lerp(a.z, b.z, morphT);

        if (scatterAmt > 0.005) {
          const swirlAng = pt.seed + scatterAmt * 3.1 * pt.vortexDir;
          px += Math.cos(swirlAng) * pt.scatterR * scatterAmt;
          py += Math.sin(swirlAng) * pt.scatterR * scatterAmt;
          pz += Math.sin(swirlAng * 1.5) * pt.scatterR * 0.9 * scatterAmt;
        }

        // Subtle organic living shimmer on every particle
        px += Math.sin(t * 2.1 * pt.speed + pt.seed) * 2.6;
        py += Math.cos(t * 1.8 * pt.speed + pt.seed) * 2.6;
        pz += Math.sin(t * 1.5 + pt.seed * 2) * 3.2;

        px *= scaleFactor;
        py *= scaleFactor;
        pz *= scaleFactor;

        // 3D Y-axis then X-axis rotation
        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const persp = focal / Math.max(120, focal + z2 + 120);
        const sx = cx + x1 * persp;
        const sy = cy + y2 * persp;
        const r = Math.max(0.75, pt.size * persp * scaleFactor);

        const depthGlow = clamp((180 - z2) / 360, 0.22, 1);
        const twinkle = 0.72 + 0.28 * Math.sin(t * 3.6 * pt.speed + pt.seed);
        const alpha = depthGlow * twinkle * 0.88 * this.fadeAlpha;

        // Blend sparkling white core on closest front particles
        const whiteMix = depthGlow > 0.75 ? (depthGlow - 0.75) * 2.2 : 0;
        const cr = Math.round(lerp(coreRgb[0], 255, whiteMix));
        const cg = Math.round(lerp(coreRgb[1], 255, whiteMix));
        const cb = Math.round(lerp(coreRgb[2], 255, whiteMix));

        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Draw the Monumental Integral Growing Ribbon Arrow at progress frac (0..1):
     *  - Brand colors ONLY: #d8ff3e (夯) -> #f7aa34 (顶级) -> #f28065 (人上人) -> #ff3b30 (拉完了)
     *  - Smooth sculpted arrowhead is an INTEGRAL continuation of the ribbon body and
     *    glides continuously at the live growing tip!
     */
    _drawGrandRibbon(frac) {
      const ctx = this.rCtx;
      const W = this.w;
      const H = this.h;
      const pts = this.ribbonPts;
      ctx.clearRect(0, 0, W, H);
      if (!pts || pts.length < 4 || frac <= 0.005) return;

      const scaleUnit = Math.min(W / 1440, H / 900);
      const ribbonW = Math.max(66, Math.round(108 * Math.max(0.68, scaleUnit)));
      const maxIdx = pts.length - 1;
      const tipFloat = clamp(frac, 0, 1) * maxIdx;
      const tipIdx = Math.max(2, Math.floor(tipFloat));

      // Leave clean neck recess so sculpted filled arrowhead merges seamlessly into the ribbon body
      const neckBackSteps = Math.min(tipIdx - 1, 7);
      const bodyEndIdx = Math.max(1, tipIdx - neckBackSteps);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Draw ribbon body in smooth gradient-colored overlapping slices along arc-length
      const sliceStep = 3;
      ctx.lineWidth = ribbonW;
      for (let i = 0; i < bodyEndIdx; i += sliceStep) {
        const iNext = Math.min(bodyEndIdx, i + sliceStep + 1);
        const u0 = i / maxIdx;
        const u1 = iNext / maxIdx;
        const pA = pts[i];
        const pB = pts[iNext];
        const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
        grad.addColorStop(0, sampleBrandColor(u0));
        grad.addColorStop(1, sampleBrandColor(u1));
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        for (let k = i + 1; k <= iNext; k++) {
          ctx.lineTo(pts[k].x, pts[k].y);
        }
        ctx.stroke();
      }

      // Draw INTEGRAL sculpted rounded arrowhead seamlessly joined to the moving tip!
      const tip = pts[tipIdx];
      const back = pts[Math.max(0, tipIdx - 10)];
      const ang = Math.atan2(tip.y - back.y, tip.x - back.x);
      const tipColor = sampleBrandColor(tipIdx / maxIdx);
      const neckColor = sampleBrandColor(Math.max(0, (tipIdx - 12) / maxIdx));

      // Arrowhead proportions harmonious with ribbon width (sleek sculpted spear-chevron!)
      const headLen = ribbonW * 1.48;
      const wingSpread = ribbonW * 0.94;
      const neckHalfW = ribbonW * 0.49;

      ctx.save();
      ctx.translate(tip.x, tip.y);
      ctx.rotate(ang);

      const hGrad = ctx.createLinearGradient(-headLen, 0, headLen * 0.25, 0);
      hGrad.addColorStop(0, neckColor);
      hGrad.addColorStop(1, tipColor);
      ctx.fillStyle = hGrad;

      // Smooth organic sculpted arrowhead fused seamlessly with ribbon neck
      ctx.beginPath();
      ctx.moveTo(headLen * 0.28, 0); // crisp rounded spear apex
      ctx.quadraticCurveTo(headLen * 0.02, -wingSpread * 0.42, -headLen * 0.72, -wingSpread);
      ctx.quadraticCurveTo(-headLen * 0.96, -wingSpread * 1.06, -headLen * 0.88, -wingSpread * 0.74);
      ctx.quadraticCurveTo(-headLen * 0.76, -neckHalfW * 1.08, -headLen * 0.62, -neckHalfW);
      ctx.lineTo(-headLen * 0.92, -neckHalfW);
      ctx.lineTo(-headLen * 0.92, neckHalfW);
      ctx.lineTo(-headLen * 0.62, neckHalfW);
      ctx.quadraticCurveTo(-headLen * 0.76, neckHalfW * 1.08, -headLen * 0.88, wingSpread * 0.74);
      ctx.quadraticCurveTo(-headLen * 0.96, wingSpread * 1.06, -headLen * 0.72, wingSpread);
      ctx.quadraticCurveTo(headLen * 0.02, wingSpread * 0.42, headLen * 0.28, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    resetGrandArrow() {
      this.ribbonVisible = false;
      this.ribbonProgress = 0;
      this.ribbonCanvas.classList.remove('is-visible', 'is-drawing', 'is-backdrop');
      this.rCtx.clearRect(0, 0, this.w, this.h);
    }

    /**
     * Grand Finale: fade out 3D particle word, then grow the monumental unified
     * brand-palette ribbon smoothly from 0 -> 100% with the integral arrowhead
     * leading the tip the entire way, then keep it crisp behind Act 3's glass!
     */
    async playFinaleToBackdrop() {
      this.fadingOut = true;
      await new Promise((r) => setTimeout(r, 260));

      this.ribbonVisible = true;
      this.ribbonCanvas.classList.remove('is-backdrop');
      this.ribbonCanvas.classList.add('is-visible', 'is-drawing');

      const growDuration = 980;
      const startMs = performance.now();

      await new Promise((resolve) => {
        const step = (now) => {
          const raw = clamp((now - startMs) / growDuration, 0, 1);
          const eased = easeOutCubic(raw);
          this.ribbonProgress = eased;
          this._drawGrandRibbon(eased);
          if (raw < 1) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      this.ribbonCanvas.classList.remove('is-drawing');
      this.ribbonCanvas.classList.add('is-backdrop');
      this.stop();
    }

    showAsBackdropImmediate() {
      this._handleResize();
      this.ribbonVisible = true;
      this.ribbonProgress = 1;
      this._drawGrandRibbon(1);
      this.ribbonCanvas.classList.remove('is-drawing');
      this.ribbonCanvas.classList.add('is-visible', 'is-backdrop');
    }
  }

  global.LoadingStageController = LoadingStageController;
})(window);
