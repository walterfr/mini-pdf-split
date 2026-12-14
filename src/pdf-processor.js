import { PDFDocument, degrees } from 'pdf-lib';

const ENCRYPTION_ERR_MSG = 'PDF protegido por senha de abertura não é suportado.';

export function normalizeAngle(angle = 0) {
  return ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
}

export function isSinglePage(box, totalRot, splitDirection) {
  const rot = normalizeAngle(totalRot);
  const swapped = rot === 90 || rot === 270;
  const visualWidth = swapped ? box.height : box.width;
  const visualHeight = swapped ? box.width : box.height;
  return splitDirection === 'vertical'
    ? visualWidth <= visualHeight * 1.05
    : visualHeight <= visualWidth * 1.05;
}

export function computeSplitCrops(
  box,
  totalRot,
  splitDirection,
  splitRatio = 0.5,
  rtlOrder = false,
) {
  const { x, y, width: w, height: h } = box;
  const r = Math.min(0.6, Math.max(0.4, splitRatio));
  const rot = normalizeAngle(totalRot);
  const isVertical = splitDirection === 'vertical';

  // Map visual first/second half into PDF coordinate space per effective rotation.
  // Vertical split: 0° = [left, right], 90° = [bottom, top], 180° = [right, left], 270° = [top, bottom].
  // Horizontal split: 0° = [top, bottom], 90° = [left, right], 180° = [bottom, top], 270° = [right, left].
  const effectiveRot = isVertical ? rot : normalizeAngle(rot + 270);

  let c1;
  let c2;
  switch (effectiveRot) {
    case 0:
      c1 = { x, y, width: w * r, height: h };
      c2 = { x: x + w * r, y, width: w * (1 - r), height: h };
      break;
    case 90:
      c1 = { x, y, width: w, height: h * r };
      c2 = { x, y: y + h * r, width: w, height: h * (1 - r) };
      break;
    case 180:
      c1 = { x: x + w * (1 - r), y, width: w * r, height: h };
      c2 = { x, y, width: w * (1 - r), height: h };
      break;
    case 270:
      c1 = { x, y: y + h * (1 - r), width: w, height: h * r };
      c2 = { x, y, width: w, height: h * (1 - r) };
      break;
  }

  if (isVertical && rtlOrder) {
    return { crop1: c2, crop2: c1 };
  }
  return { crop1: c1, crop2: c2 };
}

function isEncryptedError(err) {
  return /encrypted|password/i.test(err?.message || '');
}

export async function processPdf(arrayBuffer, options, onProgress = () => {}) {
  const {
    splitDirection,
    rotationAngle = 0,
    skipFirstPage = false,
    skipLastPage = false,
    autoSkipSingle = false,
    rtlOrder = false,
    splitRatio = 0.5,
  } = options;

  onProgress(10, 'Lendo arquivo PDF...');

  let pdfDoc;
  try {
    pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  } catch (err) {
    if (isEncryptedError(err)) {
      throw new Error(ENCRYPTION_ERR_MSG);
    }
    throw err;
  }

  const newPdfDoc = await PDFDocument.create();
  const pages = pdfDoc.getPages();
  const indicesToCopy = [];
  const ops = [];
  let skippedPages = 0;

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const box = page.getCropBox() || page.getMediaBox();
    const currentRot = normalizeAngle(page.getRotation().angle);
    const totalRot = normalizeAngle(currentRot + rotationAngle);
    const rotChanged = rotationAngle !== 0;
    const shouldSkip =
      (i === 0 && skipFirstPage) ||
      (i === pages.length - 1 && skipLastPage) ||
      (autoSkipSingle && isSinglePage(box, totalRot, splitDirection));

    if (shouldSkip) {
      skippedPages++;
      indicesToCopy.push(i);
      ops.push({ type: 'single', totalRot, rotChanged });
    } else {
      const { crop1, crop2 } = computeSplitCrops(
        box,
        totalRot,
        splitDirection,
        splitRatio,
        rtlOrder,
      );
      indicesToCopy.push(i, i);
      ops.push(
        { type: 'split', crop: crop1, totalRot, rotChanged },
        { type: 'split', crop: crop2, totalRot, rotChanged },
      );
    }
  }

  onProgress(35, 'Preparando páginas...');

  let copiedPages;
  try {
    copiedPages = await newPdfDoc.copyPages(pdfDoc, indicesToCopy);
  } catch (err) {
    if (isEncryptedError(err)) {
      throw new Error(ENCRYPTION_ERR_MSG);
    }
    throw err;
  }

  for (let idx = 0; idx < copiedPages.length; idx++) {
    const p = copiedPages[idx];
    const op = ops[idx];

    if (op.type === 'split') {
      p.setCropBox(op.crop.x, op.crop.y, op.crop.width, op.crop.height);
      p.setMediaBox(op.crop.x, op.crop.y, op.crop.width, op.crop.height);
    }
    if (op.rotChanged) {
      p.setRotation(degrees(op.totalRot));
    }
    newPdfDoc.addPage(p);

    if ((idx + 1) % 10 === 0 || idx === copiedPages.length - 1) {
      onProgress(
        35 + ((idx + 1) / copiedPages.length) * 55,
        `Processando página ${idx + 1} de ${copiedPages.length}...`,
      );
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress(95, 'Gerando arquivo final...');
  const pdfBytes = await newPdfDoc.save();

  return {
    pdfBytes,
    stats: {
      inputPages: pages.length,
      outputPages: copiedPages.length,
      skippedPages,
    },
  };
}
