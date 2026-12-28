(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const uploadInput = $('#image-upload');
  const cameraInput = $('#camera-upload');
  const dropZone = $('#drop-zone');
  const emptyState = $('#empty-state');
  const imageState = $('#image-state');
  const previewCanvas = $('#preview-canvas');
  const previewContext = previewCanvas.getContext('2d', { willReadFrequently: true });
  const scanButton = $('#scan-button');
  const statusMessage = $('#scan-status');
  const progress = $('#ocr-progress');
  const textArea = $('#extracted-text');
  const copyButton = $('#copy-text');
  const textDownloadButton = $('#download-text');
  const imageDownloadButton = $('#download-image');
  const resetButton = $('#reset-adjustments');

  let sourceImage = null;
  let sourceUrl = '';
  let sourceName = 'inkback-page';
  let rotation = 0;
  let isScanning = false;
  let tesseractPromise = null;

  const adjustmentIds = ['brightness', 'contrast', 'crop-top', 'crop-right', 'crop-bottom', 'crop-left'];
  const defaults = { brightness: '100', contrast: '100', 'crop-top': '0', 'crop-right': '0', 'crop-bottom': '0', 'crop-left': '0' };

  function setStatus(message, kind = '') {
    statusMessage.textContent = message;
    statusMessage.classList.toggle('is-error', kind === 'error');
    statusMessage.classList.toggle('is-success', kind === 'success');
  }

  function safeBaseName(name) {
    const withoutExtension = name.replace(/\.[^.]+$/, '');
    const cleaned = withoutExtension.normalize('NFKD').replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 70);
    return cleaned || 'inkback-page';
  }

  function updateActionState() {
    const hasText = textArea.value.trim().length > 0;
    copyButton.disabled = !hasText;
    textDownloadButton.disabled = !hasText;
    $('#scan-to-write').disabled = !hasText;
    $('#scan-to-workbook').disabled = !hasText;

    imageDownloadButton.disabled = !sourceImage || isScanning;
    $('#analyse-scan').disabled = !sourceImage || isScanning;
    scanButton.disabled = !sourceImage || isScanning;
    resetButton.disabled = !sourceImage || isScanning;
    document.querySelectorAll('.scan-settings input, .scan-settings select, .icon-button, #replace-image').forEach(control => {
      control.disabled = !sourceImage || isScanning;
    });
    uploadInput.disabled = isScanning;
    cameraInput.disabled = isScanning;
    $('#camera-button').disabled = isScanning;
  }

  function resetAdjustments() {
    rotation = 0;
    adjustmentIds.forEach(id => { $(`#${id}`).value = defaults[id]; });
    $('#scan-mode').value = 'color';
    updateOutputs();
  }

  function updateOutputs() {
    adjustmentIds.forEach(id => {
      const output = $(`#${id}-value`);
      if (output) output.value = `${$(`#${id}`).value}%`;
    });
  }

  function makeAdjustedCanvas() {
    if (!sourceImage) return null;

    const maxDimension = 2200;
    const scale = Math.min(1, maxDimension / Math.max(sourceImage.naturalWidth, sourceImage.naturalHeight));
    const imageWidth = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
    const imageHeight = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
    const turns = ((rotation % 360) + 360) % 360;
    const sideways = turns === 90 || turns === 270;
    const oriented = document.createElement('canvas');
    oriented.width = sideways ? imageHeight : imageWidth;
    oriented.height = sideways ? imageWidth : imageHeight;
    const orientedContext = oriented.getContext('2d');

    if (turns === 90) {
      orientedContext.translate(oriented.width, 0);
      orientedContext.rotate(Math.PI / 2);
    } else if (turns === 180) {
      orientedContext.translate(oriented.width, oriented.height);
      orientedContext.rotate(Math.PI);
    } else if (turns === 270) {
      orientedContext.translate(0, oriented.height);
      orientedContext.rotate(-Math.PI / 2);
    }
    orientedContext.drawImage(sourceImage, 0, 0, imageWidth, imageHeight);

    const top = Number($('#crop-top').value) / 100;
    const right = Number($('#crop-right').value) / 100;
    const bottom = Number($('#crop-bottom').value) / 100;
    const left = Number($('#crop-left').value) / 100;
    const cropX = Math.floor(oriented.width * left);
    const cropY = Math.floor(oriented.height * top);
    const cropWidth = Math.max(1, Math.floor(oriented.width * (1 - left - right)));
    const cropHeight = Math.max(1, Math.floor(oriented.height * (1 - top - bottom)));
    const cleaned = document.createElement('canvas');
    cleaned.width = cropWidth;
    cleaned.height = cropHeight;
    const context = cleaned.getContext('2d', { willReadFrequently: true });
    const brightness = Number($('#brightness').value);
    const contrast = Number($('#contrast').value);
    const mode = $('#scan-mode').value;
    context.filter = `brightness(${brightness}%) contrast(${contrast}%)${mode === 'grayscale' ? ' grayscale(100%)' : ''}`;
    context.drawImage(oriented, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
    context.filter = 'none';

    if (mode === 'bw') {
      const pixels = context.getImageData(0, 0, cleaned.width, cleaned.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const luminance = .2126 * pixels.data[i] + .7152 * pixels.data[i + 1] + .0722 * pixels.data[i + 2];
        const value = luminance > 155 ? 255 : 0;
        pixels.data[i] = value;
        pixels.data[i + 1] = value;
        pixels.data[i + 2] = value;
      }
      context.putImageData(pixels, 0, 0);
    }

    return cleaned;
  }

  const review = $('#scan-review');
  const photo = $('#scan-photo');
  let reviewUrl, summary, selected;
  let latestText = '';

  function offerTranscript(text) {
    if (textArea.value.trim() && textArea.value !== latestText &&
        !window.confirm('Replace your edited words with the new scan?')) return false;
    latestText = text;
    textArea.value = text;
    return true;
  }
  function showDrill(item) {
    selected = item;
    $('#scan-observation').textContent = item.outline ? InkbackHighlights.describe(item) : item.issue;
    $('#scan-model').textContent = item.sample;
    $('#scan-how').textContent = item.how + ' ' + item.test;
  }
  const marks = InkbackHighlights.viewer(photo, $('#scan-marks'), $('#scan-zoom'), showDrill);

  function clearReview() {
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    reviewUrl = summary = selected = null;
    review.hidden = true;
    photo.removeAttribute('src');
    marks.set([]);
    $('#review-error').textContent = '';
  }

  async function analyseScan() {
    if (!sourceImage || isScanning) return;
    isScanning = true;
    updateActionState();
    clearReview();
    setStatus('Preparing the handwriting reader…');
    try {
      const blob = await new Promise(resolve => previewCanvas.toBlob(resolve));
      if (!blob) throw new Error('Try a smaller image.');
      const lines = await InkbackPage.prepare(blob);
      const { recognise } = await import('../recognition/reader.mjs');
      await recognise(lines, n => setStatus('Reading line ' + n + ' of ' + lines.length + '…'));
      const page = InkbackCoach.prepare(lines);
      const result = InkbackCoach.assess(page, '');
      summary = InkbackCoach.summary(page);
      reviewUrl = URL.createObjectURL(blob);
      photo.src = reviewUrl;
      await photo.decode();
      marks.set(InkbackHighlights.collect(page, result), result.spots.indexOf(result.issues[0]));
      if (!result.issues[0].token) showDrill(result.issues[0]);
      $('#scan-measures').textContent = 'Estimate ' + result.score + '/100 · Reading ' + page.reading +
        ' · Shapes ' + (page.shape ?? 'unscored') + ' · Alignment ' + page.steady;
      review.hidden = false;
      setStatus(offerTranscript(page.text) ? 'Review the marks and check the words below.' : 'Review ready. Your edited text is unchanged.');
      review.scrollIntoView({ block: 'start' });
    } catch (error) {
      clearReview();
      setStatus(/^(Too few|I couldn|Use a larger|This photo|Choose a|The reader)/.test(error.message)
        ? error.message : 'Could not read the handwriting. Try cropping closer or checking your connection.', 'error');
    } finally {
      isScanning = false;
      updateActionState();
    }
  }
  $('#analyse-scan').addEventListener('click', analyseScan);
  $('#review-journey').addEventListener('click', () => {
    if (!summary) return;
    try {
      const record = InkbackCoach.prioritise(summary, selected);
      sessionStorage.setItem('inkback:review', JSON.stringify({ ...record, source: 'scan' }));
      location.assign('../journey/?review=1');
    } catch {
      $('#review-error').textContent = 'Storage is unavailable. Open Journey and add your photo there.';
    }
  });

  function renderPreview() {
    clearReview();
    if (!sourceImage) return;
    const cleaned = makeAdjustedCanvas();
    previewCanvas.width = cleaned.width;
    previewCanvas.height = cleaned.height;
    previewContext.clearRect(0, 0, cleaned.width, cleaned.height);
    previewContext.drawImage(cleaned, 0, 0);
    updateActionState();
  }

  function loadImage(file) {
    if (!file || isScanning) return;
    clearReview();
    if (!file.type.startsWith('image/')) {
      setStatus('That file does not look like an image. Try a JPG, PNG, or another photo.', 'error');
      return;
    }

    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      sourceImage = image;
      sourceName = safeBaseName(file.name || 'inkback-page');
      resetAdjustments();
      $('#image-name').textContent = file.name || 'Photo ready';
      $('#image-name').title = file.name || 'Photo ready';
      emptyState.hidden = true;
      imageState.hidden = false;
      textArea.value = '';
      updateActionState();
      try {
        renderPreview();
        setStatus('Your photo is ready. Adjust it if you like, then read the page.');
      } catch (error) {
        sourceImage = null;
        imageState.hidden = true;
        emptyState.hidden = false;
        updateActionState();
        setStatus('This image is too large or could not be prepared. Try a smaller photo.', 'error');
      }
    };
    image.onerror = () => {
      sourceImage = null;
      imageState.hidden = true;
      emptyState.hidden = false;
      updateActionState();
      setStatus('We could not open that photo. Try a different image format or another picture.', 'error');
    };
    image.src = sourceUrl;
    uploadInput.value = '';
    cameraInput.value = '';
  }

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      script.async = true;
      script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR engine did not start.'));
      script.onerror = () => reject(new Error('Could not load the OCR engine. Check your connection and try again.'));
      document.head.append(script);
    }).catch(error => {
      tesseractPromise = null;
      throw error;
    });
    return tesseractPromise;
  }

  async function recognizeText() {
    if (!sourceImage || isScanning) return;
    isScanning = true;
    progress.hidden = false;
    progress.value = 0;
    setStatus('Getting the on-device reader ready…');
    updateActionState();
    let worker;
    try {
      const tesseract = await loadTesseract();
      const language = 'eng';
      worker = await tesseract.createWorker(language, 1, {
        logger: message => {
          if (message.status === 'loading language traineddata') {
            setStatus('Loading language data for this device…');
          } else if (message.status === 'recognizing text') {
            progress.value = message.progress || 0;
            setStatus(`Reading the page… ${Math.round((message.progress || 0) * 100)}%`);
          } else if (message.status === 'loading tesseract core') {
            setStatus('Loading the on-device reader…');
          }
        }
      });
      const cleaned = makeAdjustedCanvas();
      const result = await worker.recognize(cleaned);
      const recognized = (result.data.text || '').trim();
      if (recognized && !offerTranscript(recognized)) {
        setStatus('Your edited text is unchanged.');
      } else if (recognized) {
        setStatus('Scan ready. Read through the text and fix anything the page reader missed.', 'success');
        textArea.focus({ preventScroll: true });
      } else {
        setStatus('We did not find clear text this time. Try brighter light, a closer photo, or another page finish.');
      }
    } catch (error) {
      setStatus(error.message || 'The scan did not finish. Please try again.', 'error');
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch (_) { /* A finished worker can already be closed. */ }
      }
      isScanning = false;
      progress.hidden = true;
      updateActionState();
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyText() {
    const text = textArea.value.trim();
    if (!text) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        textArea.focus();
        textArea.select();
        if (!document.execCommand('copy')) throw new Error('Copy is not available in this browser.');
        textArea.setSelectionRange(textArea.value.length, textArea.value.length);
      }
      setStatus('Text copied. It is ready to paste wherever you like.', 'success');
    } catch (error) {
      setStatus('Could not copy automatically. Select the text above and copy it instead.', 'error');
    }
  }

  function downloadText() {
    const text = textArea.value.trim();
    if (!text) return;
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${sourceName}-text.txt`);
    setStatus('Your editable text file is ready to keep.', 'success');
  }

  function sendWords(tool) {
    const words = textArea.value.trim();
    if (!words) return;
    try {
      window.InkbackDrafts.send(tool, { message: words, source: 'scan' });
    } catch (error) {
      if (error instanceof RangeError) {
        setStatus(error.message + ' Keep a copy with Download text before shortening it.', 'error');
        textArea.focus();
        return;
      }
      textArea.focus();
      textArea.select();
      setStatus('This browser blocked the handoff. Your text is selected; copy it before opening the next tool.', 'error');
    }
  }

  function downloadImage() {
    const cleaned = makeAdjustedCanvas();
    if (!cleaned) return;
    cleaned.toBlob(blob => {
      if (!blob) {
        setStatus('The cleaned image could not be saved. Try a smaller photo.', 'error');
        return;
      }
      downloadBlob(blob, `${sourceName}-cleaned.png`);
      setStatus('Your cleaned page image is ready. The handwriting remains part of the image.', 'success');
    }, 'image/png');
  }

  uploadInput.addEventListener('change', event => loadImage(event.target.files[0]));
  cameraInput.addEventListener('change', event => loadImage(event.target.files[0]));
  $('#camera-button').addEventListener('click', () => cameraInput.click());
  $('#replace-image').addEventListener('click', () => uploadInput.click());
  scanButton.addEventListener('click', recognizeText);
  copyButton.addEventListener('click', copyText);
  textDownloadButton.addEventListener('click', downloadText);
  imageDownloadButton.addEventListener('click', downloadImage);
  $('#scan-to-write').addEventListener('click', () => sendWords('letter'));
  $('#scan-to-workbook').addEventListener('click', () => sendWords('workbook'));

  resetButton.addEventListener('click', () => {
    resetAdjustments();
    renderPreview();
    setStatus('Photo adjustments reset.');
  });

  $('#rotate-left').addEventListener('click', () => {
    rotation = (rotation + 270) % 360;
    renderPreview();
  });
  $('#rotate-right').addEventListener('click', () => {
    rotation = (rotation + 90) % 360;
    renderPreview();
  });

  [...adjustmentIds.map(id => $(`#${id}`)), $('#scan-mode')].forEach(control => {
    control.addEventListener('input', () => {
      updateOutputs();
      if (sourceImage) renderPreview();
    });
    control.addEventListener('change', () => {
      updateOutputs();
      if (sourceImage) renderPreview();
    });
  });

  textArea.addEventListener('input', updateActionState);

  dropZone.addEventListener('dragover', event => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  });
  dropZone.addEventListener('dragleave', event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
  });
  dropZone.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    loadImage(event.dataTransfer.files[0]);
  });
  dropZone.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target === dropZone) {
      event.preventDefault();
      uploadInput.click();
    }
  });
  window.addEventListener('beforeunload', () => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  });

  updateOutputs();
  updateActionState();
})();
