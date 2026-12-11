import { createNoise3D } from "simplex-noise";
import { FLUID_TEXT, MASK_WORD } from "../config/site";

export interface OriginalHeroField {
  resize: (width: number, height: number, dpr: number) => void;
  draw: (now: number, exit: number, reduced: boolean) => void;
}

const OVERPRINT_DENSITY = .16;
const OVERPRINT_OPACITY = .42;

export function createOriginalHeroField(
  fluidHero: HTMLElement,
  fluidCanvas: HTMLCanvasElement,
  foregroundWords: HTMLElement[],
  overprint: HTMLElement | null
): OriginalHeroField {
  const fluidCtx = fluidCanvas.getContext("2d");
  const overprintCtx = overprint instanceof HTMLCanvasElement ? overprint.getContext("2d") : null;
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
  let maskScale = 1;
  let flyTargetX = 0;
  let flyTargetYBase = 0;
  let atlasField: HTMLCanvasElement | null = null;
  let atlasWord: HTMLCanvasElement | null = null;
  let atlasCellWidth = 0;
  let atlasOffsets = new Float32Array(0);
  let charToIndex = new Map<string, number>();
  let wordQueue = new Int32Array(0);
  let wasCleared = false;
  let overprintCount = -1;
  let wordBases: ({ left: number; right: number; top: number; bottom: number } | null)[] = [];

  const noise3 = createNoise3D();
  const STEP = 4;
  const FREQ = .01;
  const TIME_SCALE = 1e-4;
  const COLOR_FIELD = "#bdbdbd";
  const COLOR_WORD = "#1a1a1a";

  const buildAtlas = (fontSpec: string, sizePx: number, color: string) => {
    const count = charToIndex.size;
    const atlas = document.createElement("canvas");
    atlas.width = Math.max(1, Math.ceil(count * atlasCellWidth * dpr));
    atlas.height = Math.max(1, Math.ceil(cellHeight * dpr));
    const actx = atlas.getContext("2d");
    if (!actx) return null;
    actx.setTransform(dpr, 0, 0, dpr, 0, 0);
    actx.font = fontSpec;
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    actx.fillStyle = color;
    charToIndex.forEach((idx, ch) => {
      actx.fillText(ch, (idx + .5) * atlasCellWidth, sizePx * .56);
    });
    return atlas;
  };

  const translateYOf = (el: HTMLElement) => {
    const m = el.style.transform.match(/translate3d\([^,]+,\s*([-\d.]+)px/);
    return m ? parseFloat(m[1]) : 0;
  };

  const resize = (width: number, height: number, ratio: number) => {
    viewWidth = Math.max(1, width);
    viewHeight = Math.max(1, height);
    dpr = Math.min(ratio || 1, 1.5);
    const fontSize = viewWidth < 700 ? 11 : 13;
    const font = `400 ${fontSize}px "Space Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

    fluidCanvas.width = Math.round(viewWidth * dpr);
    fluidCanvas.height = Math.round(viewHeight * dpr);
    if (overprint instanceof HTMLCanvasElement) {
      overprint.width = Math.round(viewWidth * dpr);
      overprint.height = Math.round(viewHeight * dpr);
    }
    if (fluidCtx) fluidCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (overprintCtx) overprintCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (fluidCtx) {
      fluidCtx.font = font;
      cellWidth = fluidCtx.measureText("M").width || (fontSize * .6);
    } else {
      cellWidth = fontSize * .6;
    }
    cellHeight = fontSize * 1.15;
    gridCols = Math.ceil(viewWidth / cellWidth) + 4;
    gridRows = Math.ceil(viewHeight / cellHeight) + 2;

    const mask = document.createElement("canvas");
    mask.width = viewWidth;
    mask.height = viewHeight;
    const maskCtx = mask.getContext("2d", { willReadFrequently: true });
    if (!maskCtx) return;
    const maskLetters = [...MASK_WORD];
    const LETTER_GAP = .03;
    maskCtx.font = `800 100px Poppins, sans-serif`;
    const letterWidths = maskLetters.map((letter) => maskCtx.measureText(letter).width);
    const unit = letterWidths.reduce((sum, w) => sum + w, 0) + LETTER_GAP * 100 * (maskLetters.length - 1);
    const maskSize = Math.min((viewWidth * .94) / unit * 100, viewHeight * 1.05);
    maskCtx.font = `800 ${maskSize}px Poppins, sans-serif`;
    maskCtx.textAlign = "left";
    maskCtx.textBaseline = "middle";
    maskCtx.fillStyle = "#000";
    const totalWidth = unit * maskSize / 100;
    let cursorX = (viewWidth - totalWidth) / 2;
    const jitters = [-.02, .21, 0, .13, -.03];
    const tilts = [-2, 1.5, -1.2, 1.8, -1.5];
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

    maskPixels = maskData;
    maskCX = viewWidth / 2;
    maskCY = viewHeight / 2;
    const brand = document.querySelector(".brand")!.getBoundingClientRect();
    const targetHeight = Math.max(18, brand.height * .82);
    maskScale = targetHeight / maskSize;
    flyTargetX = brand.left + (totalWidth * maskScale) / 2;
    flyTargetYBase = brand.top + brand.height / 2;

    const paraCols = viewWidth < 700
      ? [[.02, .48], [.52, .98]]
      : [[.005, .235], [.265, .495], [.525, .755], [.785, .995]];
    const paraBands = viewWidth < 700
      ? [[[.08, .30], [.37, .56], [.63, .95]], [[.08, .34], [.41, .62], [.69, .92]]]
      : [[[.15, .42], [.48, .97]], [[.15, .38], [.44, .62], [.68, .95]], [[.15, .40], [.46, .66], [.72, .93]], [[.15, .36], [.42, .70], [.76, .94]]];
    const totalCells = gridRows * gridCols;
    paraCells = new Uint8Array(totalCells);
    paraCols.forEach((rangeCols, colIndex) => {
      const colStart = Math.floor(rangeCols[0] * gridCols);
      const colEnd = Math.floor(rangeCols[1] * gridCols);
      const bands = paraBands[colIndex % paraBands.length];
      for (const [startRatio, endRatio] of bands) {
        const rowStart = Math.floor(startRatio * gridRows);
        const rowEnd = Math.floor(endRatio * gridRows);
        for (let row = rowStart; row <= rowEnd; row += 1) {
          const trim = Math.floor(Math.random() * 8);
          for (let col = colStart; col <= colEnd - trim; col += 1) {
            paraCells[row * gridCols + col] = 1;
          }
        }
      }
    });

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
      const rect = word.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const shift = translateYOf(word);
      return {
        left: rect.left - origin.left,
        right: rect.right - origin.left,
        top: rect.top - origin.top - shift,
        bottom: rect.bottom - origin.top - shift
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
          left: base.left,
          right: base.right,
          top,
          bottom,
          opacity: Number(word.style.opacity || 1)
        });
      }
    }
    let overprinted = 0;
    const time = reduced ? 0 : now * TIME_SCALE;
    const halfTime = time * .5;
    const scrollShift = exit * viewHeight * .05;
    const calm = Math.max(0, 1 - exit);
    const fieldStep = STEP * (.25 + .75 * calm);
    const fly = exit;
    const flyEase = fly < .5 ? 4 * fly * fly * fly : 1 - Math.pow(-2 * fly + 2, 3) / 2;
    const flyS = 1 + (maskScale - 1) * flyEase;
    const flyCX = maskCX + (flyTargetX - maskCX) * flyEase;
    const flyCY = maskCY + (flyTargetYBase - maskCY) * flyEase;
    const wordAlpha = fly < .9 ? 1 : Math.max(0, 1 - (fly - .9) / .1);
    const paraAlpha = 1 - flyEase;
    const staticMask = exit === 0;
    const srcAtlasH = cellHeight * dpr;
    const srcAtlasW = atlasCellWidth * dpr;
    const drawPara = paraAlpha > 0.002;
    const drawWord = wordAlpha > 0.002;
    const checkOverprint = wordBounds.length > 0;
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

      for (let col = 0; col < gridCols; col += 1) {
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
          if (paraCells[srcFlat] === 0) continue;
          atlasIndex = gridIdx[srcFlat];
          if (atlasIndex < 0) continue;
          if (drawPara) {
            fluidCtx.drawImage(
              atlasField,
              atlasOffsets[atlasIndex], 0, srcAtlasW, srcAtlasH,
              col * cellWidth - 1, baseY, atlasCellWidth, cellHeight
            );
          }
        }

        if (rowInOverprint && overprintCtx && ((col * 73 + row * 139) % 100) * .01 < OVERPRINT_DENSITY) {
          const x = col * cellWidth, y = baseY + cellHeight * .5;
          for (let w = 0; w < wordBounds.length; w += 1) {
            const bounds = wordBounds[w];
            if (x >= bounds.left && x + cellWidth <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
              overprintCtx.globalAlpha = OVERPRINT_OPACITY * overprintFade * bounds.opacity;
              overprintCtx.drawImage(
                atlasField,
                atlasOffsets[atlasIndex], 0, srcAtlasW, srcAtlasH,
                x - 1, baseY, atlasCellWidth, cellHeight
              );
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
          col * cellWidth - 1, row * cellHeight, atlasCellWidth, cellHeight
        );
      }
    }
    fluidCtx.globalAlpha = 1;

    if (overprint && overprinted !== overprintCount) {
      overprintCount = overprinted;
      overprint.dataset.visibleCharacters = String(overprinted);
    }
  };

  return { resize, draw };
}
