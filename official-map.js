(() => {
  'use strict';
  const campus = document.getElementById('campus-mode');
  const official = document.getElementById('official-mode');
  const panel = document.getElementById('official-panel');
  const img = document.getElementById('official-image');
  const viewport = document.getElementById('official-scroll');
  const status = document.getElementById('official-status');
  let scale = 1;
  function zoom(value) {
    scale = Math.min(5, Math.max(1, value));
    img.style.width = `${scale * 100}%`;
    img.style.height = `${scale * 100}%`;
    if (scale === 1) viewport.scrollTo(0, 0);
    document.getElementById('official-minus').disabled = scale === 1;
    document.getElementById('official-plus').disabled = scale === 5;
  }
  function select(show) {
    panel.hidden = !show;
    campus.setAttribute('aria-pressed', String(!show));
    official.setAttribute('aria-pressed', String(show));
    document.body.classList.toggle('official-visible', show);
    if (show && !img.hasAttribute('src')) {
      status.textContent = '正在加载校方规划图…';
      img.src = './assets/official-campus.jpg';
    }
  }
  img.addEventListener('load', () => { status.textContent = '校方规划图 · 可放大并滚动查看'; });
  img.addEventListener('error', () => {
    status.textContent = '图片加载失败，点击“校方规划图”可重试';
    img.removeAttribute('src');
  });
  campus.addEventListener('click', () => select(false));
  official.addEventListener('click', () => select(true));
  document.getElementById('official-plus').addEventListener('click', () => zoom(scale + 0.5));
  document.getElementById('official-minus').addEventListener('click', () => zoom(scale - 0.5));
  document.getElementById('official-fit').addEventListener('click', () => zoom(1));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { select(false); campus.focus(); }
  });
  zoom(1);
})();
