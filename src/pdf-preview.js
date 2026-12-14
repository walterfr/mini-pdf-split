import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { isSinglePage, normalizeAngle } from './pdf-processor.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

/**
 * Creates a PDF page preview controller with split-line and skip overlays.
 * @param {object} elements - DOM element references for the preview UI.
 * @returns {object} Preview controller API.
 */
export function createPdfPreview(elements) {
  const {
    section,
    canvas,
    stage,
    cutLine,
    badge1,
    badge2,
    skipBanner,
    pageInfo,
    prevBtn,
    nextBtn,
    errorEl,
  } = elements;

  let pdfDoc = null;
  let currentPage = 1;
  let numPages = 0;
  let cachedPage = null;
  let lastRenderKey = null;
  let renderTask = null;

  function clearError() {
    errorEl.classList.add('hidden');
    errorEl.textContent = '';
  }

  function showError(message = 'Não foi possível gerar a pré-visualização deste PDF.') {
    stage.classList.add('hidden');
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
  }

  function updateNav() {
    pageInfo.textContent = numPages > 0 ? `Página ${currentPage} de ${numPages}` : '';
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= numPages;
  }

  async function cancelRender() {
    if (!renderTask) return;
    const task = renderTask;
    renderTask = null;
    try {
      task.cancel();
      await task.promise.catch(() => {});
    } catch {
      // Ignore cancellation errors
    }
  }

  function updateOverlay(options = {}) {
    if (!cachedPage) return;

    const [x1, y1, x2, y2] = cachedPage.view;
    const box = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    const baseRot = normalizeAngle(cachedPage.rotate || 0);
    const totalRot = normalizeAngle(baseRot + (options.rotationAngle || 0));
    const idx = currentPage - 1;

    let skipReason = null;
    if (idx === 0 && options.skipFirstPage) {
      skipReason = 'Capa — mantida inteira';
    } else if (idx === numPages - 1 && options.skipLastPage) {
      skipReason = 'Contracapa — mantida inteira';
    } else if (
      options.autoSkipSingle &&
      isSinglePage(box, totalRot, options.splitDirection)
    ) {
      skipReason = 'Página simples — mantida inteira';
    }

    if (skipReason) {
      cutLine.classList.add('hidden');
      badge1.classList.add('hidden');
      badge2.classList.add('hidden');
      skipBanner.textContent = skipReason;
      skipBanner.classList.remove('hidden');
      return;
    }

    skipBanner.classList.add('hidden');
    cutLine.classList.remove('hidden');
    badge1.classList.remove('hidden');
    badge2.classList.remove('hidden');

    const r = Math.min(0.6, Math.max(0.4, options.splitRatio ?? 0.5));
    if (options.splitDirection === 'vertical') {
      cutLine.className = 'preview-cut-line vertical';
      cutLine.style.left = `${r * 100}%`;
      cutLine.style.top = '';
      badge1.style.left = `${(r / 2) * 100}%`;
      badge1.style.top = '50%';
      badge2.style.left = `${(r + (1 - r) / 2) * 100}%`;
      badge2.style.top = '50%';
      badge1.textContent = options.rtlOrder ? '2' : '1';
      badge2.textContent = options.rtlOrder ? '1' : '2';
    } else {
      cutLine.className = 'preview-cut-line horizontal';
      cutLine.style.top = `${r * 100}%`;
      cutLine.style.left = '';
      badge1.style.top = `${(r / 2) * 100}%`;
      badge1.style.left = '50%';
      badge2.style.top = `${(r + (1 - r) / 2) * 100}%`;
      badge2.style.left = '50%';
      badge1.textContent = '1';
      badge2.textContent = '2';
    }
  }

  async function render(options = {}) {
    if (!pdfDoc) return;

    if (!cachedPage || cachedPage.pageNumber !== currentPage) {
      cachedPage = await pdfDoc.getPage(currentPage);
    }

    const baseRot = normalizeAngle(cachedPage.rotate || 0);
    const totalRot = normalizeAngle(baseRot + (options.rotationAngle || 0));
    const renderKey = `${currentPage}:${totalRot}`;

    updateNav();

    if (lastRenderKey === renderKey) {
      updateOverlay(options);
      return;
    }

    await cancelRender();

    const baseViewport = cachedPage.getViewport({ scale: 1, rotation: totalRot });
    const scale = Math.min(440 / baseViewport.width, 360 / baseViewport.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = cachedPage.getViewport({ scale: scale * dpr, rotation: totalRot });

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(baseViewport.width * scale)}px`;
    canvas.style.height = 'auto';

    clearError();
    stage.classList.remove('hidden');

    const ctx = canvas.getContext('2d');
    const task = cachedPage.render({ canvasContext: ctx, viewport });
    renderTask = task;

    try {
      await task.promise;
      lastRenderKey = renderKey;
      updateOverlay(options);
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        showError();
      }
    } finally {
      if (renderTask === task) {
        renderTask = null;
      }
    }
  }

  function destroy() {
    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {
        // Ignore cancellation errors
      }
      renderTask = null;
    }

    if (pdfDoc) {
      try {
        pdfDoc.destroy();
      } catch {
        // Ignore cleanup errors
      }
      pdfDoc = null;
    }

    cachedPage = null;
    lastRenderKey = null;
    currentPage = 1;
    numPages = 0;

    canvas.width = 0;
    canvas.height = 0;
    canvas.style.width = '';
    canvas.style.height = '';

    cutLine.classList.add('hidden');
    badge1.classList.add('hidden');
    badge2.classList.add('hidden');
    skipBanner.classList.add('hidden');
    stage.classList.remove('hidden');
    section.classList.add('hidden');
    clearError();
    updateNav();
  }

  async function load(arrayBuffer, options = {}) {
    destroy();

    try {
      // Clone buffer so pdf.js transferring it to the worker does not detach the caller's copy.
      const data = new Uint8Array(arrayBuffer.slice(0));
      clearError();
      stage.classList.remove('hidden');

      pdfDoc = await pdfjsLib.getDocument({ data }).promise;
      numPages = pdfDoc.numPages;
      currentPage = options.skipFirstPage && numPages >= 2 ? 2 : 1;
      lastRenderKey = null;
      cachedPage = null;

      section.classList.remove('hidden');
      await render(options);
      return { numPages };
    } catch {
      if (pdfDoc) {
        try {
          pdfDoc.destroy();
        } catch {
          // Ignore cleanup errors
        }
        pdfDoc = null;
      }
      cachedPage = null;
      lastRenderKey = null;
      numPages = 0;
      currentPage = 1;
      updateNav();
      showError();
      section.classList.remove('hidden');
      return { numPages: 0 };
    }
  }

  async function goToPage(pageNum, options = {}) {
    if (!pdfDoc || numPages < 1) return;
    const target = Math.min(numPages, Math.max(1, pageNum));
    if (target === currentPage) return;
    currentPage = target;
    await render(options);
  }

  return {
    load,
    render,
    updateOverlay,
    goToPage,
    getPageCount: () => numPages,
    getCurrentPage: () => currentPage,
    destroy,
  };
}
