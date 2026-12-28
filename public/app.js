(function () {
  const STORAGE_KEY = 'douban_tier_list_state_v1';
  const urlParams = new URLSearchParams(window.location.search);
  const IS_SANDBOX_PREVIEW = urlParams.get('sandbox') === '1';
  const INITIAL_STAGE_PARAM = urlParams.get('stage') || '';

  const DEFAULT_TIERS = [
    { id: 't1', label: '夯', subtitle: '夯爆了', stars: 5, color: '#d8ff3e', lightText: false, movieIds: [] },
    { id: 't2', label: '顶级', subtitle: '神作候选', stars: 4, color: '#f7aa34', lightText: false, movieIds: [] },
    { id: 't3', label: '人上人', subtitle: '有点东西', stars: 3, color: '#f28065', lightText: false, movieIds: [] },
    { id: 't4', label: 'NPC', subtitle: '中规中矩', stars: 2, color: '#94a8bd', lightText: false, movieIds: [] },
    { id: 't5', label: '拉完了', subtitle: '抬走下一个', stars: 1, color: '#ff3b30', lightText: true, movieIds: [] },
  ];

  const COLOR_PRESETS = [
    '#d8ff3e', '#5ce67b', '#41d9c4', '#f7aa34', '#f28065',
    '#ff3b30', '#d946ef', '#8b5cf6', '#60a5fa', '#94a8bd',
  ];

  const YARN_BALL_SVG = `
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="11.5" cy="11.5" r="7.5"></circle>
      <path d="M5.5 8.5c3.5-1.2 8.5.4 11.8 4.4"></path>
      <path d="M4.6 13.2c3.8-2.6 9.2-2.2 13.4 1.2"></path>
      <path d="M8.5 4.6c-1 4.2.5 9.2 4.3 13"></path>
      <path d="M13.5 4.4c-2.8 3.6-3.2 8.6-.5 13.2"></path>
      <path d="M17.2 16.8c1.4 1.2 2.9 1.9 4.5 1.1"></path>
    </svg>
  `;

  function getStarAssetUrl(count) {
    const n = Math.max(1, Math.min(5, count || 1));
    return `/assets/stars/stars_${n}.png`;
  }

  const state = {
    currentAct: 'idle', // 'idle' | 'loading' | 'board'
    kickerText: '豆瓣观影 · 年度观察站',
    titlePrefix: '2026 年度电影锐评',
    heroTagline: '老老实实等官方报告，很枯燥吧？',
    year: '2026',
    subtype: 'all',
    profile: null,
    tiers: cloneDefaults(),
    movies: {},
    poolIds: [],
    poolSearch: '',
    poolSort: 'watchDate',
    poolCollapsed: false,
    showBadges: true,
    showHoverReview: true,
    posterSize: 'md',
    expandedAll: false,
    expandedTierIds: new Set(),
    activeSaveId: null,
    activeReviewMovieId: null,
    activeEditTierId: null,
    lastExportCanvas: null,
  };

  function cloneDefaults() {
    return DEFAULT_TIERS.map((t) => ({ ...t, movieIds: [] }));
  }

  const $ = (id) => document.getElementById(id);
  const el = {
    // 3-Act Stage Containers
    stageIdle: $('stageIdle'),
    standbyStageMount: $('standbyStageMount'),
    idleBlurField: $('idleBlurField'),
    idleForeground: $('idleForeground'),
    idleForm: $('idleForm'),
    idleUidInput: $('idleUidInput'),
    idleYearSelect: $('idleYearSelect'),
    idleResumeBtn: $('idleResumeBtn'),
    idleDemoBtn: $('idleDemoBtn'),

    stageLoading: $('stageLoading'),
    particleWordCanvas: $('particleWordCanvas'),
    loadingDotsZh: $('loadingDotsZh'),
    loadingDotsEn: $('loadingDotsEn'),
    loadingStatusText: $('loadingStatusText'),
    loadingCancelBtn: $('loadingCancelBtn'),
    grandRibbonCanvas: $('grandRibbonCanvas'),
    matrixWipeOverlay: $('matrixWipeOverlay'),
    controlBar: $('controlBar'),
    mobilePoolSearchInput: $('mobilePoolSearchInput'),
    leftBoardCol: $('leftBoardCol'),
    mobileBottomDock: $('mobileBottomDock'),
    mDockSortSelect: $('mDockSortSelect'),
    mDockExpandAll: $('mDockExpandAll'),
    savesListLabel: $('savesListLabel'),

    stageBoard: $('stageBoard'),
    fixedHeaderDock: $('fixedHeaderDock'),
    workspaceMain: $('workspaceMain'),
    backHomeBtn: $('backHomeBtn'),
    kickerText: $('kickerText'),
    titlePrefix: $('titlePrefix'),
    heroTagline: $('heroTagline'),
    profileChip: $('profileChip'),
    profileAvatar: $('profileAvatar'),
    profileLabel: $('profileLabel'),
    settingsBtn: $('settingsBtn'),
    settingHoverReview: $('settingHoverReview'),
    settingShowBadges: $('settingShowBadges'),
    uidInput: $('uidInput'),
    yearSelect: $('yearSelect'),
    subtypeSelect: $('subtypeSelect'),
    statusSelect: $('statusSelect'),
    cookieInput: $('cookieInput'),
    forceRefreshCheck: $('forceRefreshCheck'),
    fetchBtn: $('fetchBtn'),
    fetchBtnText: $('fetchBtnText'),
    toggleAdvancedBtn: $('toggleAdvancedBtn'),
    advancedPanel: $('advancedPanel'),
    progressPanel: $('progressPanel'),
    progressText: $('progressText'),
    progressCount: $('progressCount'),
    progressFill: $('progressFill'),
    boardViewport: $('boardViewport'),
    tierBoardScroll: $('tierBoardScroll'),
    boardMaskTop: $('boardMaskTop'),
    boardMaskBottom: $('boardMaskBottom'),
    tierBoard: $('tierBoard'),
    poolSection: $('poolSection'),
    poolGrid: $('poolGrid'),
    poolCount: $('poolCount'),
    poolSearchInput: $('poolSearchInput'),
    poolSortSelect: $('poolSortSelect'),
    togglePoolCollapseBtn: $('togglePoolCollapseBtn'),
    posterFlightLayer: $('posterFlightLayer'),
    toastStack: $('toastStack'),

    // Frosted Hover Review Popover
    hoverReviewPopover: $('hoverReviewPopover'),
    hrpTitle: $('hrpTitle'),
    hrpYear: $('hrpYear'),
    hrpMyStars: $('hrpMyStars'),
    hrpDouban: $('hrpDouban'),
    hrpBody: $('hrpBody'),
    hrpDate: $('hrpDate'),

    // Modals
    reviewModal: $('reviewModal'),
    revPoster: $('revPoster'),
    revDoubanLink: $('revDoubanLink'),
    revTitle: $('revTitle'),
    revYear: $('revYear'),
    revSubtype: $('revSubtype'),
    revSubtitle: $('revSubtitle'),
    revDoubanScore: $('revDoubanScore'),
    revWatchDate: $('revWatchDate'),
    revStarPicker: $('revStarPicker'),
    revQuickTierBtns: $('revQuickTierBtns'),
    revCommentInput: $('revCommentInput'),
    tierEditModal: $('tierEditModal'),
    editTierLabel: $('editTierLabel'),
    editTierSub: $('editTierSub'),
    editTierStars: $('editTierStars'),
    editTierColor: $('editTierColor'),
    editTierLightText: $('editTierLightText'),
    tierColorSwatches: $('tierColorSwatches'),
    addMovieModal: $('addMovieModal'),
    doubanSearchInput: $('doubanSearchInput'),
    doubanSearchBtn: $('doubanSearchBtn'),
    doubanSearchResults: $('doubanSearchResults'),
    customTitleInput: $('customTitleInput'),
    customYearInput: $('customYearInput'),
    customRatingInput: $('customRatingInput'),
    customPosterFile: $('customPosterFile'),
    customPosterPreview: $('customPosterPreview'),
    customCommentInput: $('customCommentInput'),
    savesModal: $('savesModal'),
    saveNameInput: $('saveNameInput'),
    savesList: $('savesList'),
    importJsonInput: $('importJsonInput'),
    exportModal: $('exportModal'),
    expCompact: $('expCompact'),
    expCompactPill: $('expCompactPill'),
    expQualitySelect: $('expQualitySelect'),
    expShowTitles: $('expShowTitles'),
    expShowStars: $('expShowStars'),
    expShowSummary: $('expShowSummary'),
    expIncludePool: $('expIncludePool'),
    expColsSelect: $('expColsSelect'),
    expAnonymous: $('expAnonymous'),
    expAnonPill: $('expAnonPill'),
    exportLoading: $('exportLoading'),
    exportPreviewImg: $('exportPreviewImg'),
    exportDimInfo: $('exportDimInfo'),
    shareImgBtn: $('shareImgBtn'),
    downloadPngBtn: $('downloadPngBtn'),
    expandAllTiersBtn: $('expandAllTiersBtn'),
    expandAllIcon: $('expandAllIcon'),
    expandAllText: $('expandAllText'),
  };

  let standbyStage = null;
  let loadingStage = null;
  let activeFetchAbort = null;
  let pendingCustomPosterDataUrl = '';
  let isFetching = false;
  let hasSavedLocalBoard = false;

  // ================= TOAST & MODALS =================
  function toast(msg, type = 'ok', duration = 3600) {
    const node = document.createElement('div');
    node.className = `toast is-${type}`;
    node.textContent = msg;
    el.toastStack.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(8px)';
      node.style.transition = '0.2s ease';
      setTimeout(() => node.remove(), 220);
    }, duration);
  }

  function openModal(id) {
    hideHoverReviewImmediate();
    const m = $(id);
    if (m) m.classList.remove('hidden');
  }

  function closeModal(id) {
    const m = $(id);
    if (m) m.classList.add('hidden');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
  }

  // ================= 3-ACT STAGE ORCHESTRATION =================
  function initStageEngines() {
    standbyStage = new window.StandbyPosterStage(el.standbyStageMount);

    loadingStage = new window.LoadingStageController({
      stageEl: el.stageLoading,
      particleCanvas: el.particleWordCanvas,
      ribbonCanvas: el.grandRibbonCanvas,
      statusTextEl: el.loadingStatusText,
      dotsZhEl: el.loadingDotsZh,
      dotsEnEl: el.loadingDotsEn,
    });
  }

  /**
   * Tight 1:1 Square Pixel-Block Wipe Transition (Act 1 -> Act 2):
   * Always computes true 1:1 square pixels (never stretched portrait rectangles!)
   * rendered smoothly at 60fps on a full-screen HiDPI canvas.
   */
  async function playMatrixGridWipe(onMidpoint) {
    const canvas = el.matrixWipeOverlay;
    if (!canvas || !canvas.getContext) {
      if (onMidpoint) onMidpoint();
      return;
    }

    const W = window.innerWidth || 1280;
    const H = window.innerHeight || 720;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Uniform tight 1:1 square pixel block size across both desktop & portrait phones!
    const cell = W < 768 ? 28 : 38;
    const gap = 2;
    const cols = Math.ceil(W / cell);
    const rows = Math.ceil(H / cell);
    const offsetX = Math.floor((W - cols * cell) / 2);
    const offsetY = Math.floor((H - rows * cell) / 2);

    const cx = (cols - 1) * 0.5;
    const cy = (rows - 1) * 0.5;
    const maxDist = Math.max(1, Math.hypot(cx, cy));

    // Brand-palette pixel glint tones (夯 #d8ff3e / 顶级 #f7aa34 / 人上人 #f28065 / 拉完了 #ff3b30)
    const accents = ['#d8ff3e', '#f7aa34', '#f28065', '#ff3b30'];
    const pixels = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const distNorm = Math.hypot(c - cx, r - cy) / maxDist;
        const inDelay = distNorm * 195 + Math.random() * 95; // 0 .. 290ms
        const outDelay = 455 + (1 - distNorm) * 145 + Math.random() * 140; // 455 .. 740ms
        pixels.push({
          x: offsetX + c * cell,
          y: offsetY + r * cell,
          inDelay,
          outDelay,
          accent: accents[(r * 7 + c * 3 + Math.floor(Math.random() * 4)) % accents.length],
          brightFlash: Math.random() < 0.24,
        });
      }
    }

    const inDur = 115;
    const outDur = 135;
    const swapTimeMs = 425;
    const totalMs = 910;
    let swapped = false;

    canvas.classList.remove('hidden');
    const startMs = performance.now();

    await new Promise((resolve) => {
      const frame = (now) => {
        const elapsed = now - startMs;

        if (!swapped && elapsed >= swapTimeMs) {
          swapped = true;
          if (onMidpoint) onMidpoint();
        }

        ctx.clearRect(0, 0, W, H);

        // Subtle solid obsidian backplate during peak cover window [395..455ms] so zero gap leaks during swap
        if (elapsed >= 390 && elapsed <= 465) {
          const veilA = elapsed < 415
            ? (elapsed - 390) / 25
            : elapsed > 440
              ? Math.max(0, 1 - (elapsed - 440) / 25)
              : 1;
          ctx.fillStyle = `rgba(6, 7, 10, ${veilA.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }

        const inner = cell - gap;
        for (let i = 0; i < pixels.length; i++) {
          const p = pixels[i];
          let scale = 0;
          let alpha = 0;
          let flash = 0;

          if (elapsed < p.inDelay) {
            continue;
          } else if (elapsed < p.inDelay + inDur) {
            const t = (elapsed - p.inDelay) / inDur;
            const eased = 1 - Math.pow(1 - t, 3);
            scale = 0.22 + 0.78 * eased;
            alpha = Math.min(1, t * 1.45);
            flash = Math.sin(t * Math.PI);
          } else if (elapsed < p.outDelay) {
            scale = 1;
            alpha = 1;
            flash = 0;
          } else if (elapsed < p.outDelay + outDur) {
            const t = (elapsed - p.outDelay) / outDur;
            const eased = 1 - t * t;
            scale = Math.max(0.12, eased);
            alpha = Math.max(0, 1 - t * 1.15);
            flash = Math.sin(t * Math.PI) * 0.7;
          } else {
            continue;
          }

          const size = inner * scale;
          const px = p.x + (cell - size) * 0.5;
          const py = p.y + (cell - size) * 0.5;

          ctx.globalAlpha = alpha;
          // Dark obsidian pixel body with crisp electric brand flash on leading/trailing edge
          if (flash > 0.35 && p.brightFlash) {
            ctx.fillStyle = p.accent;
            ctx.fillRect(px, py, size, size);
            ctx.fillStyle = 'rgba(8, 10, 15, 0.78)';
            ctx.fillRect(px + 1.5, py + 1.5, Math.max(0, size - 3), Math.max(0, size - 3));
          } else {
            ctx.fillStyle = '#090b10';
            ctx.fillRect(px, py, size, size);
            if (flash > 0.1) {
              ctx.strokeStyle = p.accent;
              ctx.lineWidth = 1;
              ctx.globalAlpha = alpha * (0.28 + flash * 0.55);
              ctx.strokeRect(px + 0.5, py + 0.5, Math.max(0, size - 1), Math.max(0, size - 1));
            }
          }
        }
        ctx.globalAlpha = 1;

        if (elapsed < totalMs) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });

    ctx.clearRect(0, 0, W, H);
    canvas.classList.add('hidden');
  }

  let currentMobileMode = null;
  let posterFlightGen = 0;
  let activeFlightAnims = [];
  let activeFlightHiddenCards = [];
  let chromeSettleTimer = null;

  function cleanupPosterFlights() {
    posterFlightGen += 1;
    activeFlightAnims.forEach((a) => {
      try {
        // Clear callbacks BEFORE cancel() so async oncancel NEVER unhides cards belonging to a newer flight!
        a.onfinish = null;
        a.oncancel = null;
        a.cancel();
      } catch { /* ignore */ }
    });
    activeFlightAnims = [];
    activeFlightHiddenCards.forEach((card) => {
      if (card) card.classList.remove('is-flight-hidden');
    });
    activeFlightHiddenCards = [];
    if (el.posterFlightLayer) {
      el.posterFlightLayer.innerHTML = '';
    }
  }

  function isCardVisibleInContainer(card, vw, vh) {
    const r = card.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return null;
    const scroller = card.closest('.tier-dropzone, .pool-grid');
    if (scroller) {
      const sr = scroller.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0) return null;
      if (r.bottom < sr.top + 4 || r.top > sr.bottom - 4 || r.right < sr.left + 4 || r.left > sr.right - 4) {
        return null;
      }
    }
    return r;
  }

  function updatePoolCountLabel() {
    const totalPool = state.poolIds.length;
    const filtered = getFilteredSortedPoolIds();
    const isMobile = document.body.classList.contains('is-mobile-layout');
    el.poolCount.textContent = isMobile
      ? `${totalPool} 待排`
      : (state.poolSearch.trim()
        ? `筛选出 ${filtered.length} / ${totalPool} 部待排`
        : `${totalPool} 部待排`);
  }

  /**
   * Switch between Desktop Landscape & Mobile Portrait:
   *  - NEVER stretches/scales containers (zero poster distortion!)
   *  - Each visible poster card flies individually from old rect -> new rect
   *    at uniform aspect ratio with staggered, organic/scattered timing & gentle mid-air arc!
   */
  function updateMobileLayoutMode(animateFlip = false) {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const isTouchMobileUA = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '');
    const isPortraitOrNarrow = w <= 768 || (w / Math.max(1, h) < 0.78);
    const nextMobile = isPortraitOrNarrow || (isTouchMobileUA && w <= 900);

    const changed = currentMobileMode !== null && currentMobileMode !== nextMobile;
    currentMobileMode = nextMobile;

    const shouldFlyPosters = changed && animateFlip && state.currentAct === 'board';

    // FIRST: Capture pre-switch visible poster rects (individually, per movieId!)
    const firstPosterMap = new Map();
    if (shouldFlyPosters) {
      cleanupPosterFlights();
      el.stageBoard.querySelectorAll('.poster-card').forEach((card) => {
        const mid = card.dataset.movieId;
        if (!mid || firstPosterMap.has(mid)) return;
        const r = isCardVisibleInContainer(card, w, h);
        if (r) {
          firstPosterMap.set(mid, {
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
          });
        }
      });
    }

    document.body.classList.toggle('is-mobile-layout', nextMobile);

    // Portrait: relocate header inside #tierBoardScroll so it glides smoothly up into the top blur veil!
    // Desktop: restore header fixed at the top of #stageBoard!
    if (el.fixedHeaderDock && el.tierBoardScroll && el.tierBoard && el.workspaceMain) {
      if (nextMobile) {
        if (el.fixedHeaderDock.parentElement !== el.tierBoardScroll) {
          el.tierBoardScroll.insertBefore(el.fixedHeaderDock, el.tierBoard);
        }
      } else if (el.fixedHeaderDock.parentElement !== el.stageBoard) {
        el.stageBoard.insertBefore(el.fixedHeaderDock, el.workspaceMain);
      }
    }

    if (nextMobile && state.poolCollapsed) {
      state.poolCollapsed = false;
      el.poolSection.classList.remove('is-collapsed');
    }

    if (state.currentAct === 'board') {
      updatePoolCountLabel();
      renderProfileChip();
    }

    if (shouldFlyPosters && el.posterFlightLayer) {
      // Force layout in new orientation
      void document.body.offsetWidth;

      // Subtle chrome fade settle (no container stretching!)
      const chromeEls = [el.poolSection, el.controlBar, el.mobileBottomDock].filter(Boolean);
      clearTimeout(chromeSettleTimer);
      chromeEls.forEach((c) => {
        c.classList.remove('is-chrome-settling');
        void c.offsetWidth;
        c.classList.add('is-chrome-settling');
      });
      chromeSettleTimer = setTimeout(() => {
        chromeEls.forEach((c) => c.classList.remove('is-chrome-settling'));
      }, 360);

      // LAST: Match visible destination poster cards & queue individual organic flights
      const newW = window.innerWidth || w;
      const newH = window.innerHeight || h;
      const movers = [];
      const newlyVisible = [];

      el.stageBoard.querySelectorAll('.poster-card').forEach((destCard) => {
        const mid = destCard.dataset.movieId;
        const last = isCardVisibleInContainer(destCard, newW, newH);
        if (!last) return;
        const first = firstPosterMap.get(mid);
        if (first) {
          const dist = Math.hypot(last.left - first.left, last.top - first.top);
          if (dist > 10 || Math.abs(last.width - first.width) > 3) {
            movers.push({ destCard, first, last, dist });
          }
        } else {
          newlyVisible.push(destCard);
        }
      });

      // Shuffle order so cards launch scattered & staggered ("错开点时间，纷杂一点")
      const capped = movers.slice(0, 30);
      const order = capped.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }

      const N = Math.max(1, capped.length);
      const gen = posterFlightGen;
      capped.forEach(({ destCard, first, last }, idx) => {
        const rank = order[idx];
        // Spread launches organically over 0..310ms with jitter
        const delay = Math.round((rank / N) * 235 + Math.random() * 85);
        // Varied flight durations 460..690ms for natural unsynchronized landings
        const duration = Math.round(460 + Math.random() * 230);

        // Uniform scale preserves exact poster aspect ratio (zero stretching!)
        const startScale = clampNum(first.width / Math.max(1, last.width), 0.45, 2.2);

        // Organic curved mid-air waypoint + playful tilt
        const dx = last.left - first.left;
        const dy = last.top - first.top;
        const len = Math.max(1, Math.hypot(dx, dy));
        const perpX = -dy / len;
        const perpY = dx / len;
        const arcSide = (idx % 2 === 0 ? 1 : -1) * (16 + Math.random() * 34);
        const arcLift = -(12 + Math.random() * 24);
        const midX = (first.left + last.left) * 0.5 + perpX * arcSide;
        const midY = (first.top + last.top) * 0.5 + perpY * arcSide + arcLift;
        const midScale = ((startScale + 1) * 0.5) * (1.06 + Math.random() * 0.07);
        const midTilt = (Math.random() - 0.5) * 19; // -9.5deg .. +9.5deg scattered sway

        // Create independent fixed-position clone sized to exact destination box
        const clone = destCard.cloneNode(true);
        clone.classList.remove('is-flight-hidden', 'is-flight-emerging');
        clone.classList.add('poster-flight-clone');
        clone.style.width = `${last.width}px`;
        clone.style.height = `${last.height}px`;
        clone.style.transform = `translate3d(${first.left}px, ${first.top}px, 0) scale(${startScale}) rotate(0deg)`;

        destCard.classList.add('is-flight-hidden');
        activeFlightHiddenCards.push(destCard);
        el.posterFlightLayer.appendChild(clone);

        const anim = clone.animate(
          [
            {
              offset: 0,
              transform: `translate3d(${first.left}px, ${first.top}px, 0) scale(${startScale}) rotate(0deg)`,
            },
            {
              offset: 0.46,
              transform: `translate3d(${midX}px, ${midY}px, 0) scale(${midScale}) rotate(${midTilt.toFixed(1)}deg)`,
            },
            {
              offset: 1,
              transform: `translate3d(${last.left}px, ${last.top}px, 0) scale(1) rotate(0deg)`,
            },
          ],
          {
            duration,
            delay,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
          }
        );

        const finishFlight = () => {
          clone.remove();
          if (gen === posterFlightGen) {
            destCard.classList.remove('is-flight-hidden');
          }
        };

        activeFlightAnims.push(anim);
        anim.onfinish = finishFlight;
        anim.oncancel = finishFlight;
      });

      // Gently fade in any newly revealed cards in the new layout
      newlyVisible.slice(0, 12).forEach((card, k) => {
        card.classList.remove('is-flight-emerging');
        card.style.animationDelay = `${120 + k * 28}ms`;
        card.classList.add('is-flight-emerging');
        setTimeout(() => {
          card.classList.remove('is-flight-emerging');
          card.style.animationDelay = '';
        }, 560 + k * 28);
      });

      requestAnimationFrame(updateAllTierOverflowUI);
    } else if (state.currentAct === 'board') {
      requestAnimationFrame(updateAllTierOverflowUI);
    }
  }

  function clampNum(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  async function loadStandbyCharts() {
    try {
      const res = await fetch('/api/charts/2026');
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length > 0) {
        standbyStage.setPosters(data.items);
        if (state.currentAct === 'idle') standbyStage.start();
        return;
      }
    } catch {
      // fallback to demo posters
    }
    try {
      const res = await fetch('/api/demo');
      const data = await res.json();
      standbyStage.setPosters(data.movies || []);
      if (state.currentAct === 'idle') standbyStage.start();
    } catch {
      // ignore
    }
  }

  function enterIdleAct() {
    cleanupPosterFlights();
    hideHoverReviewImmediate();
    closeAllModals();
    if (activeFetchAbort) {
      activeFetchAbort.abort();
      activeFetchAbort = null;
    }
    loadingStage.stop();
    loadingStage.resetGrandArrow();

    state.currentAct = 'idle';
    document.body.classList.remove('act-loading', 'act-board');
    document.body.classList.add('act-idle');

    el.stageBoard.classList.add('hidden');
    el.stageBoard.classList.remove('is-dropping');
    el.stageLoading.classList.add('hidden');

    el.stageIdle.classList.remove('hidden', 'is-transitioning-out');
    el.idleForeground.classList.remove('is-leaving');

    updateIdleResumeLink();
    standbyStage.resume();
    setTimeout(() => el.idleUidInput.focus(), 120);
  }

  function enterBoardAct({ animateDrop = true, keepGrandBackdrop = true } = {}) {
    state.currentAct = 'board';
    document.body.classList.remove('act-idle', 'act-loading');
    document.body.classList.add('act-board');

    standbyStage.pause();
    el.stageIdle.classList.add('hidden');
    el.stageLoading.classList.add('hidden');

    if (keepGrandBackdrop) {
      loadingStage.showAsBackdropImmediate();
    }

    el.stageBoard.classList.remove('hidden', 'is-dropping');
    renderAll();

    if (animateDrop) {
      // Force reflow so Z-axis elastic drop-in triggers cleanly every time
      void el.stageBoard.offsetWidth;
      el.stageBoard.classList.add('is-dropping');
      setTimeout(() => {
        el.stageBoard.classList.remove('is-dropping');
        updateAllTierOverflowUI();
      }, 1250);
    } else {
      requestAnimationFrame(updateAllTierOverflowUI);
    }
  }

  /**
   * Act 1 -> Act 2 -> Act 3 full cinematic transition when submitting Douban ID on Home Page!
   */
  async function startCinematicDoubanFlow(uid, year) {
    if (isFetching) return;
    const cleanUid = String(uid || '').trim();
    if (!cleanUid) {
      toast('请先输入豆瓣 ID 或个人主页链接', 'warn');
      el.idleUidInput.focus();
      return;
    }

    state.currentAct = 'loading';
    document.body.classList.remove('act-idle', 'act-board');
    document.body.classList.add('act-loading');

    el.uidInput.value = cleanUid;
    el.yearSelect.value = year;

    // 1. Cyber Modular Matrix Frame Wipe dissolving Act 1 -> Act 2 3D Particle "夯"/"拉"!
    el.stageIdle.classList.add('is-transitioning-out');
    el.idleForeground.classList.add('is-leaving');

    let loadingShownAt = 0;
    const MIN_LOADING_MS = 4000;

    // Start Douban fetch immediately in parallel with the matrix wipe!
    const fetchPromise = executeDoubanFetchStream({
      uid: cleanUid,
      year,
      subtype: el.subtypeSelect.value || 'all',
      status: el.statusSelect.value || 'done',
      cookie: el.cookieInput.value.trim(),
      forceRefresh: el.forceRefreshCheck.checked,
      onProfile: (profile) => {
        loadingStage.setStatus(`已识别「${profile.name}」 · 正在收集 ${year === 'all' ? '全部年份' : year + ' 年'}观影`);
      },
      onProgress: (evt) => {
        loadingStage.setStatus(`第 ${evt.page} 页 · 已收集 ${evt.matched} 部影片 · ${evt.latestDate ? evt.latestDate.slice(0, 10) : '...'}`);
      },
    });

    await playMatrixGridWipe(() => {
      standbyStage.pause();
      el.stageIdle.classList.add('hidden');
      el.stageLoading.classList.remove('hidden');
      loadingShownAt = performance.now();
      loadingStage.start(`正在连接豆瓣 · 解析「${cleanUid}」 · 移动鼠标可旋转粒子字`);
    });

    try {
      const payload = await fetchPromise;
      if (state.currentAct !== 'loading') return;

      if (payload && payload.movies && payload.movies.length > 0) {
        loadingStage.setStatus(`已收集 ${payload.movies.length} 部观影 · 移动鼠标把玩 3D 粒子字`);
      }

      // Guarantee at least 4.0s on the interactive 3D particle loading stage
      const elapsed = performance.now() - (loadingShownAt || performance.now());
      if (elapsed < MIN_LOADING_MS) {
        await new Promise((r) => setTimeout(r, MIN_LOADING_MS - elapsed));
      }

      if (state.currentAct !== 'loading') return;

      if (!payload || payload.movies.length === 0) {
        const latestHint = payload?.stats?.latestWatchDate
          ? `最近一次标记在 ${payload.stats.latestWatchDate}，建议切换年份试试`
          : '该条件下暂无公开观影记录';
        toast(`未找到「${payload?.profile?.name || cleanUid}」在 ${year === 'all' ? '全部年份' : year + ' 年'}的观影（${latestHint}）`, 'warn', 6500);
        enterIdleAct();
        return;
      }

      applyFetchedPayloadToState(payload, year, el.subtypeSelect.value || 'all');
      loadingStage.setStatus(`收集完成 · 共 ${payload.movies.length} 部`);

      // 2. Grow unified brand-palette ribbon seamlessly with leading arrowhead -> stays behind glass!
      await loadingStage.playFinaleToBackdrop();
      if (state.currentAct !== 'loading') return;

      // 3. Drop into Act 3 with live frosted glass during Z-axis elastic drop-in!
      enterBoardAct({ animateDrop: true, keepGrandBackdrop: true });
      const cacheTag = payload.fromCache ? '（缓存加速）' : '';
      toast(`已收集「${payload.profile.name}」${payload.movies.length} 部观影${cacheTag}，拖动海报开始排位！`, 'ok', 4200);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast(err.message || '拉取失败', 'err', 5800);
      enterIdleAct();
    }
  }

  async function startCinematicDemoFlow() {
    state.currentAct = 'loading';
    document.body.classList.remove('act-idle', 'act-board');
    document.body.classList.add('act-loading');

    el.stageIdle.classList.add('is-transitioning-out');
    el.idleForeground.classList.add('is-leaving');

    let loadingShownAt = 0;
    const MIN_LOADING_MS = 4000;
    const demoPromise = loadDemoDataset(true);

    await playMatrixGridWipe(() => {
      standbyStage.pause();
      el.stageIdle.classList.add('hidden');
      el.stageLoading.classList.remove('hidden');
      loadingShownAt = performance.now();
      loadingStage.start('正在装载 2026 示例电影片单 · 移动鼠标可旋转 3D 粒子字');
    });

    await demoPromise;
    if (state.currentAct !== 'loading') return;
    loadingStage.setStatus('示例片单已就绪 · 移动鼠标把玩 3D 粒子字');

    // Guarantee at least 4.0s on the interactive 3D particle loading stage
    const elapsed = performance.now() - (loadingShownAt || performance.now());
    if (elapsed < MIN_LOADING_MS) {
      await new Promise((r) => setTimeout(r, MIN_LOADING_MS - elapsed));
    }

    if (state.currentAct !== 'loading') return;
    await loadingStage.playFinaleToBackdrop();
    if (state.currentAct !== 'loading') return;

    enterBoardAct({ animateDrop: true, keepGrandBackdrop: true });
  }

  // ================= PERSISTENCE (localStorage) =================
  function persistLocal() {
    if (IS_SANDBOX_PREVIEW) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exportSerializableState()));
      hasSavedLocalBoard = Object.keys(state.movies).length > 0;
    } catch {
      // ignore quota error
    }
  }

  function exportSerializableState() {
    return {
      version: 3,
      kickerText: state.kickerText,
      titlePrefix: state.titlePrefix,
      heroTagline: state.heroTagline,
      year: state.year,
      subtype: state.subtype,
      profile: state.profile,
      tiers: state.tiers,
      movies: state.movies,
      poolIds: state.poolIds,
      showBadges: state.showBadges,
      showHoverReview: state.showHoverReview,
      posterSize: state.posterSize,
    };
  }

  function applyLoadedState(data) {
    if (!data || typeof data !== 'object') return false;
    state.kickerText = data.kickerText || '豆瓣观影 · 年度观察站';
    state.titlePrefix = data.titlePrefix || '2026 年度电影锐评';
    state.heroTagline = data.heroTagline || '老老实实等官方报告，很枯燥吧？';
    state.year = data.year || '2026';
    state.subtype = data.subtype || 'all';
    state.profile = data.profile || null;
    state.tiers = Array.isArray(data.tiers) && data.tiers.length > 0
      ? data.tiers.map((t, idx) => ({
          ...t,
          stars: typeof t.stars === 'number' ? t.stars : Math.max(1, 5 - idx),
        }))
      : cloneDefaults();
    state.movies = data.movies && typeof data.movies === 'object' ? data.movies : {};
    state.poolIds = Array.isArray(data.poolIds) ? data.poolIds : [];
    state.showBadges = data.showBadges !== false;
    state.showHoverReview = data.showHoverReview !== false;
    state.posterSize = ['sm', 'md', 'lg'].includes(data.posterSize) ? data.posterSize : 'md';

    const placed = new Set();
    state.tiers.forEach((t) => {
      t.movieIds = (t.movieIds || []).filter((id) => {
        if (!state.movies[id] || placed.has(id)) return false;
        placed.add(id);
        return true;
      });
    });
    state.poolIds = state.poolIds.filter((id) => {
      if (!state.movies[id] || placed.has(id)) return false;
      placed.add(id);
      return true;
    });
    Object.keys(state.movies).forEach((id) => {
      if (!placed.has(id)) state.poolIds.push(id);
    });

    syncHeaderControls();
    if (state.currentAct === 'board') renderAll();
    persistLocal();
    return true;
  }

  function updateIdleResumeLink() {
    const count = Object.keys(state.movies).length;
    if (hasSavedLocalBoard && count > 0) {
      const who = state.profile && !state.profile.isDemo ? `${state.profile.name} · ` : '';
      el.idleResumeBtn.textContent = `继续上次排榜（${who}${count} 部）↗`;
      el.idleResumeBtn.classList.remove('hidden');
    } else {
      el.idleResumeBtn.classList.add('hidden');
    }
  }

  function syncHeaderControls() {
    el.kickerText.textContent = state.kickerText;
    el.titlePrefix.textContent = state.titlePrefix;
    el.heroTagline.textContent = state.heroTagline;
    el.yearSelect.value = state.year;
    el.idleYearSelect.value = ['2026', '2025', '2024', 'all'].includes(state.year) ? state.year : '2026';
    el.subtypeSelect.value = state.subtype;
    el.settingShowBadges.checked = state.showBadges;
    el.settingHoverReview.checked = state.showHoverReview;

    document.body.classList.toggle('hide-badges', !state.showBadges);
    document.body.classList.remove('size-sm', 'size-md', 'size-lg');
    document.body.classList.add(`size-${state.posterSize}`);
    document.body.classList.toggle('tier-expanded-all', state.expandedAll);

    el.expandAllTiersBtn.classList.toggle('is-expanded', state.expandedAll);
    el.expandAllIcon.textContent = state.expandedAll ? '⤡' : '⤢';
    el.expandAllText.textContent = state.expandedAll ? '收起全部段位' : '一键展开全部';
    if (el.mDockExpandAll) {
      el.mDockExpandAll.textContent = state.expandedAll ? '⤡ 收起' : '⤢ 展开';
    }

    document.querySelectorAll('.poster-size-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.size === state.posterSize);
    });

    el.poolSection.classList.toggle('is-collapsed', state.poolCollapsed);
    el.togglePoolCollapseBtn.textContent = state.poolCollapsed ? '展开备选池' : '收起备选池';

    renderProfileChip();
  }

  function renderProfileChip() {
    const p = state.profile;
    const totalCount = Object.keys(state.movies).length;
    const isMobile = document.body.classList.contains('is-mobile-layout');
    if (!p || p.isDemo) {
      el.profileChip.classList.remove('is-live');
      el.profileAvatar.classList.add('hidden');
      el.profileLabel.textContent = isMobile
        ? `示例 · ${totalCount}部`
        : `演示片单 (${totalCount} 部) · 输入豆瓣 ID 拉取你的观影`;
      return;
    }
    el.profileChip.classList.add('is-live');
    if (p.avatar) {
      el.profileAvatar.src = p.avatar;
      el.profileAvatar.classList.remove('hidden');
    } else {
      el.profileAvatar.classList.add('hidden');
    }
    const yearLabel = state.year === 'all' ? '全部年份' : `${state.year} 年`;
    el.profileLabel.textContent = isMobile
      ? `${p.name} · ${totalCount}部`
      : `${p.name} (@${p.uid}) · ${yearLabel} 共 ${totalCount} 部`;
  }

  // ================= BOARD SCROLL FADE MASKS =================
  function updateBoardScrollMasks() {
    const sc = el.tierBoardScroll;
    if (!sc) return;
    const topOverflow = sc.scrollTop > 4;
    const bottomOverflow = sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4;
    el.boardMaskTop.classList.toggle('is-active', topOverflow);
    el.boardMaskBottom.classList.toggle('is-active', bottomOverflow);
  }

  // ================= FROSTED GLASS HOVER REVIEW POPOVER =================
  let hoverShowTimer = null;
  let hoverHideTimer = null;
  let activeHoverCardEl = null;

  function hideHoverReviewImmediate() {
    clearTimeout(hoverShowTimer);
    clearTimeout(hoverHideTimer);
    activeHoverCardEl = null;
    el.hoverReviewPopover.classList.remove('is-visible');
    el.hoverReviewPopover.classList.add('hidden');
    el.hoverReviewPopover.setAttribute('aria-hidden', 'true');
  }

  function positionHoverReview(cardEl) {
    const pop = el.hoverReviewPopover;
    const rect = cardEl.getBoundingClientRect();
    const popW = pop.offsetWidth || 312;
    const popH = pop.offsetHeight || 160;
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.right + 12;
    let top = rect.top + (rect.height - popH) / 2;

    if (left + popW > vw - margin) {
      left = rect.left - popW - 12;
    }
    if (left < margin) {
      left = Math.max(margin, Math.min(vw - popW - margin, rect.left + rect.width / 2 - popW / 2));
      top = rect.top - popH - 10;
      if (top < margin) top = rect.bottom + 10;
    }

    top = Math.max(margin, Math.min(vh - popH - margin, top));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function scheduleShowHoverReview(movieId, cardEl) {
    if (!state.showHoverReview || (dragState && dragState.active)) return;
    clearTimeout(hoverHideTimer);
    clearTimeout(hoverShowTimer);
    activeHoverCardEl = cardEl;

    hoverShowTimer = setTimeout(() => {
      if (!state.showHoverReview || (dragState && dragState.active) || activeHoverCardEl !== cardEl) return;
      const m = state.movies[movieId];
      if (!m) return;

      el.hrpTitle.textContent = m.title;
      el.hrpYear.textContent = m.year || '';
      if (m.userRating > 0) {
        el.hrpMyStars.textContent = '★'.repeat(m.userRating) + '☆'.repeat(5 - m.userRating);
        el.hrpMyStars.classList.remove('hidden');
      } else {
        el.hrpMyStars.classList.add('hidden');
      }
      if (m.doubanRating > 0) {
        el.hrpDouban.textContent = `豆瓣 ${m.doubanRating}`;
        el.hrpDouban.classList.remove('hidden');
      } else {
        el.hrpDouban.classList.add('hidden');
      }

      if (m.comment) {
        el.hrpBody.textContent = m.comment;
        el.hrpBody.classList.remove('is-empty');
      } else {
        el.hrpBody.textContent = '暂无锐评，点击海报可以写一句狠话…';
        el.hrpBody.classList.add('is-empty');
      }

      el.hrpDate.textContent = m.watchDate ? `${m.watchDate.slice(0, 10)} 标记` : '未记录日期';

      el.hoverReviewPopover.classList.remove('hidden');
      el.hoverReviewPopover.setAttribute('aria-hidden', 'false');
      positionHoverReview(cardEl);
      requestAnimationFrame(() => {
        el.hoverReviewPopover.classList.add('is-visible');
      });
    }, 150);
  }

  function scheduleHideHoverReview(cardEl) {
    clearTimeout(hoverShowTimer);
    if (activeHoverCardEl === cardEl) activeHoverCardEl = null;
    hoverHideTimer = setTimeout(() => {
      if (!activeHoverCardEl) hideHoverReviewImmediate();
    }, 70);
  }

  // ================= RENDERING =================
  function createPosterCardElement(movie) {
    const card = document.createElement('div');
    card.className = 'poster-card';
    card.dataset.movieId = movie.id;

    const img = document.createElement('img');
    img.src = movie.poster || '';
    img.alt = movie.title;
    img.loading = 'lazy';
    img.draggable = false;
    card.appendChild(img);

    const grad = document.createElement('div');
    grad.className = 'poster-gradient';
    card.appendChild(grad);

    if (movie.userRating > 0 || movie.comment) {
      const badges = document.createElement('div');
      badges.className = 'poster-badges';
      if (movie.userRating > 0) {
        const star = document.createElement('span');
        star.className = 'badge-star';
        star.textContent = `★${movie.userRating}`;
        badges.appendChild(star);
      }
      if (movie.comment) {
        const cDot = document.createElement('span');
        cDot.className = 'badge-comment';
        cDot.textContent = '评';
        badges.appendChild(cDot);
      }
      card.appendChild(badges);
    }

    const titleEl = document.createElement('div');
    titleEl.className = 'poster-title';
    titleEl.textContent = movie.title;
    card.appendChild(titleEl);

    card.addEventListener('pointerdown', (e) => {
      hideHoverReviewImmediate();
      handleCardPointerDown(e, movie.id, card);
    });
    card.addEventListener('pointerenter', () => scheduleShowHoverReview(movie.id, card));
    card.addEventListener('pointerleave', () => scheduleHideHoverReview(card));
    return card;
  }

  const tierScrollTopMap = new Map();

  function updateZoneOverflowUI(row, wrap, zone, tierId) {
    if (!zone || !wrap || !row) return;
    const cards = zone.querySelectorAll('.poster-card');
    let hasMultiRows = false;
    if (cards.length >= 2) {
      const firstTop = cards[0].offsetTop;
      const lastTop = cards[cards.length - 1].offsetTop;
      hasMultiRows = (lastTop - firstTop) > 20;
    }

    row.classList.toggle('has-multi-rows', hasMultiRows);

    if (!hasMultiRows) {
      state.expandedTierIds.delete(tierId);
      row.classList.remove('is-expanded');
      wrap.classList.remove('has-more-below');
      if (zone.scrollTop !== 0) zone.scrollTop = 0;
      return;
    }

    const isIndivExpanded = state.expandedTierIds.has(tierId);
    const isExpanded = state.expandedAll || isIndivExpanded;
    row.classList.toggle('is-expanded', isIndivExpanded);

    if (isExpanded) {
      wrap.classList.remove('has-more-below');
      if (zone.scrollTop !== 0) zone.scrollTop = 0;
      return;
    }

    const overflowY = zone.scrollHeight - zone.clientHeight;
    const hasMoreBelow = overflowY > 10 && (zone.scrollTop < overflowY - 6);
    wrap.classList.toggle('has-more-below', hasMoreBelow);
  }

  function updateAllTierOverflowUI() {
    el.tierBoard.querySelectorAll('.tier-row').forEach((row) => {
      const tierId = row.dataset.tierId;
      const wrap = row.querySelector('.tier-zone-wrap');
      const zone = row.querySelector('.tier-dropzone');
      updateZoneOverflowUI(row, wrap, zone, tierId);
    });
    updateBoardScrollMasks();
  }

  function toggleSingleTierExpand(tierId) {
    if (state.expandedAll) {
      state.expandedAll = false;
      state.expandedTierIds.clear();
      el.tierBoard.querySelectorAll('.tier-row.has-multi-rows').forEach((r) => {
        const id = r.dataset.tierId;
        if (id && id !== tierId) state.expandedTierIds.add(id);
      });
      syncHeaderControls();
    } else if (state.expandedTierIds.has(tierId)) {
      state.expandedTierIds.delete(tierId);
    } else {
      state.expandedTierIds.add(tierId);
    }
    requestAnimationFrame(updateAllTierOverflowUI);
  }

  function renderTierBoard() {
    el.tierBoard.querySelectorAll('.tier-dropzone').forEach((z) => {
      if (z.dataset.zone) tierScrollTopMap.set(z.dataset.zone, z.scrollTop);
    });

    el.tierBoard.innerHTML = '';

    // Continuous pale-gray vertical backing strip running behind all tier color blocks
    const spine = document.createElement('div');
    spine.className = 'tier-spine-rail z-drop-item';
    spine.style.setProperty('--drop-i', '2');
    spine.setAttribute('aria-hidden', 'true');
    el.tierBoard.appendChild(spine);

    state.tiers.forEach((tier, idx) => {
      const row = document.createElement('div');
      // NOTE: Do NOT put z-drop-item on .tier-row (putting opacity<1 on parent creates a Chromium
      // Backdrop Root that hides child .tier-dropzone's frosted blur!). Put z-drop-item directly on
      // .tier-badge and .tier-dropzone instead so frosted glass stays 100% live during descent!
      row.className = 'tier-row';
      row.dataset.tierId = tier.id;
      row.style.setProperty('--tier-color', tier.color);
      if (state.expandedTierIds.has(tier.id)) {
        row.classList.add('is-expanded');
      }

      const starCount = Math.max(1, Math.min(5, typeof tier.stars === 'number' ? tier.stars : Math.max(1, 5 - idx)));
      const starMaskUrl = getStarAssetUrl(starCount);
      const dropIndex = String(idx + 2);

      // Left Colored Block: Triangular Composition (Top-Right count, Mid-Left enlarged text, Bottom-Right exact star PNG cutouts)
      const badge = document.createElement('div');
      badge.className = `tier-badge z-drop-item ${tier.lightText ? 'light-text' : ''}`;
      badge.style.setProperty('--drop-i', dropIndex);
      badge.style.setProperty('--tier-color', tier.color);
      badge.style.setProperty('--tier-text', tier.lightText ? '#ffffff' : '#111316');
      badge.title = '点击自定义段位名称、颜色或星数';
      badge.addEventListener('click', () => openTierEditModal(tier.id));

      badge.innerHTML = `
        <span class="tier-edit-hint">编辑</span>
        <span class="tier-count-pill">${tier.movieIds.length} 部</span>
        <div class="tier-badge-midleft">
          <div class="tier-name"></div>
          <div class="tier-sub"></div>
        </div>
        <div class="tier-stars-watermark stars-${starCount}" style="--star-mask: url('${starMaskUrl}');" aria-hidden="true"></div>
      `;
      badge.querySelector('.tier-name').textContent = tier.label;
      badge.querySelector('.tier-sub').textContent = tier.subtitle || '';

      // Right Dropzone Wrapper
      const zoneWrap = document.createElement('div');
      zoneWrap.className = 'tier-zone-wrap';

      const zone = document.createElement('div');
      zone.className = 'tier-dropzone dropzone z-drop-item';
      zone.style.setProperty('--drop-i', dropIndex);
      zone.dataset.zone = tier.id;
      zone.style.setProperty('--tier-color', tier.color);

      if (tier.movieIds.length === 0) {
        const prompt = document.createElement('div');
        prompt.className = 'empty-tier-prompt';
        prompt.textContent = '拖动海报，选择你的英雄';
        zone.appendChild(prompt);
      } else {
        tier.movieIds.forEach((id) => {
          const movie = state.movies[id];
          if (movie) zone.appendChild(createPosterCardElement(movie));
        });
      }

      const fade = document.createElement('div');
      fade.className = 'tier-scroll-fade';

      const yarnBallBtn = document.createElement('button');
      yarnBallBtn.type = 'button';
      yarnBallBtn.className = 'yarn-ball-btn';
      yarnBallBtn.setAttribute('aria-label', '展开本档全部影片');
      yarnBallBtn.innerHTML = YARN_BALL_SVG;
      yarnBallBtn.addEventListener('click', () => toggleSingleTierExpand(tier.id));

      const yarnRail = document.createElement('button');
      yarnRail.type = 'button';
      yarnRail.className = 'yarn-thread-rail';
      yarnRail.setAttribute('aria-label', '收起本档');
      yarnRail.innerHTML = `
        <span class="yarn-end-dot dot-top" data-end="top"></span>
        <span class="yarn-thread-line" aria-hidden="true"></span>
        <span class="yarn-end-dot dot-bottom" data-end="bottom"></span>
      `;
      const topDot = yarnRail.querySelector('.dot-top');
      const bottomDot = yarnRail.querySelector('.dot-bottom');

      yarnRail.addEventListener('pointermove', (ev) => {
        const r = yarnRail.getBoundingClientRect();
        const isTopHalf = (ev.clientY - r.top) < r.height / 2;
        topDot.classList.toggle('is-hover-tip', isTopHalf);
        bottomDot.classList.toggle('is-hover-tip', !isTopHalf);
      });
      yarnRail.addEventListener('pointerleave', () => {
        topDot.classList.remove('is-hover-tip');
        bottomDot.classList.remove('is-hover-tip');
      });
      yarnRail.addEventListener('click', () => toggleSingleTierExpand(tier.id));

      zone.addEventListener('scroll', () => {
        tierScrollTopMap.set(tier.id, zone.scrollTop);
        updateZoneOverflowUI(row, zoneWrap, zone, tier.id);
      }, { passive: true });

      zoneWrap.appendChild(zone);
      zoneWrap.appendChild(fade);
      zoneWrap.appendChild(yarnBallBtn);
      zoneWrap.appendChild(yarnRail);

      row.appendChild(badge);
      row.appendChild(zoneWrap);
      el.tierBoard.appendChild(row);

      const savedScrollTop = tierScrollTopMap.get(tier.id) || 0;
      if (savedScrollTop > 0) zone.scrollTop = savedScrollTop;
    });

    requestAnimationFrame(updateAllTierOverflowUI);
  }

  function getFilteredSortedPoolIds() {
    const q = state.poolSearch.trim().toLowerCase();
    let list = state.poolIds.filter((id) => Boolean(state.movies[id]));
    if (q) {
      list = list.filter((id) => {
        const m = state.movies[id];
        const haystack = `${m.title} ${m.subtitle || ''} ${m.comment || ''} ${(m.genres || []).join(' ')} ${(m.directors || []).join(' ')}`.toLowerCase();
        return haystack.includes(q);
      });
    }
    const mode = state.poolSort;
    if (mode !== 'manual') {
      list = [...list].sort((a, b) => {
        const ma = state.movies[a];
        const mb = state.movies[b];
        if (mode === 'watchDate') return (mb.watchDate || '').localeCompare(ma.watchDate || '');
        if (mode === 'userRating') return (mb.userRating || 0) - (ma.userRating || 0) || (mb.doubanRating || 0) - (ma.doubanRating || 0);
        if (mode === 'doubanRating') return (mb.doubanRating || 0) - (ma.doubanRating || 0);
        if (mode === 'title') return (ma.title || '').localeCompare(mb.title || '', 'zh-CN');
        return 0;
      });
    }
    return list;
  }

  function renderPool() {
    const totalPool = state.poolIds.length;
    const filtered = getFilteredSortedPoolIds();
    const isMobile = document.body.classList.contains('is-mobile-layout');
    el.poolCount.textContent = isMobile
      ? `${totalPool} 待排`
      : (state.poolSearch.trim()
        ? `筛选出 ${filtered.length} / ${totalPool} 部待排`
        : `${totalPool} 部待排`);

    el.poolGrid.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'pool-empty';
      empty.textContent = totalPool === 0
        ? '全部影片已完成排位！可点击右侧「导出段位图」保存成品'
        : '没有匹配筛选关键词的影片';
      el.poolGrid.appendChild(empty);
      return;
    }

    filtered.forEach((id) => {
      const movie = state.movies[id];
      if (movie) el.poolGrid.appendChild(createPosterCardElement(movie));
    });
  }

  function renderAll() {
    cleanupPosterFlights();
    renderProfileChip();
    renderTierBoard();
    renderPool();
  }

  // ================= MOVE / RANKING HELPERS =================
  function findMovieZone(movieId) {
    for (const t of state.tiers) {
      const idx = t.movieIds.indexOf(movieId);
      if (idx !== -1) return { zone: t.id, index: idx };
    }
    const pIdx = state.poolIds.indexOf(movieId);
    if (pIdx !== -1) return { zone: 'pool', index: pIdx };
    return null;
  }

  function moveMovie(movieId, targetZone, targetIndex = null) {
    if (!state.movies[movieId]) return;
    state.tiers.forEach((t) => {
      const i = t.movieIds.indexOf(movieId);
      if (i !== -1) t.movieIds.splice(i, 1);
    });
    const pi = state.poolIds.indexOf(movieId);
    if (pi !== -1) state.poolIds.splice(pi, 1);

    if (targetZone === 'pool') {
      if (targetIndex === null || targetIndex < 0 || targetIndex >= state.poolIds.length) {
        state.poolIds.push(movieId);
      } else {
        state.poolIds.splice(targetIndex, 0, movieId);
      }
    } else {
      const tier = state.tiers.find((t) => t.id === targetZone);
      if (!tier) {
        state.poolIds.push(movieId);
      } else if (targetIndex === null || targetIndex < 0 || targetIndex >= tier.movieIds.length) {
        tier.movieIds.push(movieId);
      } else {
        tier.movieIds.splice(targetIndex, 0, movieId);
      }
    }

    renderAll();
    persistLocal();
  }

  // ================= POINTER DRAG-AND-DROP ENGINE =================
  let dragState = null;

  function handleCardPointerDown(e, movieId, cardEl) {
    if (e.button !== 0) return;
    e.preventDefault();

    dragState = {
      movieId,
      cardEl,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghostEl: null,
      indicatorEl: null,
      targetZone: null,
      targetIndex: null,
      activeDropzoneEl: null,
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  }

  function startDragging(e) {
    if (!dragState) return;
    hideHoverReviewImmediate();
    dragState.active = true;
    dragState.cardEl.classList.add('is-dragging-source');

    const rect = dragState.cardEl.getBoundingClientRect();
    const ghost = dragState.cardEl.cloneNode(true);
    ghost.classList.remove('is-dragging-source');
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    document.body.appendChild(ghost);
    dragState.ghostEl = ghost;

    const indicator = document.createElement('div');
    indicator.className = 'drop-indicator';
    dragState.indicatorEl = indicator;
    document.body.style.cursor = 'grabbing';
  }

  function findDropTargetAt(clientX, clientY) {
    const boardRect = el.boardViewport.getBoundingClientRect();
    const zones = document.querySelectorAll('.dropzone');
    for (const z of zones) {
      const r = z.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const isTierZone = z.classList.contains('tier-dropzone');
      const effTop = isTierZone ? Math.max(r.top, boardRect.top) : r.top;
      const effBottom = isTierZone ? Math.min(r.bottom, boardRect.bottom) : r.bottom;
      if (effBottom <= effTop) continue;

      if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= effTop - 4 && clientY <= effBottom + 4) {
        return z;
      }
    }
    return null;
  }

  function computeInsertPosition(zoneEl, clientX, clientY, draggingMovieId) {
    const cards = Array.from(zoneEl.querySelectorAll('.poster-card')).filter(
      (c) => c.dataset.movieId !== draggingMovieId
    );
    if (cards.length === 0) {
      return { index: 0, beforeNode: null };
    }

    let bestCard = null;
    let minScore = Infinity;

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const r = c.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dy = Math.abs(clientY - cy);
      const dx = Math.abs(clientX - cx);
      const score = dy * 4 + dx;
      if (score < minScore) {
        minScore = score;
        bestCard = { el: c, index: i, rect: r };
      }
    }

    if (!bestCard) return { index: cards.length, beforeNode: null };
    const insertBefore = clientX < bestCard.rect.left + bestCard.rect.width / 2;
    if (insertBefore) {
      return { index: bestCard.index, beforeNode: bestCard.el };
    }
    const nextEl = cards[bestCard.index + 1] || null;
    return { index: bestCard.index + 1, beforeNode: nextEl };
  }

  function handlePointerMove(e) {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;

    if (!dragState.active) {
      if (Math.hypot(dx, dy) < 6) return;
      startDragging(e);
    }

    e.preventDefault();
    dragState.ghostEl.style.left = `${e.clientX}px`;
    dragState.ghostEl.style.top = `${e.clientY}px`;

    const bRect = el.boardViewport.getBoundingClientRect();
    const bEdge = 62;
    if (e.clientY >= bRect.top - 16 && e.clientY <= bRect.bottom + 16) {
      if (e.clientY < bRect.top + bEdge) {
        el.tierBoardScroll.scrollTop -= 14;
      } else if (e.clientY > bRect.bottom - bEdge) {
        el.tierBoardScroll.scrollTop += 14;
      }
    }

    const zoneEl = findDropTargetAt(e.clientX, e.clientY);

    if (dragState.activeDropzoneEl && dragState.activeDropzoneEl !== zoneEl) {
      dragState.activeDropzoneEl.classList.remove('is-drag-over');
    }

    if (!zoneEl) {
      dragState.activeDropzoneEl = null;
      dragState.targetZone = null;
      dragState.targetIndex = null;
      if (dragState.indicatorEl.parentNode) dragState.indicatorEl.remove();
      return;
    }

    zoneEl.classList.add('is-drag-over');
    dragState.activeDropzoneEl = zoneEl;
    dragState.targetZone = zoneEl.dataset.zone;

    const parentRow = zoneEl.closest('.tier-row');
    if (parentRow && parentRow.classList.contains('has-multi-rows') && !parentRow.classList.contains('is-expanded') && !state.expandedAll) {
      const zr = zoneEl.getBoundingClientRect();
      const vEdge = 38;
      if (e.clientY < zr.top + vEdge) {
        zoneEl.scrollTop -= 14;
      } else if (e.clientY > zr.bottom - vEdge) {
        zoneEl.scrollTop += 14;
      }
    }

    const { index, beforeNode } = computeInsertPosition(zoneEl, e.clientX, e.clientY, dragState.movieId);
    dragState.targetIndex = index;

    if (beforeNode) {
      zoneEl.insertBefore(dragState.indicatorEl, beforeNode);
    } else {
      const prompt = zoneEl.querySelector('.empty-tier-prompt');
      if (prompt) {
        zoneEl.insertBefore(dragState.indicatorEl, prompt);
      } else {
        zoneEl.appendChild(dragState.indicatorEl);
      }
    }
  }

  function cleanupDrag() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
    if (!dragState) return;
    dragState.cardEl.classList.remove('is-dragging-source');
    if (dragState.ghostEl) dragState.ghostEl.remove();
    if (dragState.indicatorEl && dragState.indicatorEl.parentNode) dragState.indicatorEl.remove();
    if (dragState.activeDropzoneEl) dragState.activeDropzoneEl.classList.remove('is-drag-over');
    document.body.style.cursor = '';
  }

  function handlePointerUp() {
    if (!dragState) return;
    const d = dragState;
    cleanupDrag();
    dragState = null;

    if (!d.active) {
      openReviewModal(d.movieId);
      return;
    }

    if (d.targetZone) {
      moveMovie(d.movieId, d.targetZone, d.targetIndex);
    }
  }

  function handlePointerCancel() {
    cleanupDrag();
    dragState = null;
  }

  // ================= SHARED DOUBAN STREAMING FETCH =================
  async function executeDoubanFetchStream({ uid, year, subtype, status, cookie, forceRefresh, onProfile, onProgress }) {
    isFetching = true;
    activeFetchAbort = new AbortController();

    try {
      const response = await fetch('/api/douban/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, year, subtype, status, cookie, forceRefresh }),
        signal: activeFetchAbort.signal,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `请求失败 (HTTP ${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finalPayload = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          let evt;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }

          if (evt.type === 'profile' && evt.profile) {
            if (onProfile) onProfile(evt.profile);
          } else if (evt.type === 'progress') {
            if (onProgress) onProgress(evt);
          } else if (evt.type === 'warn') {
            toast(evt.message, 'warn', 5000);
          } else if (evt.type === 'error') {
            throw new Error(evt.message || '拉取失败');
          } else if (evt.type === 'done') {
            finalPayload = evt;
          }
        }
      }

      if (!finalPayload) {
        throw new Error('服务端未返回完整结果，请重试');
      }
      return finalPayload;
    } finally {
      isFetching = false;
      activeFetchAbort = null;
    }
  }

  function applyFetchedPayloadToState(finalPayload, year, subtype) {
    const newMovies = {};
    const newPoolIds = [];
    finalPayload.movies.forEach((m) => {
      newMovies[m.id] = m;
      newPoolIds.push(m.id);
    });

    state.profile = finalPayload.profile;
    state.year = year;
    state.subtype = subtype;
    state.movies = newMovies;
    state.tiers.forEach((t) => { t.movieIds = []; });
    state.poolIds = newPoolIds;
    state.expandedTierIds.clear();
    state.titlePrefix = year === 'all'
      ? `${finalPayload.profile.name}的观影锐评`
      : `${finalPayload.profile.name}的 ${year} 观影锐评`;
    state.kickerText = `${finalPayload.profile.name} · 豆瓣年度观察站`;

    syncHeaderControls();
    persistLocal();
  }

  async function fetchDoubanFromBoardBar() {
    if (isFetching) return;
    const uid = el.uidInput.value.trim();
    if (!uid) {
      toast('请先输入豆瓣 ID 或个人主页链接', 'warn');
      el.uidInput.focus();
      return;
    }

    const year = el.yearSelect.value;
    const subtype = el.subtypeSelect.value;
    const status = el.statusSelect.value;
    const cookie = el.cookieInput.value.trim();
    const forceRefresh = el.forceRefreshCheck.checked;

    el.fetchBtn.disabled = true;
    el.fetchBtnText.textContent = '拉取中...';
    el.progressPanel.classList.remove('hidden');
    el.progressText.textContent = `正在连接豆瓣并解析用户「${uid}」...`;
    el.progressCount.textContent = '启动中';
    el.progressFill.style.width = '12%';

    try {
      const finalPayload = await executeDoubanFetchStream({
        uid, year, subtype, status, cookie, forceRefresh,
        onProfile: (profile) => {
          el.progressText.textContent = `已识别用户「${profile.name}」，正在抓取 ${year === 'all' ? '全部年份' : year + ' 年'}观影记录...`;
          el.progressFill.style.width = '24%';
        },
        onProgress: (evt) => {
          const pct = evt.total > 0 ? Math.min(95, Math.max(25, Math.round((evt.scanned / evt.total) * 100))) : Math.min(90, 25 + evt.page * 12);
          el.progressFill.style.width = `${pct}%`;
          el.progressCount.textContent = `已匹配 ${evt.matched} 部`;
          el.progressText.textContent = `第 ${evt.page} 页 · 已扫描 ${evt.scanned}/${evt.total || '?'} 条 · 扫描至 ${evt.latestDate ? evt.latestDate.slice(0, 10) : '...'}`;
        },
      });

      el.progressFill.style.width = '100%';
      el.progressCount.textContent = `完成 (${finalPayload.movies.length} 部)`;

      if (finalPayload.movies.length === 0) {
        const latestHint = finalPayload.stats?.latestWatchDate
          ? `该用户最近一次标记在 ${finalPayload.stats.latestWatchDate}，可以试试切换年份`
          : '该用户在该条件下暂无公开观影记录';
        toast(`未找到「${finalPayload.profile?.name || uid}」在 ${year === 'all' ? '全部年份' : year + ' 年'}的记录。${latestHint}`, 'warn', 6500);
      } else {
        applyFetchedPayloadToState(finalPayload, year, subtype);
        renderAll();
        const cacheTag = finalPayload.fromCache ? '（命中本地缓存）' : '';
        toast(`成功拉取「${finalPayload.profile.name}」${finalPayload.movies.length} 部观影${cacheTag}！`, 'ok', 4500);
      }
    } catch (err) {
      if (!err || err.name !== 'AbortError') {
        toast(err.message || '拉取失败', 'err', 6000);
      }
    } finally {
      el.fetchBtn.disabled = false;
      el.fetchBtnText.textContent = '拉取观影数据';
      setTimeout(() => el.progressPanel.classList.add('hidden'), 1800);
    }
  }

  // ================= DEMO DATASET =================
  async function loadDemoDataset(silent = false) {
    try {
      const res = await fetch('/api/demo');
      const data = await res.json();
      state.kickerText = '豆瓣观影 · 年度观察站';
      state.titlePrefix = '2026 年度电影锐评';
      state.heroTagline = '老老实实等官方报告，很枯燥吧？';
      state.year = '2026';
      state.subtype = 'all';
      state.profile = data.profile;
      state.tiers = cloneDefaults();
      state.movies = {};
      state.poolIds = [];
      state.expandedTierIds.clear();

      data.movies.forEach((m) => {
        const tierTarget = m.demoTier;
        const copy = { ...m };
        delete copy.demoTier;
        state.movies[copy.id] = copy;
        const tier = state.tiers.find((t) => t.id === tierTarget);
        if (tier) {
          tier.movieIds.push(copy.id);
        } else {
          state.poolIds.push(copy.id);
        }
      });

      syncHeaderControls();
      el.uidInput.value = '';
      if (state.currentAct === 'board') renderAll();
      persistLocal();
      if (!silent) toast('已载入 2026 示例片单', 'ok');
    } catch {
      toast('示例片单加载失败', 'err');
    }
  }

  // ================= AUTO-RANK BY DOUBAN RATING =================
  function autoRankByRating() {
    const allIds = Object.keys(state.movies);
    if (allIds.length === 0) return toast('当前片单为空', 'warn');

    const ratedCount = allIds.filter((id) => (state.movies[id].userRating || 0) > 0).length;
    if (ratedCount === 0) {
      return toast('当前片单中没有个人豆瓣打星数据，请直接拖动排段位', 'warn');
    }

    state.tiers.forEach((t) => { t.movieIds = []; });
    state.poolIds = [];

    const tierCount = state.tiers.length;
    allIds.forEach((id) => {
      const rating = state.movies[id].userRating || 0;
      if (rating <= 0) {
        state.poolIds.push(id);
        return;
      }
      const normalizedIdx = Math.round(((5 - rating) / 4) * (tierCount - 1));
      const clampedIdx = Math.max(0, Math.min(tierCount - 1, normalizedIdx));
      state.tiers[clampedIdx].movieIds.push(id);
    });

    renderAll();
    persistLocal();
    toast(`已根据你的豆瓣星级自动初排 ${ratedCount} 部影片！未打星的留在备选池`, 'ok', 4000);
  }

  // ================= REVIEW & QUICK-TIER MODAL =================
  function openReviewModal(movieId) {
    const m = state.movies[movieId];
    if (!m) return;
    state.activeReviewMovieId = movieId;

    el.revPoster.src = m.poster || '';
    el.revTitle.textContent = m.title;
    el.revYear.textContent = m.year || '未知年份';
    el.revSubtype.textContent = m.subtype === 'tv' ? '剧集' : '电影';
    el.revSubtitle.textContent = m.subtitle || '暂无导演与演员信息';
    el.revDoubanScore.textContent = m.doubanRating > 0 ? `${m.doubanRating} 分` : '暂无';
    el.revWatchDate.textContent = m.watchDate ? m.watchDate.slice(0, 10) : '未记录';
    el.revCommentInput.value = m.comment || '';

    if (m.url) {
      el.revDoubanLink.href = m.url;
      el.revDoubanLink.classList.remove('hidden');
    } else {
      el.revDoubanLink.classList.add('hidden');
    }

    renderReviewStarPicker(m.userRating || 0);
    renderReviewQuickTierBtns(movieId);
    openModal('reviewModal');
  }

  function renderReviewStarPicker(currentRating) {
    el.revStarPicker.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `star-btn ${i <= currentRating ? 'active' : ''}`;
      btn.textContent = '★';
      btn.title = `${i} 星（再次点击取消）`;
      btn.addEventListener('click', () => {
        const m = state.movies[state.activeReviewMovieId];
        if (!m) return;
        m.userRating = m.userRating === i ? 0 : i;
        renderReviewStarPicker(m.userRating);
        renderAll();
        persistLocal();
      });
      el.revStarPicker.appendChild(btn);
    }
  }

  function renderReviewQuickTierBtns(movieId) {
    const loc = findMovieZone(movieId);
    const curZone = loc ? loc.zone : 'pool';
    el.revQuickTierBtns.innerHTML = '';

    state.tiers.forEach((tier) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-tier-btn ${curZone === tier.id ? 'is-current' : ''}`;
      btn.style.background = tier.color;
      btn.style.color = tier.lightText ? '#ffffff' : '#111316';
      btn.textContent = tier.label;
      btn.addEventListener('click', () => {
        moveMovie(movieId, tier.id);
        renderReviewQuickTierBtns(movieId);
        toast(`已将《${state.movies[movieId].title}》放入「${tier.label}」`, 'ok', 1800);
      });
      el.revQuickTierBtns.appendChild(btn);
    });

    const poolBtn = document.createElement('button');
    poolBtn.type = 'button';
    poolBtn.className = `quick-tier-btn ${curZone === 'pool' ? 'is-current' : ''}`;
    poolBtn.style.background = '#2a2e39';
    poolBtn.style.color = '#e2e8f0';
    poolBtn.textContent = '退回备选池';
    poolBtn.addEventListener('click', () => {
      moveMovie(movieId, 'pool');
      renderReviewQuickTierBtns(movieId);
    });
    el.revQuickTierBtns.appendChild(poolBtn);
  }

  // ================= TIER EDIT MODAL =================
  function openTierEditModal(tierId) {
    const idx = state.tiers.findIndex((t) => t.id === tierId);
    const tier = state.tiers[idx];
    if (!tier) return;
    state.activeEditTierId = tierId;
    el.editTierLabel.value = tier.label;
    el.editTierSub.value = tier.subtitle || '';
    el.editTierStars.value = String(typeof tier.stars === 'number' ? tier.stars : Math.max(1, 5 - idx));
    el.editTierColor.value = tier.color;
    el.editTierLightText.checked = Boolean(tier.lightText);

    el.tierColorSwatches.innerHTML = '';
    COLOR_PRESETS.forEach((c) => {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = `swatch-btn ${tier.color.toLowerCase() === c.toLowerCase() ? 'active' : ''}`;
      s.style.background = c;
      s.addEventListener('click', () => {
        el.editTierColor.value = c;
        el.tierColorSwatches.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
        s.classList.add('active');
        el.editTierLightText.checked = ['#ff3b30', '#d946ef', '#8b5cf6'].includes(c);
      });
      el.tierColorSwatches.appendChild(s);
    });

    openModal('tierEditModal');
  }

  // ================= ADD MOVIE (SEARCH / CUSTOM UPLOAD) =================
  async function runDoubanSearch() {
    const q = el.doubanSearchInput.value.trim();
    if (!q) return;
    el.doubanSearchBtn.disabled = true;
    el.doubanSearchResults.innerHTML = '<div class="empty-tip">正在搜索豆瓣电影库...</div>';

    try {
      const res = await fetch(`/api/douban/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      const items = data.items || [];
      if (items.length === 0) {
        el.doubanSearchResults.innerHTML = '<div class="empty-tip">未搜索到相关影视，可尝试换个关键词或手动上传海报</div>';
        return;
      }

      el.doubanSearchResults.innerHTML = '';
      items.forEach((item) => {
        const exists = Boolean(state.movies[item.id]);
        const row = document.createElement('div');
        row.className = 'search-item';
        row.innerHTML = `
          <img src="${item.poster}" alt="" />
          <div class="search-item-info">
            <div class="search-item-title">
              <span></span>
              <span class="meta-pill">${item.year || ''}</span>
              ${item.doubanRating > 0 ? `<span class="meta-pill" style="color:#f7aa34;">豆瓣 ${item.doubanRating}</span>` : ''}
            </div>
            <div class="search-item-sub"></div>
          </div>
          <button type="button" class="btn btn-mini ${exists ? '' : 'btn-primary'}">${exists ? '已在榜中' : '+ 加入备选池'}</button>
        `;
        row.querySelector('.search-item-title span').textContent = item.title;
        row.querySelector('.search-item-sub').textContent = item.subtitle || '';
        const addBtn = row.querySelector('button');
        if (exists) {
          addBtn.disabled = true;
        } else {
          addBtn.addEventListener('click', () => {
            state.movies[item.id] = item;
            state.poolIds.unshift(item.id);
            renderAll();
            persistLocal();
            addBtn.textContent = '已加入';
            addBtn.disabled = true;
            addBtn.classList.remove('btn-primary');
            toast(`已添加《${item.title}》到备选池`, 'ok', 2200);
          });
        }
        el.doubanSearchResults.appendChild(row);
      });
    } catch {
      el.doubanSearchResults.innerHTML = '<div class="empty-tip">搜索失败，请稍后重试</div>';
    } finally {
      el.doubanSearchBtn.disabled = false;
    }
  }

  async function submitCustomMovie() {
    const title = el.customTitleInput.value.trim();
    if (!title) return toast('请输入影片名称', 'warn');

    let posterUrl = '';
    if (pendingCustomPosterDataUrl) {
      try {
        const upRes = await fetch('/api/upload-poster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: pendingCustomPosterDataUrl }),
        });
        if (upRes.ok) {
          const upData = await upRes.json();
          posterUrl = upData.url || pendingCustomPosterDataUrl;
        } else {
          // Cloudflare Pages static/functions mode: embed dataUrl directly in browser state
          posterUrl = pendingCustomPosterDataUrl;
        }
      } catch {
        posterUrl = pendingCustomPosterDataUrl;
      }
    }

    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    state.movies[id] = {
      id,
      title,
      year: el.customYearInput.value.trim() || '2026',
      subtype: 'movie',
      poster: posterUrl,
      watchDate: new Date().toISOString().slice(0, 10),
      watchYear: '2026',
      userRating: parseInt(el.customRatingInput.value, 10) || 0,
      doubanRating: 0,
      comment: el.customCommentInput.value.trim(),
      tags: ['手动添加'],
      genres: [],
      directors: [],
      subtitle: '用户手动添加影片',
      url: '',
    };
    state.poolIds.unshift(id);
    renderAll();
    persistLocal();

    el.customTitleInput.value = '';
    el.customCommentInput.value = '';
    el.customPosterFile.value = '';
    el.customPosterPreview.classList.add('hidden');
    pendingCustomPosterDataUrl = '';
    closeModal('addMovieModal');
    toast(`已添加《${title}》到备选池`, 'ok');
  }

  // ================= SAVES (Server on Local Node / Browser Multi-Slot on Cloudflare) =================
  const BROWSER_SAVES_KEY = 'douban_tier_browser_saves_v1';
  let useBrowserSavesOnly = false;

  function readBrowserSaves() {
    try {
      const raw = localStorage.getItem(BROWSER_SAVES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function writeBrowserSaves(arr) {
    try {
      localStorage.setItem(BROWSER_SAVES_KEY, JSON.stringify(arr));
    } catch {
      toast('浏览器本地存储空间不足，建议导出 .json 备份文件', 'warn');
    }
  }

  function renderSavesRows(saves, isBrowserLocal) {
    if (el.savesListLabel) {
      el.savesListLabel.textContent = isBrowserLocal
        ? '浏览器本地已存档案（仅保存在当前设备，隐私隔离）'
        : '本地服务器已存档案（持久保存在 data/saves/）';
    }
    if (saves.length === 0) {
      el.savesList.innerHTML = '<div class="empty-tip">暂无已存档案，可在上方输入名称点击保存</div>';
      return;
    }
    el.savesList.innerHTML = '';
    saves.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'save-row';
      const timeStr = s.updatedAt ? s.updatedAt.replace('T', ' ').slice(0, 16) : '';
      row.innerHTML = `
        <div>
          <div class="save-row-title"></div>
          <div class="save-row-meta"></div>
        </div>
        <div class="save-row-actions">
          <button type="button" class="btn btn-mini btn-primary">载入</button>
          <button type="button" class="btn btn-mini btn-danger-ghost">删除</button>
        </div>
      `;
      row.querySelector('.save-row-title').textContent = s.name;
      row.querySelector('.save-row-meta').textContent = `${s.profileName ? s.profileName + ' · ' : ''}已排 ${s.rankedCount}/${s.totalMovies} 部 · ${timeStr}`;

      const [loadBtn, delBtn] = row.querySelectorAll('button');
      loadBtn.addEventListener('click', async () => {
        if (isBrowserLocal) {
          const hit = readBrowserSaves().find((x) => x.id === s.id);
          if (!hit) return toast('找不到该本地存档', 'err');
          state.activeSaveId = hit.id;
          applyLoadedState(hit);
          closeModal('savesModal');
          toast(`已载入存档「${hit.name}」`, 'ok');
          return;
        }
        try {
          const r = await fetch(`/api/saves/${encodeURIComponent(s.id)}`);
          const payload = await r.json();
          if (!r.ok) throw new Error(payload.error || '加载失败');
          state.activeSaveId = s.id;
          applyLoadedState(payload);
          closeModal('savesModal');
          toast(`已载入存档「${s.name}」`, 'ok');
        } catch (err) {
          toast(err.message, 'err');
        }
      });
      delBtn.addEventListener('click', async () => {
        if (!confirm(`确定删除存档「${s.name}」？`)) return;
        if (isBrowserLocal) {
          const next = readBrowserSaves().filter((x) => x.id !== s.id);
          writeBrowserSaves(next);
          toast(`已删除「${s.name}」`, 'ok', 2000);
          refreshSavesList();
          return;
        }
        const delRes = await fetch(`/api/saves/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
        const delData = await delRes.json().catch(() => ({}));
        if (!delRes.ok) {
          return toast(delData.error || '删除失败', 'warn', 3500);
        }
        toast(`已删除「${s.name}」`, 'ok', 2000);
        refreshSavesList();
      });
      el.savesList.appendChild(row);
    });
  }

  async function refreshSavesList() {
    el.savesList.innerHTML = '<div class="empty-tip">加载中...</div>';
    if (!useBrowserSavesOnly) {
      try {
        const res = await fetch('/api/saves');
        if (res.ok) {
          const data = await res.json();
          return renderSavesRows(data.saves || [], false);
        }
        useBrowserSavesOnly = true;
      } catch {
        useBrowserSavesOnly = true;
      }
    }
    const localList = readBrowserSaves().map((d) => ({
      id: d.id,
      name: d.name,
      updatedAt: d.updatedAt,
      profileName: d.profile?.name || '',
      rankedCount: Array.isArray(d.tiers) ? d.tiers.reduce((a, t) => a + (t.movieIds?.length || 0), 0) : 0,
      totalMovies: d.movies ? Object.keys(d.movies).length : 0,
    }));
    renderSavesRows(localList, true);
  }

  async function saveCurrentBoardToServer() {
    const defaultName = `${state.profile && !state.profile.isDemo ? state.profile.name + '_' : ''}${state.titlePrefix}`;
    const name = el.saveNameInput.value.trim() || defaultName;
    const payload = {
      ...exportSerializableState(),
      name,
      id: `board_${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };

    if (!useBrowserSavesOnly) {
      try {
        const res = await fetch('/api/saves', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          state.activeSaveId = data.id;
          el.saveNameInput.value = '';
          toast(`已保存段位表「${data.name}」到本地 data/saves/`, 'ok');
          return refreshSavesList();
        }
        useBrowserSavesOnly = true;
      } catch {
        useBrowserSavesOnly = true;
      }
    }

    const list = readBrowserSaves();
    list.unshift(payload);
    writeBrowserSaves(list.slice(0, 15));
    state.activeSaveId = payload.id;
    el.saveNameInput.value = '';
    toast(`已保存段位表「${payload.name}」到当前浏览器`, 'ok');
    refreshSavesList();
  }

  function downloadJsonBackup() {
    const data = exportSerializableState();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `douban_tier_${state.year}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('已导出 JSON 备份文件', 'ok');
  }

  // ================= EXPORT IMAGE MODAL (ADAPTIVE COMPRESSION) =================
  let exportRenderGen = 0;

  function buildExportFilename(ext) {
    const who = el.expAnonymous.checked
      ? '神秘观影客42_'
      : (state.profile && !state.profile.isDemo ? `${state.profile.uid}_` : '');
    return `从夯到拉_${who}${state.year}_${new Date().toISOString().slice(0, 10)}.${ext}`;
  }

  function canUseNativeImageShare(blob, filename) {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
        return false;
      }
      if (typeof File === 'undefined') return false;
      const isTouchLike = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
        || /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '');
      if (!isTouchLike) return false;
      const testFile = new File([blob], filename, { type: blob.type });
      return navigator.canShare({ files: [testFile] });
    } catch {
      return false;
    }
  }

  function openExportModalWithSmartPreset() {
    const rankedTotal = state.tiers.reduce((acc, t) => acc + t.movieIds.length, 0);
    if (rankedTotal >= 120 && !el.expCompact.checked) {
      el.expCompact.checked = true;
      el.expColsSelect.value = '20';
      el.expShowTitles.checked = false;
      toast(`检测到 ${rankedTotal} 部已排影片，已自动开启「紧凑小图」模式（可随时切回标准）`, 'ok', 3600);
    }
    openModal('exportModal');
    regenerateExportPreview();
  }

  async function regenerateExportPreview() {
    const myGen = ++exportRenderGen;
    const isCompact = Boolean(el.expCompact && el.expCompact.checked);
    const presetKey = (el.expQualitySelect && el.expQualitySelect.value) || 'share';
    if (el.expCompactPill) el.expCompactPill.classList.toggle('is-active', isCompact);
    el.expAnonPill.classList.toggle('is-active', el.expAnonymous.checked);
    el.exportLoading.classList.remove('hidden');
    el.exportLoading.textContent = isCompact ? '正在渲染紧凑小图墙...' : '正在高清渲染中...';
    el.exportPreviewImg.classList.add('hidden');
    el.exportDimInfo.textContent = '正在准备渲染与智能压缩...';
    if (el.downloadPngBtn) el.downloadPngBtn.disabled = true;

    try {
      const opts = {
        compact: isCompact,
        showTitles: el.expShowTitles.checked,
        showStars: el.expShowStars.checked,
        showSummary: el.expShowSummary.checked,
        includePool: el.expIncludePool.checked,
        anonymous: el.expAnonymous.checked,
        cols: parseInt(el.expColsSelect.value, 10) || (isCompact ? 20 : 10),
        scale: presetKey === 'lite' ? 1.5 : 2,
        onProgress: (loaded, total) => {
          if (myGen !== exportRenderGen) return;
          if (total >= 30) {
            el.exportLoading.textContent = `正在加载高清封面 ${loaded} / ${total}...`;
          }
        },
      };
      const result = await window.TierExporter.renderTierListCanvas(state, opts);
      if (myGen !== exportRenderGen) return;

      el.exportLoading.textContent = presetKey === 'lossless'
        ? '正在封装无损 PNG...'
        : '正在自适应压缩体积以适配微信直发...';

      const encoded = await window.TierExporter.encodeOptimizedImage(result.canvas, presetKey);
      if (myGen !== exportRenderGen) return;

      const dataUrl = await window.TierExporter.blobToDataUrl(encoded.blob);
      if (myGen !== exportRenderGen) return;

      const filename = buildExportFilename(encoded.ext);
      state.lastExportCanvas = encoded.canvas;
      state.lastExportResult = { ...encoded, filename, dataUrl };

      el.exportPreviewImg.src = dataUrl;
      el.exportPreviewImg.classList.remove('hidden');
      el.exportLoading.classList.add('hidden');

      const sizeText = window.TierExporter.formatFileSize(encoded.size);
      const formatText = encoded.mime === 'image/jpeg'
        ? `JPG ${Math.round(encoded.quality * 100)}%`
        : '无损 PNG';
      const safetyTag = encoded.chatSafe
        ? '<span class="export-size-tag is-safe">微信直发不转文件 ✓</span>'
        : '<span class="export-size-tag is-warn">体积较大，手机发送易转文件（建议切 JPG）</span>';

      el.exportDimInfo.innerHTML =
        `<span>${encoded.width} × ${encoded.height} px · ${formatText} · <strong>${sizeText}</strong></span>${safetyTag}`;

      if (el.downloadPngBtn) {
        el.downloadPngBtn.disabled = false;
        el.downloadPngBtn.textContent = encoded.ext === 'jpg'
          ? `下载分享 JPG (${sizeText})`
          : `下载无损 PNG (${sizeText})`;
      }

      if (el.shareImgBtn) {
        el.shareImgBtn.classList.toggle('hidden', !canUseNativeImageShare(encoded.blob, filename));
      }
    } catch (err) {
      if (myGen !== exportRenderGen) return;
      el.exportLoading.textContent = `渲染失败：${err.message}`;
      if (el.downloadPngBtn) el.downloadPngBtn.disabled = false;
      toast(`长图渲染失败：${err.message}`, 'err');
    }
  }

  function downloadExportPng() {
    const res = state.lastExportResult;
    if (!res || !res.blob) return;
    const blobUrl = URL.createObjectURL(res.blob);
    const link = document.createElement('a');
    link.download = res.filename;
    link.href = blobUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    const sizeText = window.TierExporter.formatFileSize(res.size);
    toast(`段位表已开始下载（${res.ext.toUpperCase()} · ${sizeText}）！手机端也可长按预览图直接存相册`, 'ok', 4200);
  }

  async function shareExportImage() {
    const res = state.lastExportResult;
    if (!res || !res.blob) return;
    try {
      const file = new File([res.blob], res.filename, { type: res.mime });
      await navigator.share({
        files: [file],
        title: `${state.titlePrefix || '2026 年度电影锐评'} · 从夯到拉`,
      });
      toast('已调起系统分享 / 存相册面板！', 'ok');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      downloadExportPng();
    }
  }

  async function copyExportPngToClipboard() {
    const targetCanvas = (state.lastExportResult && state.lastExportResult.canvas) || state.lastExportCanvas;
    if (!targetCanvas) return;
    if (!navigator.clipboard || !window.ClipboardItem) {
      return toast('当前浏览器不支持直接复制图片，请点击「下载」或长按图片保存', 'warn');
    }
    try {
      // Browser Clipboard API requires image/png MIME; encode the already-sized canvas cleanly
      const blob = await new Promise((resolve) => targetCanvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('段位图已复制到剪贴板，可以直接 Ctrl+V 粘贴发送！', 'ok');
    } catch {
      toast('复制受浏览器权限限制，请直接点击「下载」或长按图片保存', 'warn');
    }
  }

  // ================= EVENT WIRING =================
  function bindEvents() {
    // Act 1 (Idle Home) Controls
    el.idleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      startCinematicDoubanFlow(el.idleUidInput.value, el.idleYearSelect.value);
    });
    el.idleDemoBtn.addEventListener('click', () => startCinematicDemoFlow());
    el.idleResumeBtn.addEventListener('click', () => {
      enterBoardAct({ animateDrop: true, keepGrandBackdrop: true });
    });

    // Act 2 (Loading) Cancel
    el.loadingCancelBtn.addEventListener('click', () => enterIdleAct());

    // Act 3 Return to Idle Home
    el.backHomeBtn.addEventListener('click', () => enterIdleAct());

    // Editable hero copy
    el.kickerText.addEventListener('input', () => {
      state.kickerText = el.kickerText.textContent.trim();
      persistLocal();
    });
    el.titlePrefix.addEventListener('input', () => {
      state.titlePrefix = el.titlePrefix.textContent.trim();
      persistLocal();
    });
    el.heroTagline.addEventListener('input', () => {
      state.heroTagline = el.heroTagline.textContent.trim();
      persistLocal();
    });

    // Settings Modal (Gear Entry)
    el.settingsBtn.addEventListener('click', () => openModal('settingsModal'));
    el.settingHoverReview.addEventListener('change', () => {
      state.showHoverReview = el.settingHoverReview.checked;
      if (!state.showHoverReview) hideHoverReviewImmediate();
      persistLocal();
    });
    el.settingShowBadges.addEventListener('change', () => {
      state.showBadges = el.settingShowBadges.checked;
      document.body.classList.toggle('hide-badges', !state.showBadges);
      persistLocal();
    });

    // Board Scroll Fade Masks
    el.tierBoardScroll.addEventListener('scroll', () => {
      hideHoverReviewImmediate();
      updateBoardScrollMasks();
    }, { passive: true });
    el.poolGrid.addEventListener('scroll', hideHoverReviewImmediate, { passive: true });

    // Route mouse wheel events from empty left/right desktop margins (and non-scrollable chrome)
    // directly into the central #tierBoardScroll container so wide screens feel completely effortless!
    window.addEventListener('wheel', (e) => {
      if (state.currentAct !== 'board' || !el.tierBoardScroll) return;
      if (e.ctrlKey || Math.abs(e.deltaY) < 0.01) return;
      if (document.querySelector('.modal-backdrop:not(.hidden)')) return;

      const target = e.target;
      if (target && target.closest) {
        // Let the board scroll area, candidate pool, or interactive text fields handle their own scroll naturally
        if (target.closest('#tierBoardScroll, #poolGrid, textarea, select, .modal-card')) return;
      }

      if (el.tierBoardScroll.scrollHeight <= el.tierBoardScroll.clientHeight + 1) return;

      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 28;
      else if (e.deltaMode === 2) dy *= el.tierBoardScroll.clientHeight;

      e.preventDefault();
      hideHoverReviewImmediate();
      el.tierBoardScroll.scrollTop += dy;
      updateBoardScrollMasks();
    }, { passive: false });

    // Pool collapse toggle
    el.togglePoolCollapseBtn.addEventListener('click', () => {
      state.poolCollapsed = !state.poolCollapsed;
      syncHeaderControls();
      requestAnimationFrame(updateBoardScrollMasks);
    });

    // Poster size & Global expand-all
    document.querySelectorAll('.poster-size-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.posterSize = btn.dataset.size;
        syncHeaderControls();
        persistLocal();
        requestAnimationFrame(updateAllTierOverflowUI);
      });
    });

    el.expandAllTiersBtn.addEventListener('click', () => {
      state.expandedAll = !state.expandedAll;
      if (!state.expandedAll) {
        state.expandedTierIds.clear();
      }
      syncHeaderControls();
      requestAnimationFrame(updateAllTierOverflowUI);
    });

    window.addEventListener('resize', () => {
      hideHoverReviewImmediate();
      updateMobileLayoutMode(true);
      if (state.currentAct === 'board') {
        updateAllTierOverflowUI();
      }
    }, { passive: true });

    // Portrait Top Pool Search Input + 2-Block Bottom-Left Action Dock
    el.mobilePoolSearchInput.addEventListener('input', () => {
      state.poolSearch = el.mobilePoolSearchInput.value;
      el.poolSearchInput.value = state.poolSearch;
      renderPool();
    });
    $('mDockAutoRank').addEventListener('click', autoRankByRating);
    $('mDockAddMovie').addEventListener('click', () => {
      openModal('addMovieModal');
      setTimeout(() => el.doubanSearchInput.focus(), 60);
    });
    $('mDockResetPool').addEventListener('click', () => $('resetPoolBtn').click());
    $('mDockExpandAll').addEventListener('click', () => el.expandAllTiersBtn.click());
    $('mDockExportPng').addEventListener('click', openExportModalWithSmartPreset);
    $('mDockSaves').addEventListener('click', () => {
      openModal('savesModal');
      refreshSavesList();
    });
    el.mDockSortSelect.addEventListener('change', () => {
      state.poolSort = el.mDockSortSelect.value;
      el.poolSortSelect.value = state.poolSort;
      renderPool();
    });

    // Board-bar Douban re-fetch
    el.fetchBtn.addEventListener('click', fetchDoubanFromBoardBar);
    el.uidInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') fetchDoubanFromBoardBar();
    });

    el.toggleAdvancedBtn.addEventListener('click', () => {
      el.advancedPanel.classList.toggle('hidden');
      requestAnimationFrame(updateBoardScrollMasks);
    });

    $('loadDemoBtn').addEventListener('click', () => loadDemoDataset(false));
    $('autoRankBtn').addEventListener('click', autoRankByRating);

    $('addTierBtn').addEventListener('click', () => {
      const id = `t_${Date.now()}`;
      state.tiers.push({
        id,
        label: '新段位',
        subtitle: '自定义描述',
        stars: 1,
        color: '#60a5fa',
        lightText: false,
        movieIds: [],
      });
      renderAll();
      persistLocal();
      openTierEditModal(id);
    });

    $('resetTiersConfigBtn').addEventListener('click', () => {
      const allRanked = state.tiers.flatMap((t) => t.movieIds);
      state.tiers = cloneDefaults();
      state.poolIds = [...allRanked, ...state.poolIds];
      state.expandedTierIds.clear();
      renderAll();
      persistLocal();
      toast('已恢复默认五大段位', 'ok');
    });

    $('resetPoolBtn').addEventListener('click', () => {
      const allRanked = state.tiers.flatMap((t) => t.movieIds);
      if (allRanked.length === 0) return toast('段位榜目前是空的', 'warn');
      state.tiers.forEach((t) => { t.movieIds = []; });
      state.poolIds = [...allRanked, ...state.poolIds];
      state.expandedTierIds.clear();
      renderAll();
      persistLocal();
      toast(`已将 ${allRanked.length} 部影片全部退回备选池`, 'ok');
    });

    // Pool Search & Sort
    el.poolSearchInput.addEventListener('input', () => {
      state.poolSearch = el.poolSearchInput.value;
      if (el.mobilePoolSearchInput) el.mobilePoolSearchInput.value = state.poolSearch;
      renderPool();
    });
    el.poolSortSelect.addEventListener('change', () => {
      state.poolSort = el.poolSortSelect.value;
      if (el.mDockSortSelect) el.mDockSortSelect.value = state.poolSort;
      renderPool();
    });

    // Review modal
    $('revSaveBtn').addEventListener('click', () => {
      const m = state.movies[state.activeReviewMovieId];
      if (m) {
        m.comment = el.revCommentInput.value.trim();
        renderAll();
        persistLocal();
        toast('锐评已保存', 'ok', 1800);
      }
      closeModal('reviewModal');
    });

    $('revDeleteMovieBtn').addEventListener('click', () => {
      const id = state.activeReviewMovieId;
      const m = state.movies[id];
      if (!m) return;
      state.tiers.forEach((t) => {
        const idx = t.movieIds.indexOf(id);
        if (idx !== -1) t.movieIds.splice(idx, 1);
      });
      const pi = state.poolIds.indexOf(id);
      if (pi !== -1) state.poolIds.splice(pi, 1);
      delete state.movies[id];
      renderAll();
      persistLocal();
      closeModal('reviewModal');
      toast(`已移出《${m.title}》`, 'ok', 2000);
    });

    // Tier Edit modal
    $('saveTierEditBtn').addEventListener('click', () => {
      const t = state.tiers.find((x) => x.id === state.activeEditTierId);
      if (!t) return;
      t.label = el.editTierLabel.value.trim() || t.label;
      t.subtitle = el.editTierSub.value.trim();
      t.stars = parseInt(el.editTierStars.value, 10) || 1;
      t.color = el.editTierColor.value || t.color;
      t.lightText = el.editTierLightText.checked;
      renderAll();
      persistLocal();
      closeModal('tierEditModal');
    });

    $('moveTierUpBtn').addEventListener('click', () => {
      const idx = state.tiers.findIndex((x) => x.id === state.activeEditTierId);
      if (idx > 0) {
        [state.tiers[idx - 1], state.tiers[idx]] = [state.tiers[idx], state.tiers[idx - 1]];
        renderAll();
        persistLocal();
      }
    });

    $('moveTierDownBtn').addEventListener('click', () => {
      const idx = state.tiers.findIndex((x) => x.id === state.activeEditTierId);
      if (idx !== -1 && idx < state.tiers.length - 1) {
        [state.tiers[idx], state.tiers[idx + 1]] = [state.tiers[idx + 1], state.tiers[idx]];
        renderAll();
        persistLocal();
      }
    });

    $('deleteTierBtn').addEventListener('click', () => {
      if (state.tiers.length <= 1) return toast('至少保留一个段位', 'warn');
      const idx = state.tiers.findIndex((x) => x.id === state.activeEditTierId);
      if (idx === -1) return;
      const [removed] = state.tiers.splice(idx, 1);
      state.poolIds.unshift(...removed.movieIds);
      renderAll();
      persistLocal();
      closeModal('tierEditModal');
      toast(`已删除段位「${removed.label}」，其中影片已退回备选池`, 'ok');
    });

    // Add Movie modal
    $('addMovieBtn').addEventListener('click', () => {
      openModal('addMovieModal');
      setTimeout(() => el.doubanSearchInput.focus(), 60);
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.add('hidden'));
        btn.classList.add('active');
        $(btn.dataset.tab).classList.remove('hidden');
      });
    });

    el.doubanSearchBtn.addEventListener('click', runDoubanSearch);
    el.doubanSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runDoubanSearch();
    });

    el.customPosterFile.addEventListener('change', () => {
      const file = el.customPosterFile.files && el.customPosterFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        pendingCustomPosterDataUrl = String(reader.result || '');
        el.customPosterPreview.src = pendingCustomPosterDataUrl;
        el.customPosterPreview.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });

    $('customAddSubmitBtn').addEventListener('click', submitCustomMovie);

    // Saves modal
    $('savesBtn').addEventListener('click', () => {
      openModal('savesModal');
      refreshSavesList();
    });
    $('saveNowBtn').addEventListener('click', saveCurrentBoardToServer);
    $('exportJsonBtn').addEventListener('click', downloadJsonBackup);
    el.importJsonInput.addEventListener('change', () => {
      const file = el.importJsonInput.files && el.importJsonInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (applyLoadedState(parsed)) {
            closeModal('savesModal');
            toast(`已成功导入「${file.name}」`, 'ok');
          }
        } catch {
          toast('JSON 文件解析失败，请确认格式有效', 'err');
        }
        el.importJsonInput.value = '';
      };
      reader.readAsText(file, 'utf-8');
    });

    // Export PNG modal
    $('exportPngBtn').addEventListener('click', openExportModalWithSmartPreset);
    el.expCompact.addEventListener('change', () => {
      const on = el.expCompact.checked;
      const curCols = parseInt(el.expColsSelect.value, 10) || 10;
      if (on) {
        if (curCols < 16) el.expColsSelect.value = '20';
        el.expShowTitles.checked = false;
      } else {
        if (curCols >= 16) el.expColsSelect.value = '10';
        el.expShowTitles.checked = true;
      }
      regenerateExportPreview();
    });
    el.expColsSelect.addEventListener('change', () => {
      const c = parseInt(el.expColsSelect.value, 10) || 10;
      if (c >= 16 && !el.expCompact.checked) {
        el.expCompact.checked = true;
      } else if (c < 16 && el.expCompact.checked) {
        el.expCompact.checked = false;
      }
      regenerateExportPreview();
    });
    [el.expQualitySelect, el.expShowTitles, el.expShowStars, el.expShowSummary, el.expIncludePool, el.expAnonymous].forEach((ctrl) => {
      if (ctrl) ctrl.addEventListener('change', regenerateExportPreview);
    });
    $('downloadPngBtn').addEventListener('click', downloadExportPng);
    if (el.shareImgBtn) el.shareImgBtn.addEventListener('click', shareExportImage);
    $('copyPngBtn').addEventListener('click', copyExportPngToClipboard);

    // Close modals
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });
  }

  // ================= BOOT =================
  async function init() {
    initStageEngines();
    bindEvents();
    updateMobileLayoutMode();

    // Load 2026 Douban chart posters for Act 1 standby showcase immediately
    loadStandbyCharts();

    // Pre-hydrate saved state (if any) without skipping Page 1 Idle screen unless requested
    if (!IS_SANDBOX_PREVIEW) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.movies && Object.keys(parsed.movies).length > 0) {
            hasSavedLocalBoard = true;
            applyLoadedState(parsed);
          }
        }
      } catch {
        // ignore
      }
    }

    if (INITIAL_STAGE_PARAM === 'board') {
      if (Object.keys(state.movies).length === 0) {
        await loadDemoDataset(true);
      }
      enterBoardAct({ animateDrop: false, keepGrandBackdrop: true });
    } else {
      updateIdleResumeLink();
      standbyStage.start();
    }
  }

  init();
})();
