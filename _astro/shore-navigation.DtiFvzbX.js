const header = document.querySelector('.shore-nav');
const links = header.querySelector('.shore-links');
const menu = header.querySelector('.shore-menu');
const theme = header.querySelector('.shore-theme');
let compact = false;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const groups = [...links.querySelectorAll('.shore-expand')];
const root = document.documentElement;
let chosenTheme = root.dataset.theme;

function applyTheme(value) {
  chosenTheme = value;
  root.dataset.theme = value;
  theme.setAttribute('aria-pressed', String(value === 'dark'));
}

function restoreTheme() {
  try {
    const saved = localStorage.getItem('theme');
    applyTheme(saved === 'dark' || saved === 'light' ? saved : systemDark.matches ? 'dark' : 'light');
  } catch { applyTheme(chosenTheme); }
}

applyTheme(chosenTheme);
theme.addEventListener('click', event => {
  // Only animate intentional toggles, not page load or cross-tab updates.
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  theme.toggleAttribute('data-switching', event.detail > 0);
  applyTheme(next);
  try { localStorage.setItem('theme', next); } catch {}
  const url = new URL(location.href);
  if (url.searchParams.has('theme')) {
    url.searchParams.set('theme', next);
    history.replaceState(history.state, '', url);
  }
});
theme.addEventListener('animationend', () => theme.removeAttribute('data-switching'));
systemDark.addEventListener('change', restoreTheme);
window.addEventListener('storage', event => {
  if (event.key === 'theme' || event.key === null) restoreTheme();
});

let activeGroup = null;
let preview = false;
let hoverTimer;

function openGroup(selected, fromHover = false) {
  clearTimeout(hoverTimer);
  preview = fromHover;
  if (selected === activeGroup && selected) return;
  activeGroup = selected;
  for (const button of groups) {
    const open = button === selected;
    button.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    panel.inert = !open;
    panel.hidden = !open;
  }
}

for (const button of groups) {
  const group = button.closest('.shore-group');
  const submenu = group.querySelector('.shore-submenu');
  // A click confirms a hover preview. The next click dismisses it.
  button.addEventListener('click', () => openGroup(activeGroup === button && !preview ? null : button));
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    openGroup(button);
    const items = submenu.querySelectorAll('a');
    items[event.key === 'ArrowDown' ? 0 : items.length - 1]?.focus();
  });
  group.addEventListener('pointerenter', event => {
    if (compact || event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    if (activeGroup === button) return;
    // Crossing the navigation on the way to a link should not open a menu.
    hoverTimer = setTimeout(() => {
      if (!activeGroup?.closest('.shore-group').querySelector('.shore-submenu:focus-within')) {
        openGroup(button, true);
      }
    }, 100);
  });
  group.addEventListener('pointerleave', event => {
    if (compact || event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    if (activeGroup !== button) return;
    hoverTimer = setTimeout(() => {
      if (!group.contains(document.activeElement)) openGroup(null);
    }, 120);
  });
  group.addEventListener('focusout', event => {
    // In the stacked menu, closing on focusout moves the next button before its click.
    if (!compact && activeGroup === button && !group.contains(event.relatedTarget)) openGroup(null);
  });
}

function positionMenu() {
  links.style.setProperty('--shore-menu-top', Math.max(0, header.getBoundingClientRect().bottom) + 'px');
}
function collapse() {
  if (links.matches(':popover-open')) links.hidePopover();
  openGroup(null);
}
// The menu button is shown by the same CSS that switches the navigation layout.
function setMode() {
  const visible = menu.getClientRects().length > 0;
  if (compact === visible) return;
  compact = visible;
  collapse();
  if (compact) links.setAttribute('popover', 'auto');
  else links.removeAttribute('popover');
  menu.setAttribute('aria-expanded', 'false');
}
setMode();
new ResizeObserver(setMode).observe(menu);
links.addEventListener('beforetoggle', event => {
  const opening = event.newState === 'open';
  menu.setAttribute('aria-expanded', String(opening));
  if (opening) positionMenu();
  else openGroup(null);
});
links.addEventListener('toggle', () => {
  if (links.matches(':popover-open')) links.querySelector('a').focus({preventScroll:true});
});
links.addEventListener('click', event => {
  if (event.target.closest('a')) collapse();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  clearTimeout(hoverTimer);
  if (activeGroup) {
    event.preventDefault();
    const button = activeGroup;
    const group = button.closest('.shore-group');
    const restoreFocus = group.contains(document.activeElement);
    openGroup(null);
    if (restoreFocus) button.focus({preventScroll:true});
  } else if (links.matches(':popover-open')) {
    event.preventDefault();
    collapse();
    menu.focus({preventScroll:true});
  }
});
document.addEventListener('pointerdown', event => {
  if (!links.contains(event.target) && !menu.contains(event.target)) openGroup(null);
});
document.addEventListener('focusin', event => {
  if (compact && !links.contains(event.target) && !menu.contains(event.target)) collapse();
});
window.addEventListener('scroll', () => {
  if (links.matches(':popover-open')) positionMenu();
}, {passive:true});
window.addEventListener('pageshow', event => {
  if (event.persisted) { collapse(); restoreTheme(); }
});

// Track travelled CSS pixels, independent of wheel events and input device.
function enableScrollNavigation() {
  // Measure the full bar even while it is translated offscreen. It may
  // reappear during an upward jump, including after a viewport resize.
  const measureHeader = () => root.style.setProperty('--hh', header.offsetHeight + 'px');
  measureHeader();
  new ResizeObserver(measureHeader).observe(header);
  const hideAfter = 48;
  const showAfter = 300;
  const nearTop = 12;
  const readY = () => Math.max(0, Math.min(window.scrollY,
    document.documentElement.scrollHeight - window.innerHeight));
  let origin = readY();
  let last = origin;
  let direction = 0;

  function reveal() {
    header.removeAttribute('data-nav-away');
    origin = last = readY();
    header.toggleAttribute('data-at-top', last <= nearTop);
    direction = 0;
  }
  function onScroll() {
    const y = readY();
    if (y <= nearTop || header.querySelector(':focus-visible, [aria-expanded="true"]')) {
      reveal();
      return;
    }
    header.removeAttribute('data-at-top');
    const delta = y - last;
    // Ignore tiny reversals without losing slow continuous movement.
    if (Math.abs(delta) < 4) return;
    if (Math.sign(delta) !== direction) {
      direction = Math.sign(delta);
      origin = last;
    }
    last = y;
    if (direction > 0 && y - origin >= hideAfter) header.setAttribute('data-nav-away', '');
    if (direction < 0 && origin - y >= showAfter) reveal();
  }
  header.addEventListener('focusin', reveal);
  header.addEventListener('keydown', reveal);
  new MutationObserver(() => {
    if (header.querySelector('[aria-expanded="true"]')) reveal();
  }).observe(header, {subtree:true, attributes:true, attributeFilter:['aria-expanded']});
  window.addEventListener('scroll', onScroll, {passive:true});
  // A first pageshow may arrive after the user has already scrolled while
  // artwork loads. Only restore the bar on a back/forward cache return.
  window.addEventListener('pageshow', event => { if (event.persisted) reveal(); });
  reveal();
}

enableScrollNavigation();
