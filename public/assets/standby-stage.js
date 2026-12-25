/**
 * Standalone 60fps Endless Diagonal Center-Skewered Thick Frosted-Glass Poster Array Asset.
 * Upgrades:
 *  - 2.5x wider spacing between slabs (~14 desktop / ~11 mobile simultaneous cards)
 *    while rotating seamlessly through ALL 64 fetched 2026 chart posters off-screen ->
 *    eliminates mobile GPU Z-fighting & flicker completely!
 *  - True 3D extruded glass slab thickness (front/mid/back faces + 4 crystal edge walls)
 *  - Interactive touch swipe & mouse drag (+ wheel) with smooth inertial velocity to
 *    manually drive the poster array up/down along the diagonal!
 */
(function (global) {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function posMod(a, m) {
    return ((a % m) + m) % m;
  }

  class StandbyPosterStage {
    constructor(container) {
      this.container = container;
      this.posterPool = [];
      this.cards = [];
      this.cardImgs = [];
      this.cardCycleIdx = [];
      this.rafId = null;
      this.running = false;
      this.lastNow = performance.now();
      this.stageW = 1280;
      this.stageH = 720;

      // Continuous conveyor phase + inertial user swipe/drag physics
      this.phase = 0; // advances continuously; user drag/wheel adds/subtracts phase smoothly
      this.userVelocity = 0; // phase units per second from drag/swipe inertia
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
        if (prevCompact !== nowCompact && this.posterPool.length > 0) {
          this._rebuildCards();
        }
      };
      window.addEventListener('resize', this._onResize, { passive: true });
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

        // Swiping UP (dy < 0) or RIGHT (dx > 0) pushes the diagonal conveyor upward (phase +);
        // Swiping DOWN (dy > 0) pulls the array downward (phase -).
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
        // If user paused finger before lifting, zero out stale velocity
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

    setPosters(items) {
      const src = Array.isArray(items) ? items.filter((it) => it && it.poster) : [];
      if (src.length === 0) return;
      this.posterPool = src;
      this._rebuildCards();
    }

    _rebuildCards() {
      const poolLen = this.posterPool.length;
      if (poolLen === 0) return;

      // 2.5x wider spacing than previous 32-44 packed slabs -> crisp ~14 desktop / ~11 mobile slabs
      // Eliminates 3D plane intersections and mobile WebKit flickering completely!
      const isCompact = this.stageW < 768;
      const slotCount = isCompact ? 11 : 15;

      this.deckEl.innerHTML = '';
      this.cards = [];
      this.cardImgs = [];
      this.cardCycleIdx = [];

      for (let i = 0; i < slotCount; i++) {
        const item = this.posterPool[i % poolLen];
        const card = document.createElement('div');
        card.className = 'sp-card';
        card.innerHTML = `
          <div class="sp-face-back" aria-hidden="true"></div>
          <div class="sp-face-mid" aria-hidden="true"></div>
          <div class="sp-edge-left" aria-hidden="true"></div>
          <div class="sp-edge-right" aria-hidden="true"></div>
          <div class="sp-edge-top" aria-hidden="true"></div>
          <div class="sp-edge-bottom" aria-hidden="true"></div>
          <div class="sp-face-front">
            <div class="sp-card-inner">
              <img src="${item.poster || ''}" alt="${String(item.title || '').replace(/"/g, '')}" draggable="false" loading="eager" />
            </div>
            <div class="sp-glass-sheen"></div>
          </div>
        `;
        this.deckEl.appendChild(card);
        this.cards.push(card);
        this.cardImgs.push(card.querySelector('img'));
        this.cardCycleIdx.push(0);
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
      const isCompact = W < 768;
      const elapsedSec = now / 1000;

      // Ambient serene drift + inertial user swipe/drag momentum
      const ambientSpeed = 0.028;
      if (!this.isDragging) {
        this.phase += (ambientSpeed + this.userVelocity) * dt;
        // Smooth silky inertial friction (exponential decay)
        this.userVelocity *= Math.pow(0.045, dt);
        if (Math.abs(this.userVelocity) < 0.001) this.userVelocity = 0;
      }

      // Scale each thick glass monolith cleanly without excessive texture overdraw on phones
      const baseCardH = isCompact ? 172 : clamp(W * 0.204, 234, 300);
      const giantScale = isCompact
        ? clamp((H * 0.56) / baseCardH, 1.55, 2.25)
        : clamp((H * 0.8) / baseCardH, 1.75, 2.65);

      // Exact screen diagonal from bottom-left -> top-right (stretched slightly for generous 2.5x spacing)
      const diagLen = Math.hypot(W, H) * 1.48;
      const diagAngleRad = -Math.atan2(H, W);
      const diagAngleDeg = (diagAngleRad * 180) / Math.PI;
      const cosD = Math.cos(diagAngleRad);
      const sinD = Math.sin(diagAngleRad);

      const breathTwist = Math.sin(elapsedSec * 0.55) * 11;
      const poolLen = this.posterPool.length;

      for (let i = 0; i < n; i++) {
        const rawSlot = (i / n) + this.phase;
        const cycleIdx = Math.floor(rawSlot);
        const p = posMod(rawSlot, 1); // [0, 1)
        const u = p * 2 - 1; // -1 (bottom-left off-screen) -> 0 (center) -> +1 (top-right off-screen)

        // When a slab wraps invisibly past the far edge, rotate in the next 2026 chart movie!
        if (cycleIdx !== this.cardCycleIdx[i] && poolLen > n) {
          this.cardCycleIdx[i] = cycleIdx;
          const nextMovieIdx = posMod(i + cycleIdx * n, poolLen);
          const nextMovie = this.posterPool[nextMovieIdx];
          if (nextMovie && nextMovie.poster && this.cardImgs[i]) {
            this.cardImgs[i].src = nextMovie.poster;
            this.cardImgs[i].alt = nextMovie.title || '';
          }
        }

        const spineDist = u * (diagLen * 0.56);
        const x = cosD * spineDist;
        const y = sinD * spineDist;
        // Clean monotonic Z spacing without conflicting zIndex -> ZERO mobile WebKit Z-fighting flicker!
        const z = -u * 520;

        // Gentle braided "拧麻花" twist around each slab's center skewer axis
        const twistDeg = u * 96 + breathTwist;

        // Smooth edge fade near off-screen ends
        const edgeFade = clamp(1 - Math.max(0, (Math.abs(u) - 0.74) / 0.26), 0, 1);
        const opacity = (0.64 + (1 - Math.abs(u) * 0.36) * 0.32) * edgeFade;

        const cardEl = this.cards[i];
        cardEl.style.opacity = opacity.toFixed(3);
        cardEl.style.transform =
          `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) ` +
          `rotateZ(${diagAngleDeg.toFixed(1)}deg) ` +
          `rotateX(${twistDeg.toFixed(1)}deg) ` +
          `rotateY(54deg) ` +
          `scale(${giantScale.toFixed(3)})`;
      }
    }
  }

  global.StandbyPosterStage = StandbyPosterStage;
})(window);
