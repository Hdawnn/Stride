try {
  var t = JSON.parse(localStorage.getItem('stride.settings') || '{}').theme;
  if (t && t !== 'auto') document.documentElement.dataset.theme = t;
} catch (e) {}
