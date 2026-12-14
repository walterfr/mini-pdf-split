import './style.css';
import {
  createIcons,
  BookOpenCheck,
  UploadCloud,
  FileText,
  X,
  Scissors,
  Columns2,
  Rows2,
  FileBadge2,
  BookMarked,
  Sparkles,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide';
import { processPdf } from './pdf-processor.js';
import { createPdfPreview } from './pdf-preview.js';

createIcons({
  icons: {
    BookOpenCheck,
    UploadCloud,
    FileText,
    X,
    Scissors,
    Columns2,
    Rows2,
    FileBadge2,
    BookMarked,
    Sparkles,
    ArrowLeftRight,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    RotateCcw,
  },
});

const fileInput = document.getElementById('file-input');
const dropZone = document.getElementById('drop-zone');
const fileDetails = document.getElementById('file-details');
const fileNameDisplay = document.getElementById('file-name');
const fileSizeDisplay = document.getElementById('file-size');
const filePagesDisplay = document.getElementById('file-pages');
const removeFileBtn = document.getElementById('remove-file');
const processBtn = document.getElementById('process-btn');
const progressContainer = document.getElementById('progress-container');
const progressFill = document.getElementById('progress-fill');
const progressStatus = document.getElementById('progress-status');

const rotationSelect = document.getElementById('rotation-angle');
const skipFirstCheckbox = document.getElementById('skip-first-page');
const skipLastCheckbox = document.getElementById('skip-last-page');
const autoSkipCheckbox = document.getElementById('auto-skip-single');
const rtlCheckbox = document.getElementById('rtl-order');
const rtlCard = document.getElementById('rtl-card');
const splitRatioInput = document.getElementById('split-ratio');
const splitRatioValue = document.getElementById('split-ratio-value');
const splitRatioReset = document.getElementById('split-ratio-reset');
const splitDirectionRadios = document.querySelectorAll('input[name="split-direction"]');

const previewPrevBtn = document.getElementById('preview-prev');
const previewNextBtn = document.getElementById('preview-next');

const preview = createPdfPreview({
  section: document.getElementById('preview-section'),
  canvas: document.getElementById('preview-canvas'),
  stage: document.getElementById('preview-stage'),
  cutLine: document.getElementById('preview-cut-line'),
  badge1: document.getElementById('preview-badge-1'),
  badge2: document.getElementById('preview-badge-2'),
  skipBanner: document.getElementById('preview-skip-banner'),
  pageInfo: document.getElementById('preview-page-info'),
  prevBtn: previewPrevBtn,
  nextBtn: previewNextBtn,
  errorEl: document.getElementById('preview-error'),
});

let currentFile = null;

function getOptions() {
  const splitDirection = document.querySelector('input[name="split-direction"]:checked').value;
  return {
    splitDirection,
    rotationAngle: parseInt(rotationSelect.value, 10) || 0,
    skipFirstPage: skipFirstCheckbox.checked,
    skipLastPage: skipLastCheckbox.checked,
    autoSkipSingle: autoSkipCheckbox.checked,
    rtlOrder: rtlCheckbox.checked,
    splitRatio: (parseInt(splitRatioInput.value, 10) || 50) / 100,
  };
}

function syncRtlAvailability() {
  const isHorizontal = getOptions().splitDirection === 'horizontal';
  rtlCheckbox.disabled = isHorizontal;
  rtlCard.classList.toggle('disabled', isHorizontal);
}

// Event Listeners for Upload
dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('active');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('active');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('active');
  const files = e.dataTransfer.files;
  if (files.length > 0) handleFile(files[0]);
});

fileInput.addEventListener('change', (e) => {
  if (e.target.files.length > 0) handleFile(e.target.files[0]);
});

removeFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  resetUpload();
});

async function handleFile(file) {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    alert('Por favor, selecione um arquivo PDF.');
    return;
  }

  currentFile = file;
  fileNameDisplay.textContent = file.name;
  fileSizeDisplay.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
  filePagesDisplay.classList.add('hidden');
  filePagesDisplay.textContent = '';

  dropZone.classList.add('hidden');
  fileDetails.classList.remove('hidden');
  processBtn.disabled = false;

  try {
    const buf = await file.arrayBuffer();
    const { numPages } = await preview.load(buf, getOptions());
    if (numPages > 0 && currentFile === file) {
      filePagesDisplay.textContent = `${numPages} ${numPages === 1 ? 'pág' : 'págs'}`;
      filePagesDisplay.classList.remove('hidden');
    }
  } catch (err) {
    console.error('Erro ao carregar pré-visualização:', err);
  }
}

function resetUpload() {
  currentFile = null;
  fileInput.value = '';
  preview.destroy();
  dropZone.classList.remove('hidden');
  fileDetails.classList.add('hidden');
  filePagesDisplay.classList.add('hidden');
  filePagesDisplay.textContent = '';
  processBtn.disabled = true;
  progressContainer.classList.add('hidden');
}

// Option & Preview Listeners
rotationSelect.addEventListener('change', () => {
  preview.render(getOptions());
});

splitDirectionRadios.forEach((radio) => {
  radio.addEventListener('change', () => {
    syncRtlAvailability();
    preview.updateOverlay(getOptions());
  });
});

[skipFirstCheckbox, skipLastCheckbox, autoSkipCheckbox, rtlCheckbox].forEach((el) => {
  el.addEventListener('change', () => {
    preview.updateOverlay(getOptions());
  });
});

splitRatioInput.addEventListener('input', () => {
  splitRatioValue.textContent = `${splitRatioInput.value}%`;
  preview.updateOverlay(getOptions());
});

splitRatioReset.addEventListener('click', () => {
  splitRatioInput.value = '50';
  splitRatioValue.textContent = '50%';
  preview.updateOverlay(getOptions());
});

previewPrevBtn.addEventListener('click', () => {
  preview.goToPage(preview.getCurrentPage() - 1, getOptions());
});

previewNextBtn.addEventListener('click', () => {
  preview.goToPage(preview.getCurrentPage() + 1, getOptions());
});

syncRtlAvailability();

// PDF Processing Logic
processBtn.addEventListener('click', async () => {
  if (!currentFile) return;

  try {
    processBtn.disabled = true;
    progressContainer.classList.remove('hidden');
    updateProgress(5, 'Preparando...');

    const arrayBuffer = await currentFile.arrayBuffer();
    const { pdfBytes, stats } = await processPdf(arrayBuffer, getOptions(), updateProgress);

    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `split_${currentFile.name}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    updateProgress(100, `Concluído! ${stats.inputPages} → ${stats.outputPages} páginas`);
    setTimeout(() => {
      processBtn.disabled = false;
    }, 2000);
  } catch (error) {
    console.error(error);
    alert('Erro ao processar o PDF: ' + error.message);
    processBtn.disabled = false;
    progressContainer.classList.add('hidden');
  }
});

function updateProgress(percent, status) {
  progressFill.style.width = `${percent}%`;
  progressStatus.textContent = status;
}
