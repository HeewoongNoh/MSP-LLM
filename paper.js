// Paper-page behavior: result-table tabs and BibTeX copy. The demo lives in app.js.
(() => {
  const tabs = Array.from(document.querySelectorAll('[data-rtab]'));
  const select = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
      else if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
      else if (step) { e.preventDefault(); select(tabs[(i + step + tabs.length) % tabs.length], true); }
    });
  });

  const notify = (message) => {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('visible');
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => el.classList.remove('visible'), 2400);
  };
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {
      const area = document.createElement('textarea');
      area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.append(area); area.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      area.remove(); return ok;
    }
  };
  const bibButton = document.getElementById('copy-bibtex');
  if (bibButton) bibButton.addEventListener('click', async () => {
    const ok = await copyText(document.getElementById('bibtex').textContent);
    notify(ok ? 'BibTeX copied.' : 'Copy failed — select the text manually.');
  });
})();
