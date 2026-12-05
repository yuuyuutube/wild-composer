(() => {
  if (window.location.protocol !== 'file:') return;

  const site = new URL('../', document.currentScript.src);
  const preview = new URL('http://127.0.0.1:4273/');
  function previewPage(url) {
    const path = url.pathname.slice(site.pathname.length);
    const page = path.endsWith('/') || path === '' ? path + 'index.html' : path;
    return new URL(page + url.search + url.hash, preview);
  }

  const message = document.createElement('aside');
  message.className = 'file-preview-notice';
  const open = document.createElement('a');
  open.href = previewPage(new URL(window.location.href));
  open.textContent = '開啟本機網站預覽';
  message.append('創作工具與聽測清單需要透過 HTTP 載入。', open);
  document.body.prepend(message);

  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.href);
    if (url.protocol === 'file:' && url.pathname.startsWith(site.pathname) &&
        (url.pathname.endsWith('.html') || url.pathname.endsWith('/'))) {
      link.href = previewPage(url);
    }
  }
})();
