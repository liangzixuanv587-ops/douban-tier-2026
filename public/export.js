/**
 * High-resolution Canvas exporter with 3-stage adaptive image compression for Douban Tier List.
 * Prevents mobile chat apps (WeChat/QQ/iOS Share) from turning large PNGs into file attachments:
 *  - Stage 1: Multi-step smooth downscale guard (dimension & pixel budget)
 *  - Stage 2: Binary-search JPEG quality optimization under target byte budget (preserving crisp text)
 *  - Stage 3: Smart proportional pixel scaling fallback for massive 300-500+ movie walls
 */
(function (global) {
  const FONT_FAMILY = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  const MONO_FAMILY = 'Consolas, "Cascadia Code", ui-monospace, monospace';
  const ANON_NAME = '神秘观影客（#42）';

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /**
   * Stamp the exact extracted star-cluster PNG (/assets/stars/stars_1..5.png),
   * cleanly tinted to badge foreground color (#111316 or #ffffff) at uniform scale.
   */
  function drawExtractedStarsWatermark(ctx, starImg, rightX, bottomY, color, alpha, scaleFactor = 0.158) {
    if (!starImg || !starImg.naturalWidth || !starImg.naturalHeight) return;
    const drawW = Math.round(starImg.naturalWidth * scaleFactor);
    const drawH = Math.round(starImg.naturalHeight * scaleFactor);

    const off = document.createElement('canvas');
    off.width = Math.max(1, drawW * 2);
    off.height = Math.max(1, drawH * 2);
    const octx = off.getContext('2d');
    octx.drawImage(starImg, 0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = color;
    octx.fillRect(0, 0, off.width, off.height);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(off, rightX - drawW - 7, bottomY - drawH - 5, drawW, drawH);
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawCoverImage(ctx, img, x, y, w, h) {
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      ctx.fillStyle = '#1e222b';
      ctx.fillRect(x, y, w, h);
      return;
    }
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function wrapChineseLines(ctx, text, maxWidth, maxLines = 2) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let current = '';
    for (let i = 0; i < chars.length; i++) {
      const test = current + chars[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (lines.length + 1 >= maxLines) {
          while (current.length > 0 && ctx.measureText(current + '…').width > maxWidth) {
            current = current.slice(0, -1);
          }
          lines.push(current + '…');
          return lines;
        }
        lines.push(current);
        current = chars[i];
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function sanitizeTextForAnon(rawText, profile) {
    let out = String(rawText || '');
    if (profile && profile.name && !profile.isDemo) {
      out = out.split(profile.name).join(ANON_NAME);
    }
    if (profile && profile.uid && !profile.isDemo) {
      out = out.split(profile.uid).join('#42');
    }
    return out;
  }

  function drawGrandLoopArrowBackdrop(ctx, W, H) {
    ctx.save();
    ctx.globalAlpha = 0.34;
    const sx = W / 1440;
    const sy = H / 900;
    ctx.scale(sx, sy);

    // Pure Brand Palette Gradient (夯 #d8ff3e -> 顶级 #f7aa34 -> 人上人 #f28065 -> 拉完了 #ff3b30)
    const grad = ctx.createLinearGradient(180, 0, 1280, 860);
    grad.addColorStop(0, '#d8ff3e');
    grad.addColorStop(0.36, '#f7aa34');
    grad.addColorStop(0.68, '#f28065');
    grad.addColorStop(1, '#ff3b30');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 104;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(210, -70);
    ctx.bezierCurveTo(268, 255, 580, 422, 1070, 316);
    ctx.bezierCurveTo(1375, 250, 1495, 386, 1342, 498);
    ctx.bezierCurveTo(1182, 614, 852, 480, 894, 702);
    ctx.bezierCurveTo(908, 772, 930, 808, 950, 842);
    ctx.stroke();

    // Seamless same-thickness integral chevron arrowhead concentrically fused at exact tip (950, 842)
    ctx.save();
    ctx.translate(950, 842);
    ctx.rotate(Math.atan2(842 - 772, 950 - 908));
    const armLen = 104 * 1.42;
    const spreadRad = (42 * Math.PI) / 180;
    const wx = -Math.cos(spreadRad) * armLen;
    const wy = Math.sin(spreadRad) * armLen;
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 104;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, -wy);
    ctx.lineTo(0, 0);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawBackdropHangLaArt(ctx, originX, centerY) {
    // Keep "夯 ~~~> 拉" restrained as a subtle atmospheric watermark so foreground title & tagline dominate cleanly
    ctx.save();
    ctx.globalAlpha = 0.14;

    ctx.save();
    ctx.translate(originX + 34, centerY + 6);
    ctx.rotate(-12 * Math.PI / 180);
    ctx.transform(1, 0, -0.14, 1, 0, 0);
    ctx.font = `900 82px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d8ff3e';
    ctx.shadowColor = 'rgba(216, 255, 62, 0.22)';
    ctx.shadowBlur = 8;
    ctx.fillText('夯', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(originX + 76, centerY - 36);
    const arrowGrad = ctx.createLinearGradient(0, 38, 194, 38);
    arrowGrad.addColorStop(0, '#d8ff3e');
    arrowGrad.addColorStop(0.52, '#f7aa34');
    arrowGrad.addColorStop(1, '#ff3b30');

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = arrowGrad;
    ctx.shadowColor = 'rgba(247, 170, 52, 0.18)';
    ctx.shadowBlur = 6;

    ctx.beginPath();
    ctx.moveTo(8, 46);
    ctx.bezierCurveTo(30, 10, 62, 12, 74, 44);
    ctx.bezierCurveTo(84, 70, 62, 72, 60, 52);
    ctx.bezierCurveTo(58, 26, 98, 14, 128, 40);
    ctx.bezierCurveTo(148, 58, 170, 48, 194, 34);
    ctx.stroke();

    ctx.strokeStyle = '#ff3b30';
    ctx.beginPath();
    ctx.moveTo(176, 22);
    ctx.lineTo(198, 32);
    ctx.lineTo(184, 52);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(originX + 308, centerY + 4);
    ctx.rotate(10 * Math.PI / 180);
    ctx.transform(1, 0, -0.14, 1, 0, 0);
    ctx.font = `900 82px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff3b30';
    ctx.shadowColor = 'rgba(255, 59, 48, 0.24)';
    ctx.shadowBlur = 8;
    ctx.fillText('拉', 0, 0);
    ctx.restore();

    ctx.restore();
  }

  async function loadImagesBatched(ids, moviesMap, onProgress, concurrency = 18) {
    const map = new Map();
    const total = ids.length;
    let loaded = 0;
    let cursor = 0;

    async function worker() {
      while (cursor < total) {
        const idx = cursor++;
        const id = ids[idx];
        const m = moviesMap[id];
        const img = m ? await loadImage(m.poster) : null;
        map.set(id, img);
        loaded++;
        if (onProgress && (loaded % 12 === 0 || loaded === total)) {
          onProgress(loaded, total);
        }
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, Math.max(1, total)) }, () => worker());
    await Promise.all(workers);
    return map;
  }

  async function renderTierListCanvas(state, options = {}) {
    const {
      compact = false,
      showTitles = true,
      showStars = false,
      showSummary = true,
      includePool = false,
      anonymous = false,
      cols = compact ? 20 : 10,
      scale = 2,
      onProgress = null,
    } = options;

    const isCompact = Boolean(compact) || cols >= 16;
    const padX = isCompact ? 34 : 40;
    const padTop = isCompact ? 28 : 32;
    const padBottom = isCompact ? 28 : 34;
    const badgeW = isCompact ? 148 : 176;
    const badgeGap = isCompact ? 12 : 16;
    const zonePad = isCompact ? 10 : 14;
    const cardGap = isCompact ? (cols >= 20 ? 5 : 6) : 10;

    const cardW = isCompact
      ? (cols >= 24 ? 44 : cols >= 20 ? 54 : 64)
      : (cols <= 8 ? 108 : cols <= 10 ? 92 : 78);
    const cardH = Math.round(cardW * (isCompact ? 1.44 : 1.46));
    const cardRadius = isCompact ? 5 : 9;
    const dropZoneInnerW = cols * cardW + (cols - 1) * cardGap;
    const dropZoneW = dropZoneInnerW + zonePad * 2;
    const logicalW = padX * 2 + badgeW + badgeGap + dropZoneW;

    const headerH = isCompact ? 130 : 140;
    const rowGap = isCompact ? 9 : 12;
    const minRowH = isCompact ? Math.max(114, cardH + zonePad * 2) : Math.max(146, cardH + zonePad * 2);

    const neededMovieIds = new Set();
    for (const t of state.tiers) {
      for (const id of t.movieIds) neededMovieIds.add(id);
    }
    if (includePool) {
      for (const id of state.poolIds) neededMovieIds.add(id);
    }

    const [imgMap, starEntries, avatarImg] = await Promise.all([
      loadImagesBatched(Array.from(neededMovieIds), state.movies, onProgress, 18),
      Promise.all(
        [1, 2, 3, 4, 5].map(async (n) => [n, await loadImage(`/assets/stars/stars_${n}.png`)])
      ),
      !anonymous && state.profile && state.profile.avatar
        ? loadImage(state.profile.avatar)
        : Promise.resolve(null),
    ]);
    const starImgMap = new Map(starEntries);

    const tierLayouts = state.tiers.map((tier) => {
      const count = tier.movieIds.length;
      const numLines = Math.max(1, Math.ceil(count / cols));
      const contentH = zonePad * 2 + numLines * cardH + (numLines - 1) * cardGap;
      const h = Math.max(minRowH, contentH);
      return { tier, h, numLines };
    });

    const boardStartY = padTop + headerH;
    let boardContentH = 0;
    tierLayouts.forEach((tl, idx) => {
      boardContentH += tl.h + (idx < tierLayouts.length - 1 ? rowGap : 0);
    });

    let totalH = boardStartY + boardContentH + rowGap;

    const poolCols = isCompact ? cols + 3 : cols + 2;
    const poolCardW = Math.floor((logicalW - padX * 2 - zonePad * 2 - (poolCols - 1) * cardGap) / poolCols);
    const poolCardH = Math.round(poolCardW * (isCompact ? 1.44 : 1.46));
    let poolH = 0;
    if (includePool && state.poolIds.length > 0) {
      const poolLines = Math.ceil(state.poolIds.length / poolCols);
      poolH = 54 + poolLines * poolCardH + (poolLines - 1) * cardGap + zonePad * 2;
      totalH += 14 + poolH;
    }

    const footerH = showSummary ? 56 : 12;
    totalH += footerH + padBottom;

    // Safeguard browser Canvas max area / height (especially iOS Safari 16.7M px cap for 500+ movie walls!)
    const isMobileBrowser = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '') || (window.innerWidth <= 768);
    const maxCanvasArea = isMobileBrowser ? 14500000 : 48000000;
    const maxCanvasDim = isMobileBrowser ? 14000 : 28000;
    let effectiveScale = scale;
    const areaScale = Math.sqrt(maxCanvasArea / Math.max(1, logicalW * totalH));
    const dimScale = maxCanvasDim / Math.max(1, logicalW, totalH);
    if (effectiveScale > areaScale || effectiveScale > dimScale) {
      effectiveScale = Math.max(0.75, Math.floor(Math.min(areaScale, dimScale) * 20) / 20);
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(logicalW * effectiveScale);
    canvas.height = Math.round(totalH * effectiveScale);
    const ctx = canvas.getContext('2d');
    ctx.scale(effectiveScale, effectiveScale);

    // 1. Background + Grand Looped Arrow Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, totalH);
    bgGrad.addColorStop(0, '#0d0f13');
    bgGrad.addColorStop(1, '#08090c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, logicalW, totalH);

    drawGrandLoopArrowBackdrop(ctx, logicalW, totalH);

    const glowLeft = ctx.createRadialGradient(logicalW * 0.22, 0, 10, logicalW * 0.22, 0, logicalW * 0.45);
    glowLeft.addColorStop(0, 'rgba(216, 255, 62, 0.08)');
    glowLeft.addColorStop(1, 'rgba(216, 255, 62, 0)');
    ctx.fillStyle = glowLeft;
    ctx.fillRect(0, 0, logicalW, 420);

    const glowRight = ctx.createRadialGradient(logicalW * 0.72, 0, 10, logicalW * 0.72, 0, logicalW * 0.42);
    glowRight.addColorStop(0, 'rgba(255, 59, 48, 0.085)');
    glowRight.addColorStop(1, 'rgba(255, 59, 48, 0)');
    ctx.fillStyle = glowRight;
    ctx.fillRect(0, 0, logicalW, 420);

    // 2. Header Top Row
    let curY = padTop;
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + 5, curY + 7, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ff3b30';
    ctx.shadowColor = 'rgba(255, 59, 48, 0.9)';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();

    const kickerLabel = anonymous
      ? `${ANON_NAME} · 豆瓣年度观察站`
      : (state.kickerText || '豆瓣观影 · 年度观察站');
    ctx.fillStyle = '#b7bfcf';
    ctx.font = `600 13px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(kickerLabel, padX + 18, curY + 7);

    const rankedTotal = state.tiers.reduce((acc, t) => acc + t.movieIds.length, 0);
    const chipLabel = anonymous
      ? `${ANON_NAME} · 已排 ${rankedTotal} 部`
      : (state.profile && !state.profile.isDemo
        ? `${state.profile.name} (@${state.profile.uid}) · 已排 ${rankedTotal} 部`
        : `已排 ${rankedTotal} 部 / 共 ${Object.keys(state.movies).length} 部`);

    ctx.font = `${anonymous ? '800' : '600'} 13px ${FONT_FAMILY}`;
    const chipTextW = ctx.measureText(chipLabel).width;
    const hasIcon = anonymous || Boolean(avatarImg);
    const chipW = chipTextW + (hasIcon ? 50 : 26);
    const chipX = logicalW - padX - chipW;
    const chipY = curY - 8;
    const chipH = 30;

    roundRectPath(ctx, chipX, chipY, chipW, chipH, 15);
    if (anonymous) {
      const anonGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
      anonGrad.addColorStop(0, 'rgba(216, 255, 62, 0.16)');
      anonGrad.addColorStop(1, 'rgba(247, 170, 52, 0.16)');
      ctx.fillStyle = anonGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 255, 62, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(chipX + 17, chipY + 15, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d8ff3e';
      ctx.fill();
      ctx.fillStyle = '#101215';
      ctx.font = `900 10px ${MONO_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('42', chipX + 17, chipY + 15.5);
      ctx.textAlign = 'left';

      ctx.font = `800 13px ${FONT_FAMILY}`;
      ctx.fillStyle = '#f5f8fc';
      ctx.fillText(chipLabel, chipX + 33, chipY + 15.5);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (avatarImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(chipX + 16, chipY + 15, 9.5, 0, Math.PI * 2);
        ctx.clip();
        drawCoverImage(ctx, avatarImg, chipX + 6.5, chipY + 5.5, 19, 19);
        ctx.restore();
      }
      ctx.fillStyle = '#d8e0ee';
      ctx.textBaseline = 'middle';
      ctx.fillText(chipLabel, chipX + (avatarImg ? 32 : 13), chipY + 15.5);
    }

    // 3. Layered Editorial Main Title
    const artCenterY = curY + 68;
    drawBackdropHangLaArt(ctx, padX + 4, artCenterY);

    let rawTitle = state.titlePrefix || '2026 年度电影锐评';
    if (anonymous) {
      rawTitle = sanitizeTextForAnon(rawTitle, state.profile);
    }

    ctx.save();
    ctx.font = `900 40px ${FONT_FAMILY}`;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(6, 8, 12, 0.96)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 2;
    ctx.fillText(rawTitle, padX + 12, curY + 78);
    ctx.restore();

    const tagline = state.heroTagline || '老老实实等官方报告，很枯燥吧？';
    ctx.save();
    ctx.font = `500 14px ${FONT_FAMILY}`;
    ctx.fillStyle = '#bac3d4';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(6, 8, 12, 0.92)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
    ctx.fillText(tagline, padX + 14, curY + 108);
    ctx.restore();

    function drawPosterCard(movie, x, y, w, h) {
      const img = imgMap.get(movie.id);
      ctx.save();
      roundRectPath(ctx, x, y, w, h, cardRadius);
      ctx.clip();

      drawCoverImage(ctx, img, x, y, w, h);

      if (showTitles) {
        const scrim = ctx.createLinearGradient(x, y + h * 0.45, x, y + h);
        scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
        scrim.addColorStop(0.55, 'rgba(0, 0, 0, 0.58)');
        scrim.addColorStop(1, 'rgba(0, 0, 0, 0.94)');
        ctx.fillStyle = scrim;
        ctx.fillRect(x, y + h * 0.45, w, h * 0.55);

        const fontSize = w >= 100 ? 12 : w >= 85 ? 11 : w >= 66 ? 10 : w >= 52 ? 8.5 : 7.5;
        ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const maxLines = w < 56 ? 1 : 2;
        const lines = wrapChineseLines(ctx, movie.title, w - 6, maxLines);
        const lineH = fontSize + 2.5;
        lines.forEach((line, idx) => {
          const ly = y + h - (w < 56 ? 3 : 6) - (lines.length - 1 - idx) * lineH;
          ctx.fillText(line, x + w / 2, ly);
        });
        ctx.textAlign = 'left';
      }

      if (showStars && movie.userRating > 0) {
        const starText = `★${movie.userRating}`;
        const compactStar = w < 64;
        ctx.font = `800 ${compactStar ? 8.5 : 10}px ${FONT_FAMILY}`;
        const sw = ctx.measureText(starText).width + (compactStar ? 6 : 10);
        const sh = compactStar ? 13 : 17;
        const sp = compactStar ? 3 : 5;
        roundRectPath(ctx, x + sp, y + sp, sw, sh, compactStar ? 3.5 : 5);
        ctx.fillStyle = 'rgba(10, 12, 16, 0.84)';
        ctx.fill();
        ctx.fillStyle = '#f7aa34';
        ctx.textBaseline = 'middle';
        ctx.fillText(starText, x + sp + (compactStar ? 3 : 5), y + sp + sh / 2 + 0.5);
      }

      ctx.restore();

      roundRectPath(ctx, x, y, w, h, cardRadius);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = isCompact ? 0.75 : 1;
      ctx.stroke();
    }

    // 4. Continuous Pale-Gray Vertical Backing Strip behind the 5 Tier Badges
    roundRectPath(ctx, padX - 6, boardStartY - 7, badgeW + 12, boardContentH + 14, 19);
    const spineGrad = ctx.createLinearGradient(0, boardStartY, 0, boardStartY + boardContentH);
    spineGrad.addColorStop(0, 'rgba(214, 222, 236, 0.22)');
    spineGrad.addColorStop(0.5, 'rgba(196, 206, 222, 0.14)');
    spineGrad.addColorStop(1, 'rgba(214, 222, 236, 0.2)');
    ctx.fillStyle = spineGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 5. Draw Redesigned Triangular Tier Rows
    curY = boardStartY;
    tierLayouts.forEach(({ tier, h }, index) => {
      const badgeX = padX;
      const zoneX = padX + badgeW + badgeGap;
      const isLight = Boolean(tier.lightText);
      const textColor = isLight ? '#ffffff' : '#111316';
      const starCount = typeof tier.stars === 'number' ? tier.stars : Math.max(1, 5 - index);

      // Left Colored Tier Block
      ctx.save();
      roundRectPath(ctx, badgeX, curY, badgeW, h, 14);
      ctx.fillStyle = tier.color || '#d8ff3e';
      ctx.fill();
      ctx.clip();

      // Corner 3 (Bottom-Right): Exact Extracted Star Cluster PNG Watermark
      const clampedStars = Math.max(1, Math.min(5, starCount));
      drawExtractedStarsWatermark(
        ctx,
        starImgMap.get(clampedStars),
        badgeX + badgeW,
        curY + h,
        isLight ? '#ffffff' : '#111316',
        isLight ? 0.28 : 0.22,
        isCompact ? 0.132 : 0.158
      );

      // Corner 1 (Top-Right): Count Pill
      const cntText = `${tier.movieIds.length} 部`;
      ctx.font = `800 11.5px ${FONT_FAMILY}`;
      const cw = ctx.measureText(cntText).width + 18;
      roundRectPath(ctx, badgeX + badgeW - cw - 11, curY + 10, cw, 22, 11);
      ctx.fillStyle = isLight ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.14)';
      ctx.fill();
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cntText, badgeX + badgeW - cw / 2 - 11, curY + 21.5);
      ctx.textAlign = 'left';

      // Corner 2 (Middle-Left): Vertically Centered Enlarged Title + Subtitle
      const midY = curY + h / 2 - 4;
      ctx.fillStyle = textColor;
      ctx.font = `900 ${isCompact ? 27 : 32}px ${FONT_FAMILY}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(tier.label, badgeX + 14, midY + 4);

      if (tier.subtitle) {
        ctx.font = `700 ${isCompact ? 12 : 13.5}px ${FONT_FAMILY}`;
        ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(17, 19, 22, 0.78)';
        ctx.fillText(tier.subtitle, badgeX + 14, midY + 24);
      }

      ctx.restore();

      // Right Dropzone
      roundRectPath(ctx, zoneX, curY, dropZoneW, h, 14);
      ctx.fillStyle = 'rgba(19, 21, 26, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (tier.movieIds.length === 0) {
        ctx.font = `500 13.5px ${FONT_FAMILY}`;
        ctx.fillStyle = '#4e5563';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('本档虚位以待', zoneX + dropZoneW - 22, curY + h / 2);
        ctx.textAlign = 'left';
      } else {
        tier.movieIds.forEach((id, i) => {
          const movie = state.movies[id];
          if (!movie) return;
          const col = i % cols;
          const row = Math.floor(i / cols);
          const cx = zoneX + zonePad + col * (cardW + cardGap);
          const cy = curY + zonePad + row * (cardH + cardGap);
          drawPosterCard(movie, cx, cy, cardW, cardH);
        });
      }

      curY += h + rowGap;
    });

    // 6. Optional Pool
    if (includePool && state.poolIds.length > 0) {
      curY += 10;
      const poolW = logicalW - padX * 2;
      ctx.save();
      roundRectPath(ctx, padX, curY, poolW, poolH, 16);
      ctx.fillStyle = '#121418';
      ctx.fill();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(216, 255, 62, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.font = `800 16px ${FONT_FAMILY}`;
      ctx.fillStyle = '#d8ff3e';
      ctx.textBaseline = 'top';
      ctx.fillText('备选池', padX + 16, curY + 15);

      ctx.font = `600 13px ${FONT_FAMILY}`;
      ctx.fillStyle = '#8b93a4';
      ctx.fillText(`${state.poolIds.length} 部待排`, padX + 76, curY + 17);

      state.poolIds.forEach((id, i) => {
        const movie = state.movies[id];
        if (!movie) return;
        const col = i % poolCols;
        const row = Math.floor(i / poolCols);
        const cx = padX + zonePad + col * (poolCardW + cardGap);
        const cy = curY + 48 + row * (poolCardH + cardGap);
        drawPosterCard(movie, cx, cy, poolCardW, poolCardH);
      });

      curY += poolH + 14;
    }

    // 7. Footer Summary Bar
    if (showSummary) {
      curY += 8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, curY);
      ctx.lineTo(logicalW - padX, curY);
      ctx.stroke();

      const sumY = curY + 26;
      let sx = padX;
      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.textBaseline = 'middle';

      state.tiers.forEach((t) => {
        ctx.beginPath();
        ctx.arc(sx + 5, sumY, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = t.color;
        ctx.fill();
        const label = `${t.label} ${t.movieIds.length}`;
        ctx.fillStyle = '#b4bccd';
        ctx.fillText(label, sx + 14, sumY + 0.5);
        sx += ctx.measureText(label).width + 30;
      });

      const dateStr = new Date().toISOString().slice(0, 10);
      const rightFooter = anonymous
        ? `${ANON_NAME} · ${dateStr}`
        : `豆瓣观影段位生成器 · ${dateStr}`;
      ctx.font = `500 12px ${FONT_FAMILY}`;
      ctx.fillStyle = '#687082';
      ctx.textAlign = 'right';
      ctx.fillText(rightFooter, logicalW - padX, sumY + 0.5);
      ctx.textAlign = 'left';
    }

    return {
      canvas,
      width: canvas.width,
      height: canvas.height,
      logicalW,
      logicalH: totalH,
      effectiveScale,
    };
  }

  // =========================================================================
  // 3-STAGE ADAPTIVE IMAGE COMPRESSION ENGINE
  // Guarantees crisp visuals while staying safely below WeChat/mobile file caps
  // =========================================================================
  const EXPORT_PRESETS = {
    share: {
      key: 'share',
      label: '微信直发 JPG',
      mime: 'image/jpeg',
      ext: 'jpg',
      targetBytes: Math.round(2.8 * 1024 * 1024), // 2.8 MB safe cap for WeChat/QQ/Moments inline photo
      maxDim: 6800,
      maxPixels: 9500000,
      maxQuality: 0.90,
      minQuality: 0.72,
    },
    lite: {
      key: 'lite',
      label: '超轻快发 JPG',
      mime: 'image/jpeg',
      ext: 'jpg',
      targetBytes: Math.round(1.25 * 1024 * 1024), // 1.25 MB ultra-fast mobile sharing
      maxDim: 5200,
      maxPixels: 5400000,
      maxQuality: 0.86,
      minQuality: 0.68,
    },
    lossless: {
      key: 'lossless',
      label: '原画无损 PNG',
      mime: 'image/png',
      ext: 'png',
      targetBytes: Infinity,
      maxDim: Infinity,
      maxPixels: Infinity,
      maxQuality: 1,
      minQuality: 1,
    },
  };

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('浏览器图片编码失败'));
          },
          mime,
          mime === 'image/png' ? undefined : quality
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('图片预览读取失败'));
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Multi-step high-quality downscaler: steps down by at most 0.62x per pass
   * to avoid aliasing/blur when shrinking large poster walls, and paints an
   * opaque dark matte underneath so JPEG never picks up edge alpha fringes.
   */
  function downscaleCanvasSmooth(srcCanvas, targetW, targetH, fillBg = '#08090c') {
    const w = Math.max(1, Math.round(targetW));
    const h = Math.max(1, Math.round(targetH));
    if (srcCanvas.width === w && srcCanvas.height === h && !fillBg) {
      return srcCanvas;
    }

    let cur = srcCanvas;
    while (cur.width * 0.62 > w && cur.height * 0.62 > h) {
      const nextW = Math.max(w, Math.round(cur.width * 0.62));
      const nextH = Math.max(h, Math.round(cur.height * 0.62));
      const step = document.createElement('canvas');
      step.width = nextW;
      step.height = nextH;
      const sctx = step.getContext('2d');
      if (fillBg) {
        sctx.fillStyle = fillBg;
        sctx.fillRect(0, 0, nextW, nextH);
      }
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(cur, 0, 0, nextW, nextH);
      cur = step;
    }

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d');
    if (fillBg) {
      octx.fillStyle = fillBg;
      octx.fillRect(0, 0, w, h);
    }
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(cur, 0, 0, w, h);
    return out;
  }

  async function searchBestJpegUnderBudget(canvas, targetBytes, minQ, maxQ) {
    // Fast path: try top visual quality first (most boards <= 80 movies succeed in 1 pass!)
    const highBlob = await canvasToBlob(canvas, 'image/jpeg', maxQ);
    if (highBlob.size <= targetBytes) {
      return { blob: highBlob, quality: maxQ, fits: true };
    }

    // Check quality floor before binary search to avoid wasted iterations
    const lowBlob = await canvasToBlob(canvas, 'image/jpeg', minQ);
    if (lowBlob.size > targetBytes) {
      return { blob: lowBlob, quality: minQ, fits: false };
    }

    // 5-iteration binary search for highest sharp quality fitting under targetBytes
    let lo = minQ;
    let hi = maxQ;
    let bestBlob = lowBlob;
    let bestQ = minQ;

    for (let iter = 0; iter < 5; iter++) {
      const mid = Math.round(((lo + hi) / 2) * 100) / 100;
      if (mid <= lo || mid >= hi) break;
      const midBlob = await canvasToBlob(canvas, 'image/jpeg', mid);
      if (midBlob.size <= targetBytes) {
        bestBlob = midBlob;
        bestQ = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    return { blob: bestBlob, quality: bestQ, fits: true };
  }

  async function encodeOptimizedImage(sourceCanvas, presetKey = 'share') {
    const preset = EXPORT_PRESETS[presetKey] || EXPORT_PRESETS.share;

    // Lossless PNG mode: preserve full original canvas untouched
    if (preset.mime === 'image/png') {
      const blob = await canvasToBlob(sourceCanvas, 'image/png');
      return {
        blob,
        canvas: sourceCanvas,
        width: sourceCanvas.width,
        height: sourceCanvas.height,
        size: blob.size,
        mime: 'image/png',
        ext: 'png',
        quality: 1,
        presetKey: preset.key,
        presetLabel: preset.label,
        downscaled: false,
        chatSafe: blob.size <= 4.8 * 1024 * 1024 && Math.max(sourceCanvas.width, sourceCanvas.height) <= 8000,
      };
    }

    // Stage 1: Dimension & pixel-budget guard (keeps WeChat from rejecting ultra-tall canvases)
    let workCanvas = sourceCanvas;
    let downscaled = false;
    const srcW = sourceCanvas.width;
    const srcH = sourceCanvas.height;
    const dimRatio = Math.min(1, preset.maxDim / Math.max(1, srcW, srcH));
    const pxRatio = Math.min(1, Math.sqrt(preset.maxPixels / Math.max(1, srcW * srcH)));
    const initialRatio = Math.min(dimRatio, pxRatio);

    if (initialRatio < 0.98) {
      const w = Math.max(720, Math.round(srcW * initialRatio));
      const h = Math.max(400, Math.round(srcH * initialRatio));
      workCanvas = downscaleCanvasSmooth(sourceCanvas, w, h, '#08090c');
      downscaled = true;
    }

    // Stage 2: Binary search JPEG quality at current resolution
    let attempt = await searchBestJpegUnderBudget(
      workCanvas,
      preset.targetBytes,
      preset.minQuality,
      preset.maxQuality
    );

    // Stage 3: Smart proportional downscale fallback (for huge 250-500+ movie poster walls)
    let pass = 0;
    while (!attempt.fits && pass < 2 && workCanvas.width > 920) {
      pass++;
      const sizeRatio = Math.sqrt(preset.targetBytes / Math.max(1, attempt.blob.size)) * 0.92;
      const clampedScale = Math.max(0.56, Math.min(0.90, sizeRatio));
      const nextW = Math.max(920, Math.round(workCanvas.width * clampedScale));
      const nextH = Math.max(480, Math.round(workCanvas.height * (nextW / workCanvas.width)));
      if (nextW >= workCanvas.width - 16) break;

      workCanvas = downscaleCanvasSmooth(workCanvas, nextW, nextH, '#08090c');
      downscaled = true;
      attempt = await searchBestJpegUnderBudget(
        workCanvas,
        preset.targetBytes,
        Math.min(preset.minQuality, 0.70),
        Math.min(preset.maxQuality, 0.88)
      );
    }

    // Final safety squeeze only if still somehow over hard 4.5 MB ceiling
    const hardCap = 4.5 * 1024 * 1024;
    if (attempt.blob.size > hardCap) {
      const squeezeBlob = await canvasToBlob(workCanvas, 'image/jpeg', 0.64);
      if (squeezeBlob.size < attempt.blob.size) {
        attempt = { blob: squeezeBlob, quality: 0.64, fits: squeezeBlob.size <= hardCap };
      }
    }

    return {
      blob: attempt.blob,
      canvas: workCanvas,
      width: workCanvas.width,
      height: workCanvas.height,
      size: attempt.blob.size,
      mime: 'image/jpeg',
      ext: 'jpg',
      quality: attempt.quality,
      presetKey: preset.key,
      presetLabel: preset.label,
      downscaled,
      chatSafe: attempt.blob.size <= 4.5 * 1024 * 1024 && Math.max(workCanvas.width, workCanvas.height) <= 8000,
    };
  }

  global.TierExporter = {
    renderTierListCanvas,
    encodeOptimizedImage,
    blobToDataUrl,
    formatFileSize,
    EXPORT_PRESETS,
  };
})(window);
