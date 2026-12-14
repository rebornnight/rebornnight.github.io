// Original homepage typography and noise field, optimized for native-DPR pixel-crisp rendering.
export function createOriginalHeroField(fluidHero: HTMLElement, fluidCanvas: HTMLCanvasElement, _identityName: HTMLElement) {
    // —— simplex noise 3D（Gustavson 经典实现，公有领域）——
    const grad3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
    const permBase = [151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180];
    const perm = new Int32Array(512);
    const permMod12 = new Int32Array(512);
    for (let i = 0; i < 512; i += 1) {
      perm[i] = permBase[i & 255];
      permMod12[i] = perm[i] % 12;
    }
    const F3 = 1 / 3;
    const G3 = 1 / 6;

    const noise3 = (xin: number, yin: number, zin: number) => {
      let n0 = 0;
      let n1 = 0;
      let n2 = 0;
      let n3 = 0;
      const s = (xin + yin + zin) * F3;
      const sx = xin + s;
      const sy = yin + s;
      const sz = zin + s;
      const i = sx >= 0 ? sx | 0 : (sx | 0) - 1;
      const j = sy >= 0 ? sy | 0 : (sy | 0) - 1;
      const k = sz >= 0 ? sz | 0 : (sz | 0) - 1;
      const t = (i + j + k) * G3;
      const x0 = xin - (i - t);
      const y0 = yin - (j - t);
      const z0 = zin - (k - t);
      let i1: number; let j1: number; let k1: number;
      let i2: number; let j2: number; let k2: number;
      if (x0 >= y0) {
        if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
        else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
        else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
      } else {
        if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
        else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
        else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      }
      const x1 = x0 - i1 + G3;
      const y1 = y0 - j1 + G3;
      const z1 = z0 - k1 + G3;
      const x2 = x0 - i2 + 2 * G3;
      const y2 = y0 - j2 + 2 * G3;
      const z2 = z0 - k2 + 2 * G3;
      const x3 = x0 - 1 + 3 * G3;
      const y3 = y0 - 1 + 3 * G3;
      const z3 = z0 - 1 + 3 * G3;
      const ii = i & 255;
      const jj = j & 255;
      const kk = k & 255;
      const gi0 = permMod12[ii + perm[jj + perm[kk]]];
      const gi1 = permMod12[ii + i1 + perm[jj + j1 + perm[kk + k1]]];
      const gi2 = permMod12[ii + i2 + perm[jj + j2 + perm[kk + k2]]];
      const gi3 = permMod12[ii + 1 + perm[jj + 1 + perm[kk + 1]]];
      let t0 = .6 - x0 * x0 - y0 * y0 - z0 * z0;
      if (t0 > 0) { t0 *= t0; n0 = t0 * t0 * (grad3[gi0][0] * x0 + grad3[gi0][1] * y0 + grad3[gi0][2] * z0); }
      let t1 = .6 - x1 * x1 - y1 * y1 - z1 * z1;
      if (t1 > 0) { t1 *= t1; n1 = t1 * t1 * (grad3[gi1][0] * x1 + grad3[gi1][1] * y1 + grad3[gi1][2] * z1); }
      let t2 = .6 - x2 * x2 - y2 * y2 - z2 * z2;
      if (t2 > 0) { t2 *= t2; n2 = t2 * t2 * (grad3[gi2][0] * x2 + grad3[gi2][1] * y2 + grad3[gi2][2] * z2); }
      let t3 = .6 - x3 * x3 - y3 * y3 - z3 * z3;
      if (t3 > 0) { t3 *= t3; n3 = t3 * t3 * (grad3[gi3][0] * x3 + grad3[gi3][1] * y3 + grad3[gi3][2] * z3); }
      return 32 * (n0 + n1 + n2 + n3);
    };

    // —— 跳动文字场（参考 2xA Studio 首页）——
    const FLUID_TEXT = "proof motion signal build system ".repeat(8);

    const fluidCtx = fluidCanvas.getContext("2d");
    const overprint = fluidHero.querySelector<HTMLCanvasElement>("[data-field-overprint]");
    const overprintCtx = overprint?.getContext("2d");
    const foregroundWords = [...fluidHero.querySelectorAll<HTMLElement>(".hero-word")];
    const OVERPRINT_DENSITY = .16;
    const OVERPRINT_OPACITY = .28;
    const STEP = 4;             // 采样半径（格）
    const FREQ = .012;          // 噪声空间频率（每格）
    const TIME_SCALE = 2.0e-4;  // 噪声时间流速，保证流畅的波纹跳动感
    const COLOR_FIELD = "#c4c4c4";
    const COLOR_WORD = "#0d0d0d";

    let viewWidth = 0;
    let viewHeight = 0;
    let canvasWpx = 0;
    let canvasHpx = 0;
    let dpr = 1;
    let cellWpx = 1;
    let cellHpx = 1;
    let atlasCellWpx = 1;
    let gridCols = 0;
    let gridRows = 0;
    let gridIdx = new Int16Array(0);
    let paraCells = new Uint8Array(0);
    let wordCellList = new Int32Array(0); // [col, row, flat, ...]
    let paraCellList = new Int32Array(0); // [col, row, flat, ...]
    let atlasField: HTMLCanvasElement | null = null;
    let atlasWord: HTMLCanvasElement | null = null;
    let atlasOffsets = new Int32Array(0);
    let charToIndex = new Map<string, number>();
    let overprintHidden = false;
    let overprintCount = -1;
    let lastPaintAt = -Infinity;
    let paintedStatic = false;
    let wordBoxesPx: { r0: number; r1: number; c0: number; c1: number; left: number; right: number; top: number; bottom: number }[] = [];

    // Build a 1:1 physical-pixel glyph atlas so every drawImage call is an exact
    // unscaled integer blit with zero subpixel blurring on 2x/3x Retina screens.
    const buildAtlas = (fontPx: number, color: string, bold: boolean) => {
      const atlas = document.createElement("canvas");
      atlas.width = Math.max(1, charToIndex.size * atlasCellWpx);
      atlas.height = Math.max(1, cellHpx);
      const atlasCtx = atlas.getContext("2d");
      if (!atlasCtx) return null;
      atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
      atlasCtx.font = `${bold ? 700 : 400} ${fontPx}px "Space Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      atlasCtx.fillStyle = color;
      atlasCtx.textAlign = "center";
      atlasCtx.textBaseline = "middle";
      if (bold) {
        atlasCtx.strokeStyle = color;
        atlasCtx.lineWidth = Math.max(0.6, dpr * 0.38);
        atlasCtx.lineJoin = "round";
      }
      const cy = Math.round(cellHpx * 0.52);
      charToIndex.forEach((index, char) => {
        const cx = Math.round(index * atlasCellWpx + atlasCellWpx * 0.5);
        if (bold) atlasCtx.strokeText(char, cx, cy);
        atlasCtx.fillText(char, cx, cy);
      });
      return atlas;
    };

    const setupField = () => {
      if (!fluidCtx) return;
      viewWidth = fluidHero.clientWidth;
      viewHeight = fluidHero.clientHeight;
      if (viewWidth < 2 || viewHeight < 2) return;

      const isCompact = viewWidth < 700;
      // Use native DPR up to 3x on phones so small monospace glyphs stay razor sharp.
      dpr = Math.min(window.devicePixelRatio || 1, isCompact ? 3 : 2);
      const fontSizeCss = isCompact ? 9.5 : 13;
      const fontPx = Math.max(10, Math.round(fontSizeCss * dpr));

      canvasWpx = Math.round(viewWidth * dpr);
      canvasHpx = Math.round(viewHeight * dpr);
      fluidCanvas.width = canvasWpx;
      fluidCanvas.height = canvasHpx;
      fluidCtx.setTransform(1, 0, 0, 1, 0, 0);
      fluidCtx.imageSmoothingEnabled = false;

      if (overprint && overprintCtx) {
        if (isCompact) {
          overprint.style.display = "none";
          overprintHidden = true;
        } else {
          overprint.style.display = "";
          overprintHidden = false;
          overprint.width = canvasWpx;
          overprint.height = canvasHpx;
          overprintCtx.setTransform(1, 0, 0, 1, 0, 0);
          overprintCtx.imageSmoothingEnabled = false;
        }
      }

      fluidCtx.font = `400 ${fontPx}px "Space Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      cellWpx = Math.max(4, Math.round(fluidCtx.measureText("M").width));
      cellHpx = Math.max(6, Math.round(fontPx * (isCompact ? 1.28 : 1.44)));
      atlasCellWpx = cellWpx + Math.max(2, Math.round(dpr * 2));
      gridCols = Math.ceil(canvasWpx / cellWpx) + 1;
      gridRows = Math.ceil(canvasHpx / cellHpx) + 1;

      // 掩码：移动端/窄屏排成两行大号大写 "REBORN" / "NIGHT"，桌面端单行 "REBORNNIGHT"，
      // 确保每个字母在字符网格里有足够笔画厚度与高度，一眼清晰可辨。
      const mask = document.createElement("canvas");
      mask.width = viewWidth;
      mask.height = viewHeight;
      const maskCtx = mask.getContext("2d", { willReadFrequently: true });
      if (!maskCtx) return;

      const maskLines = viewWidth < 960 ? ["REBORN", "NIGHT"] : ["REBORNNIGHT"];
      const LETTER_GAP = .045;
      maskCtx.font = `800 100px Poppins, sans-serif`;
      const lineMetrics = maskLines.map((line) => {
        const letters = [...line];
        const widths = letters.map((letter) => maskCtx.measureText(letter).width);
        const unit = widths.reduce((sum, w) => sum + w, 0) + LETTER_GAP * 100 * (letters.length - 1);
        return { letters, widths, unit };
      });
      const maxUnit = Math.max(...lineMetrics.map((m) => m.unit));
      const maskSize = maskLines.length > 1
        ? Math.min((viewWidth * .92) / maxUnit * 100, viewHeight * .21)
        : Math.min((viewWidth * .94) / maxUnit * 100, viewHeight * .52);

      maskCtx.font = `800 ${maskSize}px Poppins, sans-serif`;
      maskCtx.textAlign = "left";
      maskCtx.textBaseline = "middle";
      maskCtx.fillStyle = "#000";

      const jitters = maskLines.length > 1
        ? [-.02, .05, -.01, .04, -.02, .03]
        : [-.02, .11, 0, .08, -.03];
      const tilts = [-1.6, 1.3, -1.1, 1.5, -1.3, 1.1];
      const linePitch = maskSize * 1.12;
      const baseCenterY = maskLines.length > 1 ? viewHeight * .45 : viewHeight * .5;
      const firstLineY = baseCenterY - ((maskLines.length - 1) * linePitch) / 2;

      lineMetrics.forEach((metric, lineIdx) => {
        const totalWidth = metric.unit * maskSize / 100;
        let cursorX = (viewWidth - totalWidth) / 2;
        const lineY = firstLineY + lineIdx * linePitch;
        metric.letters.forEach((letter, index) => {
          const letterWidth = metric.widths[index] * maskSize / 100;
          const jitter = jitters[(index + lineIdx * 2) % jitters.length];
          const tilt = tilts[(index + lineIdx * 2) % tilts.length];
          maskCtx.save();
          maskCtx.translate(cursorX + letterWidth / 2, lineY + jitter * maskSize);
          maskCtx.rotate(tilt * Math.PI / 180);
          maskCtx.fillText(letter, -letterWidth / 2, 0);
          maskCtx.restore();
          cursorX += letterWidth + LETTER_GAP * maskSize;
        });
      });
      const maskData = maskCtx.getImageData(0, 0, viewWidth, viewHeight).data;

      const totalCells = gridRows * gridCols;
      const wordCells = new Uint8Array(totalCells);
      const cellWcss = cellWpx / dpr;
      const cellHcss = cellHpx / dpr;

      for (let row = 0; row < gridRows; row += 1) {
        const maskRow = Math.round((row + .5) * cellHcss);
        if (maskRow < 0 || maskRow >= viewHeight) continue;
        const rowOffset = maskRow * viewWidth;
        const flatOffset = row * gridCols;
        for (let col = 0; col < gridCols; col += 1) {
          const maskCol = Math.round((col + .5) * cellWcss);
          if (maskCol >= 0 && maskCol < viewWidth && maskData[(rowOffset + maskCol) * 4 + 3] > 95) {
            wordCells[flatOffset + col] = 1;
          }
        }
      }

      // Add a 1-cell breathing halo around the brand letters so light gray paragraph
      // glyphs never crowd or blur the silhouette edge of REBORN / NIGHT.
      const haloCells = new Uint8Array(totalCells);
      for (let row = 0; row < gridRows; row += 1) {
        const flatRow = row * gridCols;
        for (let col = 0; col < gridCols; col += 1) {
          if (wordCells[flatRow + col] === 0) continue;
          const r0 = Math.max(0, row - 1);
          const r1 = Math.min(gridRows - 1, row + 1);
          const c0 = Math.max(0, col - 1);
          const c1 = Math.min(gridCols - 1, col + 1);
          for (let r = r0; r <= r1; r += 1) {
            const o = r * gridCols;
            for (let c = c0; c <= c1; c += 1) haloCells[o + c] = 1;
          }
        }
      }

      // 段落块：主体之外的小字排成参差段落，保留自然留白
      const paraCols = isCompact
        ? [[.03, .47], [.53, .97]]
        : [[.005, .235], [.265, .495], [.525, .755], [.785, .995]];
      const paraBands = isCompact
        ? [[[.08, .28], [.34, .58], [.65, .94]], [[.08, .31], [.37, .61], [.68, .92]]]
        : [[[.15, .42], [.48, .97]], [[.15, .38], [.44, .62], [.68, .95]], [[.15, .40], [.46, .66], [.72, .93]], [[.15, .36], [.42, .70], [.76, .94]]];
      paraCells = new Uint8Array(totalCells);
      paraCols.forEach((range, colIndex) => {
        const colStart = Math.floor(range[0] * gridCols);
        const colEnd = Math.floor(range[1] * gridCols);
        paraBands[colIndex].forEach((band) => {
          const rowStart = Math.floor(band[0] * gridRows);
          const rowEnd = Math.floor(band[1] * gridRows);
          for (let row = rowStart; row <= rowEnd; row += 1) {
            const trim = Math.floor(Math.random() * 8);
            for (let col = colStart; col <= colEnd - trim; col += 1) {
              const flat = row * gridCols + col;
              if (haloCells[flat] === 0) paraCells[flat] = 1;
            }
          }
        });
      });

      // 整格填满宣言文本，并直接存为整数图集索引
      charToIndex = new Map();
      gridIdx = new Int16Array(totalCells);
      let textPointer = 0;
      const textLen = FLUID_TEXT.length;
      for (let i = 0; i < totalCells; i += 1) {
        const ch = FLUID_TEXT[textPointer % textLen];
        textPointer += 1;
        if (ch === " ") {
          gridIdx[i] = -1;
        } else {
          let idx = charToIndex.get(ch);
          if (idx === undefined) {
            idx = charToIndex.size;
            charToIndex.set(ch, idx);
          }
          gridIdx[i] = idx;
        }
      }

      // Build compact active cell lists so each frame only visits visible glyphs.
      let wordCount = 0;
      let paraCount = 0;
      for (let i = 0; i < totalCells; i += 1) {
        if (wordCells[i] === 1) wordCount++;
        else if (paraCells[i] === 1) paraCount++;
      }
      wordCellList = new Int32Array(wordCount * 3);
      paraCellList = new Int32Array(paraCount * 3);
      let wi = 0;
      let pi = 0;
      for (let row = 0; row < gridRows; row += 1) {
        const flatRow = row * gridCols;
        for (let col = 0; col < gridCols; col += 1) {
          const flat = flatRow + col;
          if (wordCells[flat] === 1) {
            wordCellList[wi++] = col;
            wordCellList[wi++] = row;
            wordCellList[wi++] = flat;
          } else if (paraCells[flat] === 1) {
            paraCellList[pi++] = col;
            paraCellList[pi++] = row;
            paraCellList[pi++] = flat;
          }
        }
      }

      atlasOffsets = new Int32Array(charToIndex.size);
      for (let i = 0; i < atlasOffsets.length; i += 1) {
        atlasOffsets[i] = i * atlasCellWpx;
      }
      atlasField = buildAtlas(fontPx, COLOR_FIELD, false);
      atlasWord = buildAtlas(fontPx, COLOR_WORD, true);
      lastPaintAt = -Infinity;
      paintedStatic = false;

      wordBoxesPx = [];
      if (!isCompact) {
        const origin = fluidHero.getBoundingClientRect();
        for (let i = 0; i < foregroundWords.length; i += 1) {
          const rect = foregroundWords[i].getBoundingClientRect();
          const left = (rect.left - origin.left) * dpr;
          const right = (rect.right - origin.left) * dpr;
          const top = (rect.top - origin.top) * dpr;
          const bottom = (rect.bottom - origin.top) * dpr;
          wordBoxesPx.push({
            left, right, top, bottom,
            r0: Math.max(0, Math.floor(top / cellHpx)),
            r1: Math.min(gridRows - 1, Math.ceil(bottom / cellHpx)),
            c0: Math.max(0, Math.floor(left / cellWpx)),
            c1: Math.min(gridCols - 1, Math.ceil(right / cellWpx))
          });
        }
      }
    };

    const draw = (now: number, _exit: number, reduced: boolean, freezeNoise = false) => {
      if (!fluidCtx || !atlasField || !atlasWord) return;
      if (reduced && paintedStatic) return;
      if (freezeNoise && paintedStatic) return;

      const isCompact = viewWidth < 700;
      const interval = isCompact ? 32 : 16; // Smooth 30fps on mobile, 60fps on desktop
      if (paintedStatic && now - lastPaintAt < interval) return;
      lastPaintAt = now;
      paintedStatic = true;

      const time = reduced ? 0 : now * TIME_SCALE;
      const wordTime = time * .45;
      const offsetPadX = Math.floor((atlasCellWpx - cellWpx) * 0.5);

      fluidCtx.clearRect(0, 0, canvasWpx, canvasHpx);

      // 1. Background flowing paragraph characters (1:1 integer pixel blits)
      for (let i = 0; i < paraCellList.length; i += 3) {
        const col = paraCellList[i];
        const row = paraCellList[i + 1];
        const angle = Math.PI * 2 * noise3(col * FREQ, row * FREQ, time);
        const srcCol = Math.min(gridCols - 1, Math.max(0, col + Math.round(Math.cos(angle) * STEP)));
        const srcRow = Math.min(gridRows - 1, Math.max(0, row + Math.round(Math.sin(angle) * STEP)));
        const srcFlat = srcRow * gridCols + srcCol;
        if (paraCells[srcFlat] === 0) continue;
        const atlasIndex = gridIdx[srcFlat];
        if (atlasIndex < 0) continue;
        fluidCtx.drawImage(
          atlasField,
          atlasOffsets[atlasIndex], 0, atlasCellWpx, cellHpx,
          col * cellWpx - offsetPadX, row * cellHpx, atlasCellWpx, cellHpx
        );
      }

      // 2. Bold high-contrast REBORN / NIGHT silhouette characters
      for (let i = 0; i < wordCellList.length; i += 3) {
        const col = wordCellList[i];
        const row = wordCellList[i + 1];
        const flat = wordCellList[i + 2];
        const angle = Math.PI * 2 * noise3(col * FREQ, row * FREQ, wordTime);
        const srcCol = Math.min(gridCols - 1, Math.max(0, col + Math.round(Math.cos(angle))));
        const srcRow = Math.min(gridRows - 1, Math.max(0, row + Math.round(Math.sin(angle))));
        let atlasIndex = gridIdx[srcRow * gridCols + srcCol];
        if (atlasIndex < 0) atlasIndex = gridIdx[flat];
        if (atlasIndex < 0) continue;
        fluidCtx.drawImage(
          atlasWord,
          atlasOffsets[atlasIndex], 0, atlasCellWpx, cellHpx,
          col * cellWpx - offsetPadX, row * cellHpx, atlasCellWpx, cellHpx
        );
      }

      // 3. Desktop-only subtle overprint across the 5 foreground display words
      if (overprint && overprintCtx && !overprintHidden && !reduced && wordBoxesPx.length > 0) {
        overprintCtx.clearRect(0, 0, canvasWpx, canvasHpx);
        overprintCtx.globalAlpha = OVERPRINT_OPACITY;
        let overprinted = 0;
        for (let w = 0; w < wordBoxesPx.length; w += 1) {
          const box = wordBoxesPx[w];
          for (let row = box.r0; row <= box.r1; row += 1) {
            const baseY = row * cellHpx;
            const y = baseY + cellHpx * .5;
            if (y < box.top || y > box.bottom) continue;
            const flatRow = row * gridCols;
            for (let col = box.c0; col <= box.c1; col += 1) {
              if (((col * 73 + row * 139) % 100) * .01 >= OVERPRINT_DENSITY) continue;
              const x = col * cellWpx;
              if (x < box.left || x + cellWpx > box.right) continue;
              const flat = flatRow + col;
              const atlasIndex = gridIdx[flat];
              if (atlasIndex < 0) continue;
              overprintCtx.drawImage(
                atlasField,
                atlasOffsets[atlasIndex], 0, atlasCellWpx, cellHpx,
                x - offsetPadX, baseY, atlasCellWpx, cellHpx
              );
              overprinted++;
            }
          }
        }
        overprintCtx.globalAlpha = 1;
        if (overprinted !== overprintCount) {
          overprintCount = overprinted;
          overprint.dataset.visibleCharacters = String(overprinted);
        }
      }
    };


return {resize: setupField, draw};
}
