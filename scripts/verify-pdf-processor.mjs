import assert from 'node:assert/strict';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  normalizeAngle,
  isSinglePage,
  computeSplitCrops,
  processPdf,
} from '../src/pdf-processor.js';

const EPS = 1e-4;

function assertClose(actual, expected, msg) {
  assert.ok(
    Math.abs(actual - expected) <= EPS,
    `${msg}: expected ${expected}, got ${actual}`,
  );
}

function assertBoxClose(actual, expected, label) {
  assertClose(actual.x, expected.x, `${label}.x`);
  assertClose(actual.y, expected.y, `${label}.y`);
  assertClose(actual.width, expected.width, `${label}.width`);
  assertClose(actual.height, expected.height, `${label}.height`);
}

async function createTestPdf(specs) {
  const doc = await PDFDocument.create();
  for (const spec of specs) {
    const page = doc.addPage([spec.width, spec.height]);
    if (spec.x !== undefined || spec.y !== undefined) {
      page.setMediaBox(spec.x ?? 0, spec.y ?? 0, spec.width, spec.height);
      page.setCropBox(spec.x ?? 0, spec.y ?? 0, spec.width, spec.height);
    }
    if (spec.rotate !== undefined) {
      page.setRotation(degrees(spec.rotate));
    }
  }
  return doc.save();
}

// 1. All 4 rotations (0, 90, 180, 270) x 2 directions (vertical, horizontal)
//    including pre-rotated input pages (e.g. /Rotate 90 + user 0° or 90°).
async function testRotationsAndDirections() {
  const box = { x: 10, y: 20, width: 800, height: 600 };

  const expectedByDir = {
    vertical: {
      0: [
        { x: 10, y: 20, width: 400, height: 600 },
        { x: 410, y: 20, width: 400, height: 600 },
      ],
      90: [
        { x: 10, y: 20, width: 800, height: 300 },
        { x: 10, y: 320, width: 800, height: 300 },
      ],
      180: [
        { x: 410, y: 20, width: 400, height: 600 },
        { x: 10, y: 20, width: 400, height: 600 },
      ],
      270: [
        { x: 10, y: 320, width: 800, height: 300 },
        { x: 10, y: 20, width: 800, height: 300 },
      ],
    },
    horizontal: {
      0: [
        { x: 10, y: 320, width: 800, height: 300 },
        { x: 10, y: 20, width: 800, height: 300 },
      ],
      90: [
        { x: 10, y: 20, width: 400, height: 600 },
        { x: 410, y: 20, width: 400, height: 600 },
      ],
      180: [
        { x: 10, y: 20, width: 800, height: 300 },
        { x: 10, y: 320, width: 800, height: 300 },
      ],
      270: [
        { x: 410, y: 20, width: 400, height: 600 },
        { x: 10, y: 20, width: 400, height: 600 },
      ],
    },
  };

  for (const splitDirection of ['vertical', 'horizontal']) {
    for (const [initialRot, userRot] of [
      [0, 0],
      [90, 0],
      [90, 90],
      [180, 90],
      [270, 0],
    ]) {
      const totalRot = normalizeAngle(initialRot + userRot);
      const inputBytes = await createTestPdf([
        { x: box.x, y: box.y, width: box.width, height: box.height, rotate: initialRot },
      ]);

      const { pdfBytes, stats } = await processPdf(inputBytes, {
        splitDirection,
        rotationAngle: userRot,
      });

      assert.equal(stats.inputPages, 1);
      assert.equal(stats.outputPages, 2);
      assert.equal(stats.skippedPages, 0);

      const outDoc = await PDFDocument.load(pdfBytes);
      assert.equal(outDoc.getPageCount(), 2);

      const [exp1, exp2] = expectedByDir[splitDirection][totalRot];
      const [p1, p2] = outDoc.getPages();

      assertBoxClose(p1.getCropBox(), exp1, `${splitDirection} rot=${totalRot} p1 crop`);
      assertBoxClose(p1.getMediaBox(), exp1, `${splitDirection} rot=${totalRot} p1 media`);
      assertBoxClose(p2.getCropBox(), exp2, `${splitDirection} rot=${totalRot} p2 crop`);
      assertBoxClose(p2.getMediaBox(), exp2, `${splitDirection} rot=${totalRot} p2 media`);
      assert.equal(normalizeAngle(p1.getRotation().angle), totalRot);
      assert.equal(normalizeAngle(p2.getRotation().angle), totalRot);
    }
  }
}

// 2. Custom splitRatio = 0.45 verifying asymmetric box widths/heights and adjacency.
async function testCustomSplitRatio() {
  const box = { x: 0, y: 0, width: 1000, height: 500 };

  for (const splitDirection of ['vertical', 'horizontal']) {
    for (const totalRot of [0, 90, 180, 270]) {
      const { crop1, crop2 } = computeSplitCrops(box, totalRot, splitDirection, 0.45, false);

      const splitAlongX =
        (splitDirection === 'vertical' && (totalRot === 0 || totalRot === 180)) ||
        (splitDirection === 'horizontal' && (totalRot === 90 || totalRot === 270));

      if (splitAlongX) {
        assertClose(crop1.width, 450, `ratio width c1 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop2.width, 550, `ratio width c2 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop1.height, 500, `ratio height c1 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop2.height, 500, `ratio height c2 dir=${splitDirection} rot=${totalRot}`);
        const [left, right] = crop1.x < crop2.x ? [crop1, crop2] : [crop2, crop1];
        assertClose(left.x + left.width, right.x, `adjacency X dir=${splitDirection} rot=${totalRot}`);
        assertClose(right.x + right.width, box.x + box.width, `total X dir=${splitDirection} rot=${totalRot}`);
      } else {
        assertClose(crop1.height, 225, `ratio height c1 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop2.height, 275, `ratio height c2 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop1.width, 1000, `ratio width c1 dir=${splitDirection} rot=${totalRot}`);
        assertClose(crop2.width, 1000, `ratio width c2 dir=${splitDirection} rot=${totalRot}`);
        const [bottom, top] = crop1.y < crop2.y ? [crop1, crop2] : [crop2, crop1];
        assertClose(bottom.y + bottom.height, top.y, `adjacency Y dir=${splitDirection} rot=${totalRot}`);
        assertClose(top.y + top.height, box.y + box.height, `total Y dir=${splitDirection} rot=${totalRot}`);
      }
    }
  }

  // Also test ratio clamping [0.4, 0.6]
  const clampedLow = computeSplitCrops(box, 0, 'vertical', 0.2, false);
  assertClose(clampedLow.crop1.width, 400, 'clamped low ratio');
  const clampedHigh = computeSplitCrops(box, 0, 'vertical', 0.9, false);
  assertClose(clampedHigh.crop1.width, 600, 'clamped high ratio');
}

// 3. rtlOrder = true swaps vertical pages and does NOT swap horizontal pages.
async function testRtlOrder() {
  const inputBytes = await createTestPdf([{ width: 800, height: 600 }]);

  const vert = await processPdf(inputBytes, {
    splitDirection: 'vertical',
    splitRatio: 0.45,
    rtlOrder: true,
  });
  const vertDoc = await PDFDocument.load(vert.pdfBytes);
  const [v1, v2] = vertDoc.getPages();
  assertBoxClose(v1.getCropBox(), { x: 360, y: 0, width: 440, height: 600 }, 'rtl vertical p1');
  assertBoxClose(v2.getCropBox(), { x: 0, y: 0, width: 360, height: 600 }, 'rtl vertical p2');

  const horiz = await processPdf(inputBytes, {
    splitDirection: 'horizontal',
    splitRatio: 0.45,
    rtlOrder: true,
  });
  const horizDoc = await PDFDocument.load(horiz.pdfBytes);
  const [h1, h2] = horizDoc.getPages();
  assertBoxClose(h1.getCropBox(), { x: 0, y: 330, width: 800, height: 270 }, 'rtl horizontal p1');
  assertBoxClose(h2.getCropBox(), { x: 0, y: 0, width: 800, height: 330 }, 'rtl horizontal p2');
}

// 4. skipFirstPage + skipLastPage on 3-page PDF (4 output pages) and 1-page PDF (1 output page, no duplicate).
async function testSkipFirstAndLast() {
  const threePageBytes = await createTestPdf([
    { width: 800, height: 600 },
    { width: 800, height: 600 },
    { width: 800, height: 600 },
  ]);
  const res3 = await processPdf(threePageBytes, {
    splitDirection: 'vertical',
    skipFirstPage: true,
    skipLastPage: true,
  });
  assert.deepEqual(res3.stats, { inputPages: 3, outputPages: 4, skippedPages: 2 });
  const doc3 = await PDFDocument.load(res3.pdfBytes);
  assert.equal(doc3.getPageCount(), 4);
  assertBoxClose(doc3.getPages()[0].getCropBox(), { x: 0, y: 0, width: 800, height: 600 }, '3-page skipped first');
  assertBoxClose(doc3.getPages()[1].getCropBox(), { x: 0, y: 0, width: 400, height: 600 }, '3-page split mid1');
  assertBoxClose(doc3.getPages()[2].getCropBox(), { x: 400, y: 0, width: 400, height: 600 }, '3-page split mid2');
  assertBoxClose(doc3.getPages()[3].getCropBox(), { x: 0, y: 0, width: 800, height: 600 }, '3-page skipped last');

  const onePageBytes = await createTestPdf([{ width: 800, height: 600 }]);
  const res1 = await processPdf(onePageBytes, {
    splitDirection: 'vertical',
    skipFirstPage: true,
    skipLastPage: true,
  });
  assert.deepEqual(res1.stats, { inputPages: 1, outputPages: 1, skippedPages: 1 });
  const doc1 = await PDFDocument.load(res1.pdfBytes);
  assert.equal(doc1.getPageCount(), 1);
}

// 5. autoSkipSingle = true on mixed landscape (800x500) + portrait (400x600) PDF -> 3 output pages.
async function testAutoSkipSingle() {
  assert.equal(isSinglePage({ width: 400, height: 600 }, 0, 'vertical'), true);
  assert.equal(isSinglePage({ width: 800, height: 500 }, 0, 'vertical'), false);
  assert.equal(isSinglePage({ width: 400, height: 600 }, 90, 'vertical'), false);

  const mixedBytes = await createTestPdf([
    { width: 800, height: 500 },
    { width: 400, height: 600 },
  ]);
  const progressEvents = [];
  const res = await processPdf(
    mixedBytes,
    {
      splitDirection: 'vertical',
      autoSkipSingle: true,
    },
    (pct, msg) => progressEvents.push({ pct, msg }),
  );

  assert.deepEqual(res.stats, { inputPages: 2, outputPages: 3, skippedPages: 1 });
  const outDoc = await PDFDocument.load(res.pdfBytes);
  assert.equal(outDoc.getPageCount(), 3);
  const [p1, p2, p3] = outDoc.getPages();
  assertBoxClose(p1.getCropBox(), { x: 0, y: 0, width: 400, height: 500 }, 'mixed p1');
  assertBoxClose(p2.getCropBox(), { x: 400, y: 0, width: 400, height: 500 }, 'mixed p2');
  assertBoxClose(p3.getCropBox(), { x: 0, y: 0, width: 400, height: 600 }, 'mixed p3 (portrait whole)');
  assert.ok(progressEvents.some((e) => e.pct === 10));
  assert.ok(progressEvents.some((e) => e.pct === 35));
  assert.ok(progressEvents.some((e) => e.pct === 95));
}

await testRotationsAndDirections();
await testCustomSplitRatio();
await testRtlOrder();
await testSkipFirstAndLast();
await testAutoSkipSingle();

console.log('ALL VERIFICATIONS PASSED');
