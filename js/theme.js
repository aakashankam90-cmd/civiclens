(() => {
  const root = document.documentElement;
  const key = 'civiclens-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = null;
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark') preference = saved;
  } catch { /* The switch still works for this visit. */ }
  function applyTheme(theme) {
    root.dataset.theme = theme;
    const button = document.getElementById('theme-toggle');
    if (button) {
      const label = theme === 'dark' ? 'Light mode' : 'Dark mode';
      button.textContent = label;
      button.setAttribute('aria-label', 'Switch to ' + label.toLowerCase());
    }
  }
  applyTheme(preference || (system.matches ? 'dark' : 'light'));
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(root.dataset.theme);
    document.getElementById('theme-toggle')?.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(preference);
      try { localStorage.setItem(key, preference); } catch { /* Optional persistence. */ }
    });
  });
  system.addEventListener('change', () => {
    if (!preference) applyTheme(system.matches ? 'dark' : 'light');
  });
})();
