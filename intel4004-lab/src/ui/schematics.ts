import {
  MCS4_CHIPS,
  MCS4_4004_MASK_ARTWORK_URL,
  MCS4_LICENSE_URL,
  type Mcs4ChipId,
  type Mcs4ChipReference
} from '../data/chipset.ts';

/** Viewer for the four SVG schematics bundled with the application. No runtime generation or network fetch is needed. */
export function initSchematicsViewer(): void {
  const chipButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-schematic-chip]')];
  const image = document.querySelector<HTMLImageElement>('#schematicImage');
  const imageViewport = document.querySelector<HTMLElement>('#schematicViewport');
  const imageFallback = document.querySelector<HTMLElement>('#schematicImageFallback');
  const imageLoading = document.querySelector<HTMLElement>('#schematicImageLoading');
  const chipTitle = document.querySelector<HTMLElement>('#schematicChipTitle');
  const chipRole = document.querySelector<HTMLElement>('#schematicChipRole');
  const chipCapacity = document.querySelector<HTMLElement>('#schematicChipCapacity');
  const chipProvenance = document.querySelector<HTMLElement>('#schematicChipProvenance');
  const chipAccuracy = document.querySelector<HTMLElement>('#schematicChipAccuracy');
  const chipFacts = document.querySelector<HTMLElement>('#schematicChipFacts');
  const vectorDownload = document.querySelector<HTMLAnchorElement>('#schematicImageSource');
  const originalSource = document.querySelector<HTMLAnchorElement>('#schematicOriginalSource');
  const fallbackSource = document.querySelector<HTMLAnchorElement>('#schematicFallbackSource');
  const manualSource = document.querySelector<HTMLAnchorElement>('#schematicManualSource');
  const zoomLabel = document.querySelector<HTMLOutputElement>('#schematicZoomLabel');
  const zoomIn = document.querySelector<HTMLButtonElement>('#schematicZoomIn');
  const zoomOut = document.querySelector<HTMLButtonElement>('#schematicZoomOut');
  const zoomFit = document.querySelector<HTMLButtonElement>('#schematicZoomFit');
  const zoomNative = document.querySelector<HTMLButtonElement>('#schematicZoomNative');
  const fullscreenButton = document.querySelector<HTMLButtonElement>('#schematicFullscreen');
  const vectorStatus = document.querySelector<HTMLElement>('#schematicVectorStatus');
  const caption = document.querySelector<HTMLElement>('#schematicImageCaption');
  const schematicPanel = document.querySelector<HTMLElement>('#schematicsPanel');

  if (!image || !imageViewport || !imageFallback || !imageLoading || !chipTitle || !chipRole || !chipCapacity || !chipProvenance || !chipAccuracy || !chipFacts || !vectorDownload || !originalSource || !fallbackSource || !manualSource || !zoomLabel || !zoomIn || !zoomOut || !zoomFit || !zoomNative || !fullscreenButton || !vectorStatus || !caption || !schematicPanel) return;

  let selectedChip: Mcs4ChipReference = MCS4_CHIPS[0];
  let zoom = 1;
  let fittedWidth = 0;
  let loadGeneration = 0;
  let panStart: { x: number; y: number; left: number; top: number; pointerId: number } | null = null;
  const MAX_ZOOM = 64;
  const MIN_ZOOM = 0.08;

  const updateDownloadLink = (): void => {
    vectorDownload.href = selectedChip.schematicSvg;
    vectorDownload.download = `intel-${selectedChip.id}-schematic.svg`;
    vectorDownload.textContent = 'DOWNLOAD SVG ↓';
  };

  const addFacts = (facts: readonly string[]): void => {
    chipFacts.replaceChildren();
    for (const fact of facts) {
      const item = document.createElement('li');
      item.textContent = fact;
      chipFacts.append(item);
    }
  };

  const updateZoomReadout = (): void => {
    const percent = Math.round(zoom * 100);
    zoomLabel.value = `${percent}%`;
    zoomLabel.textContent = `${percent}%`;
    zoomOut.disabled = zoom <= MIN_ZOOM;
    zoomIn.disabled = zoom >= MAX_ZOOM;
  };

  const renderZoom = (): void => {
    if (fittedWidth <= 0) return;
    image.style.width = `${Math.round(fittedWidth * zoom)}px`;
    image.style.maxWidth = 'none';
    image.style.height = 'auto';
    updateZoomReadout();
  };

  const fitToViewport = (): void => {
    if (!image.naturalWidth) return;
    const availableWidth = Math.max(280, imageViewport.clientWidth - 32);
    fittedWidth = Math.min(image.naturalWidth, availableWidth);
    zoom = 1;
    renderZoom();
    imageViewport.scrollLeft = 0;
    imageViewport.scrollTop = 0;
  };

  /** Zoom toward the cursor or viewport center without losing the point under it. */
  const setZoomAt = (next: number, clientX?: number, clientY?: number): void => {
    if (!image.naturalWidth || fittedWidth <= 0) return;
    const rect = image.getBoundingClientRect();
    const viewportRect = imageViewport.getBoundingClientRect();
    const anchorX = clientX ?? (viewportRect.left + viewportRect.width / 2);
    const anchorY = clientY ?? (viewportRect.top + viewportRect.height / 2);
    const fractionX = rect.width > 0 ? Math.max(0, Math.min(1, (anchorX - rect.left) / rect.width)) : 0.5;
    const fractionY = rect.height > 0 ? Math.max(0, Math.min(1, (anchorY - rect.top) / rect.height)) : 0.5;
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    renderZoom();
    requestAnimationFrame(() => {
      const newRect = image.getBoundingClientRect();
      imageViewport.scrollLeft += newRect.left + fractionX * newRect.width - anchorX;
      imageViewport.scrollTop += newRect.top + fractionY * newRect.height - anchorY;
    });
  };

  const showFallback = (): void => {
    imageLoading.hidden = true;
    image.hidden = true;
    imageFallback.hidden = false;
    vectorStatus.textContent = 'BUNDLED SVG COULD NOT BE LOADED';
    vectorStatus.classList.add('is-fallback');
    caption.textContent = `LOCAL SVG MISSING OR INVALID · INTEL ${selectedChip.id} · RE-EXTRACT THE COMPLETE PROJECT ZIP.`;
  };

  const loadSelectedImage = (resetZoom: boolean): void => {
    const chip = selectedChip;
    const generation = ++loadGeneration;
    imageFallback.hidden = true;
    imageLoading.hidden = false;
    image.hidden = true;
    if (resetZoom) {
      fittedWidth = 0;
      zoom = 1;
      imageViewport.scrollLeft = 0;
      imageViewport.scrollTop = 0;
    }
    vectorStatus.classList.remove('is-fallback');
    vectorStatus.textContent = 'LOADING BUNDLED SVG…';
    caption.textContent = `BUNDLED SOURCE-DERIVED SVG · INTEL ${chip.id} · ${chip.svgWidth.toLocaleString()} × ${chip.svgHeight.toLocaleString()} NATIVE UNITS.`;
    image.alt = `${chip.name} bundled source-derived vector schematic`;
    image.onload = () => {
      if (generation !== loadGeneration) return;
      imageLoading.hidden = true;
      imageFallback.hidden = true;
      image.hidden = false;
      fittedWidth = Math.min(image.naturalWidth || chip.svgWidth, Math.max(280, imageViewport.clientWidth - 32));
      if (resetZoom) zoom = 1;
      renderZoom();
      vectorStatus.classList.remove('is-fallback');
      vectorStatus.textContent = `LOCAL SVG · ${chip.svgWidth.toLocaleString()} × ${chip.svgHeight.toLocaleString()} · ${chip.svgObjects.toLocaleString()} EDITABLE GEOMETRY OBJECTS · NO RASTER EMBEDDED`;
    };
    image.onerror = () => {
      if (generation !== loadGeneration) return;
      showFallback();
    };
    image.src = chip.schematicSvg;
    updateDownloadLink();
  };

  const selectChip = (chipId: Mcs4ChipId): void => {
    const chip = MCS4_CHIPS.find((candidate) => candidate.id === chipId);
    if (!chip) return;
    selectedChip = chip;
    chipButtons.forEach((button) => {
      const active = button.dataset.schematicChip === chip.id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    chipTitle.textContent = chip.name;
    chipRole.textContent = chip.role;
    chipCapacity.textContent = chip.capacity;
    chipProvenance.textContent = chip.provenance;
    chipAccuracy.textContent = chip.accuracyNote;
    addFacts(chip.facts);
    originalSource.href = chip.schematicImage;
    fallbackSource.href = chip.schematicImage;
    manualSource.href = chip.manualPage;
    image.setAttribute('aria-label', `Intel ${chip.id} schematic viewer`);
    updateDownloadLink();
    loadSelectedImage(true);
  };

  chipButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const chipId = button.dataset.schematicChip as Mcs4ChipId | undefined;
      if (chipId) selectChip(chipId);
    });
  });

  zoomIn.addEventListener('click', () => setZoomAt(zoom * 1.5));
  zoomOut.addEventListener('click', () => setZoomAt(zoom / 1.5));
  zoomFit.addEventListener('click', fitToViewport);
  zoomNative.addEventListener('click', () => {
    if (!image.naturalWidth || !fittedWidth) return;
    setZoomAt(image.naturalWidth / fittedWidth);
  });

  imageViewport.addEventListener('wheel', (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoomAt(zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), event.clientX, event.clientY);
  }, { passive: false });

  imageViewport.addEventListener('pointerdown', (event: PointerEvent) => {
    if (event.button !== 0 || image.hidden) return;
    panStart = { x: event.clientX, y: event.clientY, left: imageViewport.scrollLeft, top: imageViewport.scrollTop, pointerId: event.pointerId };
    imageViewport.classList.add('is-panning');
    imageViewport.setPointerCapture(event.pointerId);
  });
  imageViewport.addEventListener('pointermove', (event: PointerEvent) => {
    if (!panStart || event.pointerId !== panStart.pointerId) return;
    imageViewport.scrollLeft = panStart.left - (event.clientX - panStart.x);
    imageViewport.scrollTop = panStart.top - (event.clientY - panStart.y);
  });
  const stopPan = (): void => {
    panStart = null;
    imageViewport.classList.remove('is-panning');
  };
  imageViewport.addEventListener('pointerup', stopPan);
  imageViewport.addEventListener('pointercancel', stopPan);
  imageViewport.addEventListener('lostpointercapture', stopPan);

  imageViewport.addEventListener('dblclick', (event: MouseEvent) => {
    if (image.hidden) return;
    setZoomAt(zoom < 2 ? zoom * 2 : 1, event.clientX, event.clientY);
  });

  fullscreenButton.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await imageViewport.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      vectorStatus.textContent = 'FULLSCREEN IS NOT AVAILABLE IN THIS BROWSER CONTEXT';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement === imageViewport ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
    requestAnimationFrame(() => {
      if (image.complete && image.naturalWidth) fitToViewport();
    });
  });

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (!schematicPanel.classList.contains('active')) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoomAt(zoom * 1.25);
    } else if (event.key === '-') {
      event.preventDefault();
      setZoomAt(zoom / 1.25);
    } else if (event.key === '0') {
      event.preventDefault();
      fitToViewport();
    } else if (event.key === '1') {
      event.preventDefault();
      if (image.naturalWidth && fittedWidth) setZoomAt(image.naturalWidth / fittedWidth);
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      void fullscreenButton.click();
    }
  });

  window.addEventListener('resize', () => {
    if (image.complete && image.naturalWidth && imageViewport.clientWidth > 0 && !document.fullscreenElement) fitToViewport();
  });
  document.addEventListener('lab:tabchange', (event: Event) => {
    const tabEvent = event as CustomEvent<string>;
    if (tabEvent.detail === 'schematics' && image.complete && image.naturalWidth) fitToViewport();
  });

  const maskLink = document.querySelector<HTMLAnchorElement>('#mcs4MaskArtworkLink');
  const licenseLink = document.querySelector<HTMLAnchorElement>('#mcs4LicenseLink');
  if (maskLink) maskLink.href = MCS4_4004_MASK_ARTWORK_URL;
  if (licenseLink) licenseLink.href = MCS4_LICENSE_URL;

  updateZoomReadout();
  selectChip(selectedChip.id);
}
