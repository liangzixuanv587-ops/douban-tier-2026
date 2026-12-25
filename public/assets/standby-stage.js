/**
 * Standalone 60fps Native 1:1 Retina + Vector SVG Thick Glass Poster Array Asset.
 * Key upgrades for razor-sharp mobile & desktop quality + instant HD loading:
 *  1. Native 1:1 layout dimensions (scale === 1.0 ALWAYS!) so iOS Safari & Chrome rasterize
 *     every poster AND glass bevel at full 3x Retina resolution (zero scale-blur!).
 *  2. True inline vector SVG glass bezel + specular rim strokes on every monolith slab,
 *     paired with 1:1 native 3D extruded glass thickness side walls.
 *  3. Instant zero-wait curated 2026 HD seed posters (l_ratio_poster) preloaded & GPU-decoded
 *     immediately at millisecond 0; deck reveals smoothly ONLY once visible slots are decoded,
 *     and offscreen recycling ONLY swaps to already-decoded HD posters in `readyPool`!
 *  4. Touch swipe / mouse drag / scroll wheel inertial control along the diagonal flow.
 */
(function (global) {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function posMod(a, m) {
    return ((a % m) + m) % m;
  }

  function makeHdProxyUrl(picId) {
    const hd = `https://img3.doubanio.com/view/photo/l_ratio_poster/public/${picId}.jpg`;
    const med = `https://img3.doubanio.com/view/photo/m_ratio_poster/public/${picId}.jpg`;
    return `/api/poster?url=${encodeURIComponent(hd)}&fallback=${encodeURIComponent(med)}`;
  }

  // Zero-wait flagship 2026 HD posters so preloading starts at t=0ms without waiting for /api/charts/2026!
  const INSTANT_HD_SEEDS = [
    { id: '36808876', title: '奥德赛', poster: makeHdProxyUrl('p2933569626') },
    { id: '35010610', title: '挽救计划', poster: makeHdProxyUrl('p2931370692') },
    { id: '37311135', title: '飞驰人生3', poster: makeHdProxyUrl('p2929427346') },
    { id: '36474027', title: '镖人：风起大漠', poster: makeHdProxyUrl('p2929760596') },
    { id: '26817136', title: '疯狂动物城2', poster: makeHdProxyUrl('p2926605350') },
    { id: '5348089', title: '阿凡达：火与烬', poster: makeHdProxyUrl('p2925983114') },
    { id: '36246195', title: '蜘蛛侠：崭新之日', poster: makeHdProxyUrl('p2934276912') },
    { id: '35948919', title: '迈克尔·杰克逊：巨星之路', poster: makeHdProxyUrl('p2931063628') },
    { id: '37068446', title: '生化危机：爆发夜', poster: makeHdProxyUrl('p2936442661') },
    { id: '1292225', title: '闪灵', poster: makeHdProxyUrl('p2928985187') },
    { id: '36011202', title: '复仇者联盟5', poster: makeHdProxyUrl('p2936595686') },
    { id: '34965089', title: '重返寂静岭', poster: makeHdProxyUrl('p2929227011') },
  ];

  function buildVectorGlassSvg(uid) {
    return `
      <svg class="sp-glass-svg" viewBox="0 0 260 380" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="spRim_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.88" />
            <stop offset="28%" stop-color="#d8ecff" stop-opacity="0.42" />
            <stop offset="68%" stop-color="#d8ff3e" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.65" />
          </linearGradient>
          <linearGradient id="spSheen_${uid}" x1="0%" y1="0%" x2="88%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
            <stop offset="24%" stop-color="#ffffff" stop-opacity="0.08" />
            <stop offset="48%" stop-color="#ffffff" stop-opacity="0" />
            <stop offset="80%" stop-color="#b4e0ff" stop-opacity="0.1" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.24" />
          </linearGradient>
          <linearGradient id="spInnerRim_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.52" />
            <stop offset="50%" stop-color="#ffffff" stop-opacity="0.14" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.36" />
          </linearGradient>
        </defs>
        <!-- Crisp vector diagonal glass reflection -->
        <rect x="1" y="1" width="258" height="378" rx="18" ry="18" fill="url(#spSheen_${uid})" />
        <!-- Sharp top-left specular bevel highlight -->
        <path d="M 18 3 H 152" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.5" stroke-linecap="round" vector-effect="non-scaling-stroke" />
        <!-- Crisp vector outer glass rim -->
        <rect x="1" y="1" width="258" height="378" rx="18" ry="18" fill="none" stroke="url(#spRim_${uid})" stroke-width="1.6" vector-effect="non-scaling-stroke" />
        <!-- Crisp vector inner poster channel frame -->
        <rect x="10" y="10" width="240" height="360" rx="11" ry="11" fill="none" stroke="url(#spInnerRim_${uid})" stroke-width="1" vector-effect="non-scaling-stroke" />
      </svg>
    `;
  }

  class StandbyPosterStage {
    constructor(container) {
      this.container = container;
      this.cards = [];
      this.cardImgs = [];
      this.cardCycleIdx = [];
      this.cardReady = [];
      this.rafId = null;
      this.running = false;
      this.lastNow = performance.now();
      this.stageW = 1280;
      this.stageH = 720;

      // Decoded-HD poster cache & background preloader queue
      this.seenUrls = new Set();
      this.readyPool = [];     // Guaranteed 100% downloaded & GPU-decoded HD items!
      this.assignedUrls = new Set(); // Track already-placed posters so adjacent slots NEVER duplicate!
      this.pendingQueue = [];  // Remaining items waiting to be decoded off-screen
      this.activePreloads = 0;
      this.deckRevealed = false;
      this.revealFallbackTimer = null;

      // Continuous conveyor phase + inertial user swipe/drag physics
      this.phase = 0;
      this.userVelocity = 0;
      this.isDragging = false;
      this.dragPointerId = null;
      this.lastPointerY = 0;
      this.lastPointerX = 0;
      this.lastMoveTime = 0;

      this._buildDom();
      this._measure();
      this._bindInteraction();

      this._onResize = () => {
        const prevCompact = this.stageW < 768;
        this._measure();
        const nowCompact = this.stageW < 768;
        if (prevCompact !== nowCompact && this.cards.length > 0) {
          this._rebuildCards();
        } else {
          this._applyNativeCardSizing();
        }
      };
      window.addEventListener('resize', this._onResize, { passive: true });

      // Start preloading flagship 2026 HD seeds IMMEDIATELY at millisecond 0!
      this._rebuildCards();
      this.setPosters(INSTANT_HD_SEEDS);
    }

    _buildDom() {
      this.root = document.createElement('div');
      this.root.className = 'standby-stage';
      this.deckEl = document.createElement('div');
      this.deckEl.className = 'sp-deck';
      this.root.appendChild(this.deckEl);
      this.container.innerHTML = '';
      this.container.appendChild(this.root);
    }

    _measure() {
      const rect = this.root.getBoundingClientRect();
      this.stageW = rect.width || window.innerWidth || 1280;
      this.stageH = rect.height || window.innerHeight || 720;
    }

    _computeNativeCardSize() {
      const W = this.stageW;
      const H = this.stageH;
      const isCompact = W < 768;
      // Native 1:1 display size (NO transform scale > 1!) -> razor-sharp 3x Retina rendering!
      const cardH = isCompact
        ? Math.round(clamp(H * 0.44, 290, 390))
        : Math.round(clamp(H * 0.68, 410, 580));
      const cardW = Math.round(cardH * 0.685);
      return { cardW, cardH };
    }

    _applyNativeCardSizing() {
      const { cardW, cardH } = this._computeNativeCardSize();
      for (let i = 0; i < this.cards.length; i++) {
        const c = this.cards[i];
        c.style.setProperty('--card-w', `${cardW}px`);
        c.style.setProperty('--card-h', `${cardH}px`);
      }
    }

    _isInteractiveForeground(target) {
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest('.idle-input-shell, .idle-sub-links, input, button, select, textarea, a, label')
      );
    }

    _bindInteraction() {
      const host = this.container.closest('.stage-idle') || this.root;
      this._interactionHost = host;

      this._onPointerDown = (e) => {
        if (!this.running) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (this._isInteractiveForeground(e.target)) return;

        this.isDragging = true;
        this.dragPointerId = e.pointerId;
        this.lastPointerY = e.clientY;
        this.lastPointerX = e.clientX;
        this.lastMoveTime = performance.now();
        this.userVelocity = 0;
        this.root.classList.add('is-dragging');
        if (host.setPointerCapture) {
          try { host.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        }
      };

      this._onPointerMove = (e) => {
        if (!this.isDragging || e.pointerId !== this.dragPointerId) return;
        e.preventDefault();
        const now = performance.now();
        const dt = Math.max(0.004, (now - this.lastMoveTime) / 1000);
        const dy = e.clientY - this.lastPointerY;
        const dx = e.clientX - this.lastPointerX;
        this.lastPointerY = e.clientY;
        this.lastPointerX = e.clientX;
        this.lastMoveTime = now;

        const diagProjection = (-dy * 0.85 + dx * 0.45);
        const normScale = Math.max(380, Math.hypot(this.stageW, this.stageH));
        const deltaPhase = (diagProjection / normScale) * 1.15;

        this.phase += deltaPhase;
        const instVel = clamp(deltaPhase / dt, -2.4, 2.4);
        this.userVelocity = this.userVelocity * 0.45 + instVel * 0.55;
      };

      this._onPointerUp = (e) => {
        if (!this.isDragging || e.pointerId !== this.dragPointerId) return;
        this.isDragging = false;
        this.dragPointerId = null;
        this.root.classList.remove('is-dragging');
        if (performance.now() - this.lastMoveTime > 90) {
          this.userVelocity *= 0.25;
        }
      };

      this._onWheel = (e) => {
        if (!this.running) return;
        if (this._isInteractiveForeground(e.target)) return;
        e.preventDefault();
        const normDelta = clamp(e.deltaY / 1100, -0.18, 0.18);
        this.userVelocity = clamp(this.userVelocity + normDelta * 2.2, -2.0, 2.0);
      };

      host.addEventListener('pointerdown', this._onPointerDown);
      window.addEventListener('pointermove', this._onPointerMove, { passive: false });
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('pointercancel', this._onPointerUp);
      host.addEventListener('wheel', this._onWheel, { passive: false });
    }

    /**
     * Enqueue HD poster items into the preload-and-decode pipeline.
     * Can be called multiple times (first with instant seeds at t=0, then merged with /api/charts/2026!).
     */
    setPosters(items) {
      const src = Array.isArray(items) ? items.filter((it) => it && it.poster) : [];
      if (src.length === 0) return;

      for (const item of src) {
        if (this.seenUrls.has(item.poster)) continue;
        this.seenUrls.add(item.poster);
        this.pendingQueue.push(item);
      }

      this._pumpPreloadQueue();

      // Safety fallback: even on very slow mobile connections, reveal whatever decoded by 2.4s
      if (!this.deckRevealed && !this.revealFallbackTimer) {
        this.revealFallbackTimer = setTimeout(() => {
          this._revealDeckIfReady(true);
        }, 2400);
      }
    }

    _pumpPreloadQueue() {
      // Load initial visible batch faster (6 concurrent), then gently warm up rest (2 concurrent)
      const maxConc = this.deckRevealed ? 2 : 6;
      while (this.activePreloads < maxConc && this.pendingQueue.length > 0) {
        const item = this.pendingQueue.shift();
        this.activePreloads++;
        this._preloadAndDecode(item).finally(() => {
          this.activePreloads--;
          this._pumpPreloadQueue();
        });
      }
    }

    _preloadAndDecode(item) {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        const onLoaded = () => {
          const finish = () => {
            if (img.naturalWidth > 10 && img.naturalHeight > 10) {
              this.readyPool.push(item);
              this._fillUnassignedSlots();
              this._revealDeckIfReady(false);
            }
            resolve();
          };
          if (typeof img.decode === 'function') {
            img.decode().then(finish).catch(finish);
          } else {
            finish();
          }
        };
        img.onload = onLoaded;
        img.onerror = () => resolve();
        img.src = item.poster;
      });
    }

    _fillUnassignedSlots() {
      const readyCount = this.readyPool.length;
      if (readyCount === 0) return;
      const n = this.cards.length;

      // Prioritize filling center-most visible slots first (closest to u = 0)!
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
        const ua = Math.abs(posMod((a / n) + this.phase, 1) * 2 - 1);
        const ub = Math.abs(posMod((b / n) + this.phase, 1) * 2 - 1);
        return ua - ub;
      });

      // Pick ONLY not-yet-placed decoded posters so zero adjacent duplicates occur!
      for (const slotIdx of order) {
        if (this.cardReady[slotIdx]) continue;
        const freshItem = this.readyPool.find((it) => !this.assignedUrls.has(it.poster));
        if (!freshItem) break;
        this.assignedUrls.add(freshItem.poster);
        this._assignCardSlot(slotIdx, freshItem);
      }
    }

    _assignCardSlot(slotIdx, item) {
      const imgEl = this.cardImgs[slotIdx];
      if (!imgEl || !item) return;
      imgEl.src = item.poster;
      imgEl.alt = item.title || '';
      this.cardReady[slotIdx] = true;
    }

    _revealDeckIfReady(force = false) {
      if (this.deckRevealed) return;
      const n = this.cards.length;
      const needed = Math.min(n, this.stageW < 768 ? 9 : 11);
      const readyCards = this.cardReady.filter(Boolean).length;

      if (readyCards >= needed || (force && this.readyPool.length > 0)) {
        // Fill any still-unassigned edge slots uniquely (wrapping only if pool < slotCount)
        if (this.readyPool.length > 0) {
          let wrapCursor = 0;
          for (let i = 0; i < n; i++) {
            if (!this.cardReady[i]) {
              const fresh = this.readyPool.find((it) => !this.assignedUrls.has(it.poster));
              const pick = fresh || this.readyPool[wrapCursor++ % this.readyPool.length];
              if (fresh) this.assignedUrls.add(fresh.poster);
              this._assignCardSlot(i, pick);
            }
          }
        }
        this.deckRevealed = true;
        if (this.revealFallbackTimer) {
          clearTimeout(this.revealFallbackTimer);
          this.revealFallbackTimer = null;
        }
        this.deckEl.classList.add('is-ready');
      }
    }

    _rebuildCards() {
      const isCompact = this.stageW < 768;
      // 2.5x wider spacing -> 11 mobile / 15 desktop crisp non-overlapping thick glass monoliths
      const slotCount = isCompact ? 11 : 15;
      const { cardW, cardH } = this._computeNativeCardSize();

      this.deckEl.innerHTML = '';
      this.cards = [];
      this.cardImgs = [];
      this.cardCycleIdx = [];
      this.cardReady = [];
      this.assignedUrls.clear();

      for (let i = 0; i < slotCount; i++) {
        const card = document.createElement('div');
        card.className = 'sp-card';
        card.style.setProperty('--card-w', `${cardW}px`);
        card.style.setProperty('--card-h', `${cardH}px`);
        card.style.opacity = '0';
        card.innerHTML = `
          <div class="sp-face-back" aria-hidden="true"></div>
          <div class="sp-edge-left" aria-hidden="true"></div>
          <div class="sp-edge-right" aria-hidden="true"></div>
          <div class="sp-edge-top" aria-hidden="true"></div>
          <div class="sp-edge-bottom" aria-hidden="true"></div>
          <div class="sp-face-front">
            <div class="sp-card-inner">
              <img alt="" draggable="false" decoding="async" />
            </div>
            ${buildVectorGlassSvg(`c${i}`)}
          </div>
        `;
        this.deckEl.appendChild(card);
        this.cards.push(card);
        this.cardImgs.push(card.querySelector('img'));
        this.cardCycleIdx.push(0);
        this.cardReady.push(false);
      }

      if (this.readyPool.length > 0) {
        this._fillUnassignedSlots();
        this._revealDeckIfReady(false);
      }
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.lastNow = performance.now();
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min(0.05, Math.max(0.004, (now - this.lastNow) / 1000));
        this.lastNow = now;
        this._tick(now, dt);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    pause() {
      this.running = false;
      this.isDragging = false;
      this.dragPointerId = null;
      this.root.classList.remove('is-dragging');
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    resume() {
      if (!this.running) this.start();
    }

    destroy() {
      this.pause();
      if (this.revealFallbackTimer) clearTimeout(this.revealFallbackTimer);
      window.removeEventListener('resize', this._onResize);
      if (this._interactionHost) {
        this._interactionHost.removeEventListener('pointerdown', this._onPointerDown);
        this._interactionHost.removeEventListener('wheel', this._onWheel);
      }
      window.removeEventListener('pointermove', this._onPointerMove);
      window.removeEventListener('pointerup', this._onPointerUp);
      window.removeEventListener('pointercancel', this._onPointerUp);
      this.root.remove();
    }

    _tick(now, dt) {
      const n = this.cards.length;
      if (n === 0) return;

      const W = this.stageW;
      const H = this.stageH;
      const elapsedSec = now / 1000;

      // Ambient serene drift + inertial user swipe/drag momentum
      const ambientSpeed = 0.026;
      if (!this.isDragging) {
        this.phase += (ambientSpeed + this.userVelocity) * dt;
        this.userVelocity *= Math.pow(0.045, dt);
        if (Math.abs(this.userVelocity) < 0.001) this.userVelocity = 0;
      }

      // Diagonal spine generously spaced (2.5x wider spacing)
      const diagLen = Math.hypot(W, H) * 1.52;
      const diagAngleRad = -Math.atan2(H, W);
      const diagAngleDeg = (diagAngleRad * 180) / Math.PI;
      const cosD = Math.cos(diagAngleRad);
      const sinD = Math.sin(diagAngleRad);

      const breathTwist = Math.sin(elapsedSec * 0.52) * 10;
      const readyLen = this.readyPool.length;

      for (let i = 0; i < n; i++) {
        const rawSlot = (i / n) + this.phase;
        const cycleIdx = Math.floor(rawSlot);
        const p = posMod(rawSlot, 1); // [0, 1)
        const u = p * 2 - 1; // -1 (bottom-left offscreen) -> 0 (center) -> +1 (top-right offscreen)

        // When wrapping invisibly offscreen, ONLY swap to an ALREADY DECODED HD poster in readyPool!
        if (cycleIdx !== this.cardCycleIdx[i] && readyLen > n) {
          this.cardCycleIdx[i] = cycleIdx;
          const nextMovieIdx = posMod(i + cycleIdx * n, readyLen);
          const nextMovie = this.readyPool[nextMovieIdx];
          if (nextMovie && nextMovie.poster && this.cardImgs[i]) {
            this.cardImgs[i].src = nextMovie.poster;
            this.cardImgs[i].alt = nextMovie.title || '';
            this.cardReady[i] = true;
          }
        }

        const cardEl = this.cards[i];
        if (!this.cardReady[i]) {
          cardEl.style.opacity = '0';
          continue;
        }

        const spineDist = u * (diagLen * 0.56);
        const x = cosD * spineDist;
        const y = sinD * spineDist;
        const z = -u * 540;

        // Gentle braided "拧麻花" twist around each slab's center skewer axis
        const twistDeg = u * 92 + breathTwist;

        // Smooth edge fade near offscreen ends
        const edgeFade = clamp(1 - Math.max(0, (Math.abs(u) - 0.74) / 0.26), 0, 1);
        const opacity = (0.68 + (1 - Math.abs(u) * 0.32) * 0.3) * edgeFade;

        // Pure scale(1) -> ZERO bitmap upscaling blur on iOS Safari & Chrome!
        cardEl.style.opacity = opacity.toFixed(3);
        cardEl.style.transform =
          `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) ` +
          `rotateZ(${diagAngleDeg.toFixed(1)}deg) ` +
          `rotateX(${twistDeg.toFixed(1)}deg) ` +
          `rotateY(54deg)`;
      }
    }
  }

  global.StandbyPosterStage = StandbyPosterStage;
})(window);
