const ERP_INJECT_SCRIPT = `
(() => {
  if (window.__growLedgerDesktopInjected) return;
  window.__growLedgerDesktopInjected = true;

  const api = window.electronAPI;
  if (!api?.previewPdf || !api?.printPage) return;

  window.print = () => {
    api.printPage();
  };

  const blobRegistry = new Map();

  async function looksLikePdf(blob) {
    if (blob.type && blob.type.includes('pdf')) return true;
    const header = await blob.slice(0, 4).text();
    return header.startsWith('%PDF');
  }

  async function sendBlobToPreview(blob, filename) {
    const buffer = await blob.arrayBuffer();
    await api.previewPdf(buffer, filename || 'document.pdf');
  }

  const originalCreateObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (obj) => {
    const url = originalCreateObjectURL(obj);
    if (obj instanceof Blob) {
      blobRegistry.set(url, obj);
    }
    return url;
  };

  const originalRevokeObjectURL = URL.revokeObjectURL.bind(URL);
  URL.revokeObjectURL = (url) => {
    blobRegistry.delete(url);
    originalRevokeObjectURL(url);
  };

  async function handlePdfAnchor(anchor) {
    if (!anchor?.href?.startsWith('blob:')) return false;

    let blob = blobRegistry.get(anchor.href);

    if (!blob) {
      try {
        const response = await fetch(anchor.href);
        blob = await response.blob();
      } catch (error) {
        console.error('PDF blob fetch failed:', error);
        return false;
      }
    }

    if (!(await looksLikePdf(blob))) return false;

    const filename = anchor.getAttribute('download') || 'document.pdf';
    await sendBlobToPreview(blob, filename);
    return true;
  }

  document.addEventListener(
    'click',
    async (event) => {
      const anchor = event.target.closest('a[href^="blob:"]');
      if (!anchor) return;

      const handled = await handlePdfAnchor(anchor);
      if (handled) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function clickOverride() {
    if (this.href?.startsWith('blob:')) {
      const blob = blobRegistry.get(this.href);
      if (blob) {
        looksLikePdf(blob).then(async (isPdf) => {
          if (isPdf) {
            await sendBlobToPreview(
              blob,
              this.getAttribute('download') || 'document.pdf',
            );
          } else {
            originalAnchorClick.call(this);
          }
        });
        return;
      }
    }

    originalAnchorClick.call(this);
  };

  const originalOpen = window.open.bind(window);
  window.open = (url, ...args) => {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      const blob = blobRegistry.get(url);
      if (blob) {
        looksLikePdf(blob).then(async (isPdf) => {
          if (isPdf) await sendBlobToPreview(blob, 'document.pdf');
        });
        return null;
      }
    }

    return originalOpen(url, ...args);
  };
})();
`

function getErpInjectScript() {
  return ERP_INJECT_SCRIPT
}

module.exports = {
  getErpInjectScript,
}
