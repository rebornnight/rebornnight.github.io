import { createNoise3D } from "simplex-noise";
import { FLUID_TEXT, MASK_WORD } from "../config/site";

export interface OriginalHeroFieldController {
  measure(): void;
  draw(now: number, exit: number, reduced: boolean): void;
}

export function createOriginalHeroField(fluidHero: HTMLElement, fluidCanvas: HTMLCanvasElement): OriginalHeroFieldController {
    const fluidCtx = fluidCanvas.getContext("2d", { alpha: true });
    const overprint = fluidHero.querySelector<HTMLElement>("[data-field-overprint]");
    const overprintCtx = overprint instanceof HTMLCanvasElement ? overprint.getContext("2d", { alpha: true }) : null;
    const foregroundWords = Array.from(fluidHero.querySelectorAll<HTMLElement>(".hero-word"));
    const brand = document.querySelector<HTMLElement>(".brand");
    const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

    // 字符噪声场：在首屏铺满跳动小字，保留留白与品牌字形轮廓；
    // 随滚动缩放飞行至左上角品牌位，与大字图层交接
    const noise3 = createNoise3D();
    const STEP = 4;           // 采样半径（格）
    const FREQ = .01;         // 噪声空间频率（每格），与 2xa 一致
    const TIME_SCALE = 1e-4;  // 噪声时间流速，与 2xa 一致
    const COLOR_FIELD = "#bdbdbd";  // Slightly darker than the designer’s #cbcbcb field.
    const COLOR_WORD = "#1a1a1a";   // "Ansyn" 轮廓内（深，近黑但仍是跳动的字）

    let viewWidth = 0;
    let viewHeight = 0;
    let dpr = 1;
    let cellWidth = 0;
    let cellHeight = 0;
    let gridCols = 0;
    let gridRows = 0;
    let gridIdx = new Int16Array(0);
    let paraCells = new Uint8Array(0);
    let wordCells = new Uint8Array(0);
    let maskPixels: Uint8ClampedArray | null = null;
    let maskCX = 0;
    let maskCY = 0;
    let flyScaleBase = .14;
    let flyTargetXBase = 72;
    let flyTargetYBase = 48;
    let atlasField: HTMLCanvasElement | null = null;
    let atlasWord: HTMLCanvasElement | null = null;
    let atlasCellWidth = 0;
    let atlasOffsets = new Float32Array(0);
    let charToIndex = new Map<string, number>();
    let wordQueue = new Int32Array(0);
    let wasCleared = false;
    let overprintCount = -1;
    // Word boxes relative to the hero, without their scroll translate. The only
    // per-frame movement is the inline translate3d set by home-experience, so
    // tracking them here avoids layout reads during scroll.
    let wordBases: ({ left: number; right: number; top: number; bottom: number } | null)[] = [];
    const OVERPRINT_DENSITY = .045;
    const OVERPRINT_OPACITY = .42;

    const translateYOf = (element: HTMLElement) => {
      const m = element.style.transform.match(/translate3d\([^,]+,\s*([-\d.]+)px/);
      return m ? parseFloat(m[1]) : 0;
    };

    const buildAtlas = (font: string, fontSize: number, color: string) => {
      const canvas = document.createElement("canvas");
      const count = charToIndex.size;
      const w = Math.max(1, atlasCellWidth);
      const h = Math.max(1, Math.ceil(cellHeight));
      canvas.width = Math.max(1, Math.round(w * count * dpr));
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      charToIndex.forEach((_, char, index) => {
        ctx.fillText(char, index * w + w / 2, h / 2);
      });
      return canvas;
    };

    const measure = () => {
      if (!fluidCtx) return;
      const rect = fluidHero.getBoundingClientRect();
      viewWidth = Math.max(1, Math.round(rect.width || window.innerWidth));
      viewHeight = Math.max(1, Math.round(rect.height || window.innerHeight));
      const isCompactTouch = viewWidth < 768;
      dpr = Math.min(window.devicePixelRatio || 1, isCompactTouch ? 1.25 : 1.5);
      const fontSize = viewWidth < 700 ? 11.5 : 13;
      const font = `400 ${fontSize}px "Space Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

      fluidCanvas.width = Math.round(viewWidth * dpr);
      fluidCanvas.height = Math.round(viewHeight * dpr);
      fluidCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fluidCtx.font = font;

      if (overprint instanceof HTMLCanvasElement && overprintCtx) {
        overprint.width = Math.round(viewWidth * dpr);
        overprint.height = Math.round(viewHeight * dpr);
        overprintCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        overprintCtx.font = font;
        overprintCtx.textAlign = "center";
        overprintCtx.textBaseline = "middle";
      }

      const metrics = fluidCtx.measureText("M");
      cellWidth = isCompactTouch
        ? Math.max(8.2, metrics.width * 1.12)
        : Math.max(7.2, metrics.width * 1.05);
      cellHeight = isCompactTouch
        ? Math.max(12.5, fontSize * 1.16)
        : Math.max(11, fontSize * 1.06);
      gridCols = Math.ceil(viewWidth / cellWidth) + 4;
      gridRows = Math.ceil(viewHeight / cellHeight) + 2;

      // 掩码：离屏逐字母画出巨大的 "rebornnight"（每个字母轻微错位、倾斜，排版不那么规整），
      // 轮廓内的格子用深色字 + 更慢的跳动，名字从字场中显出
      const mask = document.createElement("canvas");
      mask.width = viewWidth;
      mask.height = viewHeight;
      const maskCtx = mask.getContext("2d", { willReadFrequently: true });
      if (!maskCtx) return;
      const maskLetters = [...MASK_WORD];
      const LETTER_GAP = .03; // 字母间距（em）
      maskCtx.font = `800 100px Poppins, sans-serif`;
      const letterWidths = maskLetters.map((letter) => maskCtx.measureText(letter).width);
      const unit = letterWidths.reduce((sum, width) => sum + width, 0) + LETTER_GAP * 100 * (maskLetters.length - 1);
      const maskSize = Math.min((viewWidth * .94) / unit * 100, viewHeight * 1.05);
      maskCtx.font = `800 ${maskSize}px Poppins, sans-serif`;
      maskCtx.textAlign = "left";
      maskCtx.textBaseline = "middle";
      maskCtx.fillStyle = "#000";
      const totalWidth = unit * maskSize / 100;
      let cursorX = (viewWidth - totalWidth) / 2;
      const jitters = [-.02, .21, 0, .13, -.03];  // 各字母纵向错位（em）
      const tilts = [-2, 1.5, -1.2, 1.8, -1.5];      // 各字母倾斜（度）
      maskLetters.forEach((letter, index) => {
        const letterWidth = letterWidths[index] * maskSize / 100;
        maskCtx.save();
        maskCtx.translate(cursorX + letterWidth / 2, viewHeight / 2 + jitters[index % jitters.length] * maskSize);
        maskCtx.rotate(tilts[index % tilts.length] * Math.PI / 180);
        maskCtx.fillText(letter, -letterWidth / 2, 0);
        maskCtx.restore();
        cursorX += letterWidth + LETTER_GAP * maskSize;
      });
      const maskData = maskCtx.getImageData(0, 0, viewWidth, viewHeight).data;

      // 飞行参数：滚动时整幅掩码向视口左上角品牌位缩放平移，粒子字母"变成"品牌标识
      maskPixels = maskData;
      maskCX = viewWidth / 2;
      maskCY = viewHeight / 2;
      const brandRect = brand?.getBoundingClientRect();
      const targetHeight = brandRect && brandRect.height > 4 ? brandRect.height : 28;
      flyScaleBase = Math.max(.08, Math.min(.35, targetHeight / Math.max(1, maskSize)));
      flyTargetXBase = brandRect && brandRect.width > 4
        ? brandRect.left + brandRect.width / 2
        : Math.min(viewWidth - 80, (viewWidth < 900 ? 24 : 56) + totalWidth * flyScaleBase / 2);
      // The field animates while the stage is pinned at the viewport top.
      flyTargetYBase = brandRect && brandRect.height > 4
        ? brandRect.top + brandRect.height / 2
        : 48;

      // 段落块：主体之外的小字按原站排成 4 列段落，段落之间留白；
      // 每行末尾随机缩进 0-7 格，模拟自然段落的参差右边缘
      const paraCols = viewWidth < 700
        ? [[.02, .48], [.52, .98]]
        : [[.005, .235], [.265, .495], [.525, .755], [.785, .995]];
      const paraBands = viewWidth < 700
        ? [[[.08, .30], [.37, .56], [.63, .95]], [[.08, .34], [.41, .62], [.69, .92]]]
        : [[[.15, .42], [.48, .97]], [[.15, .38], [.44, .62], [.68, .95]], [[.15, .40], [.46, .66], [.72, .93]], [[.15, .36], [.42, .70], [.76, .94]]];
      const totalCells = gridRows * gridCols;
      paraCells = new Uint8Array(totalCells);
      paraCols.forEach((range, colIndex) => {
        const colStart = Math.floor(range[0] * gridCols);
        const colEnd = Math.floor(range[1] * gridCols);
        const bands = paraBands[colIndex % paraBands.length];
        bands.forEach(([y0, y1]) => {
          const rowStart = Math.floor(y0 * gridRows);
          const rowEnd = Math.floor(y1 * gridRows);
          for (let row = rowStart; row <= rowEnd; row += 1) {
            const trim = Math.floor(Math.random() * 8);
            for (let col = colStart; col <= colEnd - trim; col += 1) {
              paraCells[row * gridCols + col] = 1;
            }
          }
        });
      });

      // Precompute static mask hit-map for exit === 0 to avoid per-frame mask math at rest.
      wordCells = new Uint8Array(totalCells);
      for (let row = 0; row < gridRows; row += 1) {
        const maskRow = Math.round((row + .5) * cellHeight);
        if (maskRow < 0 || maskRow >= viewHeight) continue;
        const rowOffset = maskRow * viewWidth;
        const flatOffset = row * gridCols;
        for (let col = 0; col < gridCols; col += 1) {
          const maskCol = Math.round((col + .5) * cellWidth);
          if (maskCol >= 0 && maskCol < viewWidth && maskData[(rowOffset + maskCol) * 4 + 3] > 100) {
            wordCells[flatOffset + col] = 1;
          }
        }
      }

      // 整格填满宣言文本：字母飞到哪里都有字符可用，并直接存为整数图集索引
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
      atlasCellWidth = Math.ceil(cellWidth) + 2;
      atlasOffsets = new Float32Array(charToIndex.size);
      const atlasStride = atlasCellWidth * dpr;
      for (let i = 0; i < atlasOffsets.length; i += 1) {
        atlasOffsets[i] = i * atlasStride;
      }
      atlasField = buildAtlas(font, fontSize, COLOR_FIELD);
      atlasWord = buildAtlas(font, fontSize, COLOR_WORD);
      wordQueue = new Int32Array(totalCells * 3);
      wasCleared = false;

      const origin = fluidHero.getBoundingClientRect();
      wordBases = foregroundWords.map((word) => {
        const r = word.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const shift = translateYOf(word);
        return {
          left: r.left - origin.left,
          right: r.right - origin.left,
          top: r.top - origin.top - shift,
          bottom: r.bottom - origin.top - shift
        };
      });
    };

    const draw = (now: number, exit: number, reduced: boolean) => {
      if (!fluidCtx || !atlasField || !atlasWord) return;
      if (exit >= 1 && !reduced) {
        if (!wasCleared) {
          fluidCtx.clearRect(0, 0, viewWidth, viewHeight);
          overprintCtx?.clearRect(0, 0, viewWidth, viewHeight);
          wasCleared = true;
        }
        return;
      }
      wasCleared = false;
      fluidCtx.clearRect(0, 0, viewWidth, viewHeight);
      overprintCtx?.clearRect(0, 0, viewWidth, viewHeight);
      // Only a few of the existing field characters cross the large words.
      // Follow the scroll exit exactly from cached boxes plus the current translate.
      const overprintFade = reduced ? 0 : Math.max(0, 1 - exit * 3);
      const wordBounds: { left: number; right: number; top: number; bottom: number; opacity: number }[] = [];
      let ovMinY = Infinity, ovMaxY = -Infinity;
      if (overprintCtx && overprintFade > 0) {
        for (let i = 0; i < foregroundWords.length; i += 1) {
          const base = wordBases[i];
          if (!base) continue;
          const word = foregroundWords[i];
          const shift = translateYOf(word);
          const top = base.top + shift;
          const bottom = base.bottom + shift;
          if (top < ovMinY) ovMinY = top;
          if (bottom > ovMaxY) ovMaxY = bottom;
          wordBounds.push({
            left: base.left, right: base.right, top, bottom,
            opacity: Number(word.style.opacity || 1)
          });
        }
      }
      let overprinted = 0;
      const isCompact = viewWidth < 768;
      const activeMotion = !reduced && !reducedMedia.matches;
      const time = activeMotion ? now * TIME_SCALE : 0;
      const halfTime = time * .5;
      // 与原站一致：滚动把噪声场垂直推移，跳动图案随滚动流动
      const scrollShift = exit * viewHeight * .05;
      // 滚动觉醒梯度：往下滑字场逐渐「冷静」（原站 threshold 思路）
      const calm = Math.max(0, 1 - exit);
      const fieldStep = STEP * (.25 + .75 * calm);
      // 品牌字飞行：滚动一整屏，整幅掩码向左上角品牌位缩放平移；
      // 飞行途中字场压暗，让字母成为唯一焦点；到位后粒子淡出、DOM 标识淡入
      const fly = exit;
      const flyEase = fly < .5 ? 4 * fly * fly * fly : 1 - Math.pow(-2 * fly + 2, 3) / 2;
      const flyS = 1 + (flyScaleBase - 1) * flyEase;
      const flyCX = maskCX + (flyTargetXBase - maskCX) * flyEase;
      const flyCY = maskCY + (flyTargetYBase - maskCY) * flyEase;
      const wordAlpha = fly < .9 ? 1 : Math.max(0, 1 - (fly - .9) / .1);
      const paraAlpha = 1 - flyEase;
      const staticMask = exit === 0;
      const srcAtlasH = cellHeight * dpr;
      const srcAtlasW = atlasCellWidth * dpr;
      const drawPara = paraAlpha > 0.002;
      const drawWord = wordAlpha > 0.002;
      const checkOverprint = wordBounds.length > 0 && (!isCompact || exit < .35);
      const colStride = isCompact && exit > .15 ? 2 : 1;
      const drawCellWidth = isCompact && exit > .15 ? cellWidth * 2 : cellWidth;
      let wordQueueLen = 0;

      if (drawPara) fluidCtx.globalAlpha = paraAlpha;

      for (let row = 0; row < gridRows; row += 1) {
        const baseY = row * cellHeight;
        const noiseY = (row + scrollShift) * FREQ;
        const flatRow = row * gridCols;
        const rowInOverprint = checkOverprint && (baseY + cellHeight * .5) >= ovMinY && (baseY + cellHeight * .5) <= ovMaxY;
        let maskRow = -1;
        if (!staticMask && maskPixels) {
          const sampleY = ((row + .5) * cellHeight - flyCY) / flyS + maskCY;
          if (sampleY >= -.5 && sampleY < viewHeight - .5) maskRow = (sampleY + .5) | 0;
        }
        const maskRowOffset = maskRow * viewWidth;

        for (let col = 0; col < gridCols; col += colStride) {
          const flat = flatRow + col;
          let isWord = false;
          if (staticMask) {
            isWord = wordCells[flat] === 1;
          } else if (maskPixels && maskRow >= 0) {
            const sampleX = ((col + .5) * cellWidth - flyCX) / flyS + maskCX;
            if (sampleX >= -.5 && sampleX < viewWidth - .5) {
              const maskCol = (sampleX + .5) | 0;
              isWord = maskPixels[(maskRowOffset + maskCol) * 4 + 3] > 100;
            }
          }
          const isPara = !isWord && paraCells[flat] === 1;
          if (!isWord && !isPara) continue;

          let atlasIndex = -1;
          if (isWord) {
            if (!drawWord && !rowInOverprint) continue;
            // 字母区：只和相邻格偶尔换字，取到空格就用回自己的字符
            const angle = Math.PI * 2 * noise3(col * FREQ, noiseY, halfTime);
            const srcCol = Math.min(gridCols - 1, Math.max(0, col + Math.round(Math.cos(angle))));
            const srcRow = Math.min(gridRows - 1, Math.max(0, row + Math.round(Math.sin(angle))));
            atlasIndex = gridIdx[srcRow * gridCols + srcCol];
            if (atlasIndex < 0) atlasIndex = gridIdx[flat];
            if (atlasIndex < 0) continue;
            if (drawWord) {
              wordQueue[wordQueueLen++] = col;
              wordQueue[wordQueueLen++] = row;
              wordQueue[wordQueueLen++] = atlasIndex;
            }
          } else {
            if (!drawPara && !rowInOverprint) continue;
            const angle = Math.PI * 2 * noise3(col * FREQ, noiseY, time);
            const srcCol = Math.min(gridCols - 1, Math.max(0, col + Math.round(Math.cos(angle) * fieldStep)));
            const srcRow = Math.min(gridRows - 1, Math.max(0, row + Math.round(Math.sin(angle) * fieldStep)));
            const srcFlat = srcRow * gridCols + srcCol;
            // 段落区只从段落内的格子取字，取到空白这一帧就消失（保持忽隐忽现的跳感）
            if (paraCells[srcFlat] === 0) continue;
            atlasIndex = gridIdx[srcFlat];
            if (atlasIndex < 0) continue;
            if (drawPara) {
              fluidCtx.drawImage(
                atlasField,
                atlasOffsets[atlasIndex], 0, srcAtlasW, srcAtlasH,
                col * cellWidth - 1, baseY, drawCellWidth + 2, cellHeight
              );
            }
          }

          if (rowInOverprint && overprintCtx && ((col * 73 + row * 139) % 100) * .01 < OVERPRINT_DENSITY) {
            const x = col * cellWidth, y = baseY + cellHeight * .5;
            for (let w = 0; w < wordBounds.length; w += 1) {
              const bounds = wordBounds[w];
              if (x >= bounds.left && x + cellWidth <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
                overprintCtx.globalAlpha = OVERPRINT_OPACITY * overprintFade * bounds.opacity;
                overprintCtx.drawImage(atlasField,
                  atlasOffsets[atlasIndex], 0, srcAtlasW, srcAtlasH,
                  x - 1, baseY, atlasCellWidth, cellHeight);
                overprinted++;
                break;
              }
            }
          }
        }
      }

      if (wordQueueLen > 0) {
        fluidCtx.globalAlpha = wordAlpha;
        for (let i = 0; i < wordQueueLen; i += 3) {
          const col = wordQueue[i];
          const row = wordQueue[i + 1];
          const atlasIndex = wordQueue[i + 2];
          fluidCtx.drawImage(
            atlasWord,
            atlasOffsets[atlasIndex], 0, srcAtlasW, srcAtlasH,
            col * cellWidth - 1, row * cellHeight, drawCellWidth + 2, cellHeight
          );
        }
      }
      fluidCtx.globalAlpha = 1;

      if (overprint && overprinted !== overprintCount) {
        overprintCount = overprinted;
        overprint.dataset.visibleCharacters = String(overprinted);
      }
    };

    return { measure, draw };
}
