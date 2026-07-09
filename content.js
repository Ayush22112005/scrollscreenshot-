(function () {
  if (window.__scrollScreenshotLoaded) return;
  window.__scrollScreenshotLoaded = true;

  // ─── State ────────────────────────────────────────────────────────────────
  let isSelecting = false;
  let currentTarget = null;
  let shouldSyncToServer = false;

  // ─── Highlight overlay ────────────────────────────────────────────────────
  const overlay = document.createElement('div');
  overlay.style.cssText = [
    'position:fixed', 'pointer-events:none', 'z-index:2147483646',
    'border:2px solid #3b82f6', 'background:rgba(59,130,246,0.12)',
    'border-radius:4px', 'display:none', 'box-sizing:border-box',
    'transition:top .08s,left .08s,width .08s,height .08s',
  ].join(';');
  document.documentElement.appendChild(overlay);

  // ─── Helpers ──────────────────────────────────────────────────────────────
  function findScrollable(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      if (cur.nodeType !== Node.ELEMENT_NODE) { cur = cur.parentElement; continue; }
      const oy = window.getComputedStyle(cur).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 1) return cur;
      cur = cur.parentElement;
    }
    return document.documentElement; // fall back to full page scroll
  }

  function getRect(el) {
    if (el === document.documentElement) {
      return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    }
    return el.getBoundingClientRect();
  }

  function setScroll(el, top) {
    if (el === document.documentElement) window.scrollTo(0, top);
    else el.scrollTop = top;
  }

  function getScroll(el) {
    return el === document.documentElement ? window.scrollY : el.scrollTop;
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ─── Toast ────────────────────────────────────────────────────────────────
  function showToast(msg, isError = false) {
    let t = document.getElementById('__ss_toast');
    if (!t) {
      t = document.createElement('div');
      t.id = '__ss_toast';
      t.style.cssText = [
        'position:fixed', 'bottom:22px', 'right:22px', 'z-index:2147483647',
        'padding:10px 16px', 'border-radius:8px',
        'font:600 13px/1.4 system-ui,sans-serif',
        'box-shadow:0 4px 20px rgba(0,0,0,0.4)',
        'transition:opacity .2s',
      ].join(';');
      document.documentElement.appendChild(t);
    }
    t.style.background = isError ? '#dc2626' : '#1e293b';
    t.style.color = isError ? '#fef2f2' : '#f1f5f9';
    t.style.border = `1px solid ${isError ? '#b91c1c' : '#334155'}`;
    t.textContent = msg;
  }

  function hideToast() {
    const t = document.getElementById('__ss_toast');
    if (t) t.remove();
  }

  // ─── Screenshot request (background does the actual capture) ──────────────
  function requestCapture() {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ action: 'capture' }, (res) => {
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        if (res?.error) return reject(new Error(res.error));
        resolve(res.dataUrl);
      });
    });
  }

  // ─── Crop a strip from a full-viewport PNG ────────────────────────────────
  // skipTopPx: how many CSS pixels from the top of the element to skip (for the last segment)
  // heightPx:  how many CSS pixels tall the resulting strip should be
  function cropStrip(dataUrl, rect, dpr, skipTopPx, heightPx) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = Math.round(rect.width * dpr);
        const h = Math.round(heightPx * dpr);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(
          img,
          Math.round(rect.left * dpr),
          Math.round((rect.top + skipTopPx) * dpr),
          w, h,
          0, 0, w, h
        );
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = dataUrl;
    });
  }

  // ─── Stitch strips into one tall image and return Blob, base64, size ─────
  async function stitchStrips(dataUrls) {
    const images = await Promise.all(dataUrls.map(url => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.src = url;
    })));

    const width = images[0]?.width || 0;
    const totalHeight = images.reduce((s, img) => s + img.height, 0);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d');

    let y = 0;
    for (const img of images) { ctx.drawImage(img, 0, y); y += img.height; }

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    
    return { blob, dataUrl, width, height: totalHeight };
  }

  // ─── Main capture loop ────────────────────────────────────────────────────
  async function captureElement(el) {
    const rect       = getRect(el);
    const totalH     = el.scrollHeight;
    const viewH      = el === document.documentElement ? window.innerHeight : el.clientHeight;
    const dpr        = window.devicePixelRatio || 1;
    const savedScroll = getScroll(el);
    const totalSteps = Math.ceil(totalH / viewH);

    setScroll(el, 0);
    await sleep(250); // let the browser repaint

    const strips = [];
    let captured = 0;
    let step = 0;

    while (captured < totalH) {
      step++;
      showToast(`Capturing ${step} / ${totalSteps}…`);

      // How many NEW pixels does this capture contribute?
      const newPx   = Math.min(viewH, totalH - captured);
      // For the final (partial) segment the new content sits at the BOTTOM of the element.
      // Skip the already-seen top overlap so we don't duplicate it.
      const skipTop = viewH - newPx;

      const screenshot = await requestCapture();
      const strip      = await cropStrip(screenshot, rect, dpr, skipTop, newPx);
      strips.push(strip);

      captured += newPx;

      if (captured < totalH) {
        setScroll(el, captured);
        await sleep(220);
      }
    }

    // Restore original scroll position
    setScroll(el, savedScroll);

    showToast('Stitching image…');
    const result = await stitchStrips(strips);
    const blob = result.blob;
    const dataUrl = result.dataUrl;

    // Helper to download locally
    function triggerLocalDownload() {
      const ts  = new Date().toISOString().replace(/[T:]/g, '-').slice(0, 19);
      const url = URL.createObjectURL(blob);
      const a   = document.createElement('a');
      a.href     = url;
      a.download = `scroll-screenshot-${ts}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    triggerLocalDownload();

    if (shouldSyncToServer) {
      showToast('Syncing with dashboard...');
      try {
        const data = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({
            action: 'uploadScreenshot',
            payload: {
              imageData: dataUrl,
              width: result.width,
              height: result.height,
              title: document.title || 'Screenshot'
            }
          }, (res) => {
            if (chrome.runtime.lastError) {
              return reject(new Error(chrome.runtime.lastError.message));
            }
            if (res?.error) {
              return reject(new Error(res.error));
            }
            resolve(res.data);
          });
        });

        // Attempt to copy shareable URL to clipboard
        try {
          await navigator.clipboard.writeText(data.url);
          showToast('Saved & synced! Share link copied to clipboard.');
        } catch (clipErr) {
          showToast('Saved & synced! Link: ' + data.url);
        }
      } catch (err) {
        console.error('Failed to sync with local server:', err);
        showToast('Sync failed: ' + err.message, true);
      }
      setTimeout(hideToast, 3500);
    } else {
      hideToast();
      showToast('Done — screenshot saved!');
      setTimeout(hideToast, 2500);
    }
  }

  // ─── Selection mode event handlers ───────────────────────────────────────
  function onMouseMove(e) {
    if (!isSelecting) return;
    const target = findScrollable(e.target);
    currentTarget = target;
    const r = getRect(target);
    Object.assign(overlay.style, {
      display: 'block',
      left:    r.left   + 'px',
      top:     r.top    + 'px',
      width:   r.width  + 'px',
      height:  r.height + 'px',
    });
  }

  async function onClick(e) {
    if (!isSelecting) return;
    e.preventDefault();
    e.stopPropagation();
    exitSelectMode();

    if (!currentTarget) return;
    try {
      await captureElement(currentTarget);
    } catch (err) {
      showToast('Error: ' + err.message, true);
      setTimeout(hideToast, 3500);
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape' && isSelecting) {
      exitSelectMode();
      hideToast();
    }
  }

  function exitSelectMode() {
    isSelecting = false;
    overlay.style.display = 'none';
    document.body.style.cursor = '';
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click',     onClick,     true);
    document.removeEventListener('keydown',   onKeydown,   true);
  }

  // ─── Entry point (message from popup) ────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'startSelect') {
      isSelecting   = true;
      currentTarget = null;
      shouldSyncToServer = !!msg.syncToServer;
      document.body.style.cursor = 'crosshair';
      document.addEventListener('mousemove', onMouseMove, true);
      document.addEventListener('click',     onClick,     true);
      document.addEventListener('keydown',   onKeydown,   true);
      showToast('Hover over a scrollable area and click  |  ESC to cancel');
      sendResponse({ ok: true });
    }
  });

})();
