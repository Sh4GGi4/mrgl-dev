const header = document.querySelector('.shore-nav');
const links = header.querySelector('.shore-links');
const menu = header.querySelector('.shore-menu');
const theme = header.querySelector('.shore-theme');
const compact = matchMedia(document.querySelector('link[data-shore-compact]').media);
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
theme.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('theme', next); } catch {}
  const url = new URL(location.href);
  if (url.searchParams.has('theme')) {
    url.searchParams.set('theme', next);
    history.replaceState(history.state, '', url);
  }
});
systemDark.addEventListener('change', restoreTheme);
window.addEventListener('storage', event => {
  if (event.key === 'theme' || event.key === null) restoreTheme();
});

let activeGroup = null;
const hoveredGroups = new Set();

function openGroup(selected) {
  activeGroup = selected;
  for (const button of groups) {
    const open = button === selected;
    button.setAttribute('aria-expanded', String(open));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
  }
}

for (const button of groups) {
  const group = button.closest('.shore-group');
  button.addEventListener('click', () => openGroup(activeGroup === button ? null : button));
  group.addEventListener('pointerenter', event => {
    if (compact.matches || event.pointerType !== 'mouse') return;
    hoveredGroups.add(group);
    const focusedLink = activeGroup?.closest('.shore-group').querySelector('.shore-submenu:focus-within');
    if (!focusedLink) openGroup(button);
  });
  group.addEventListener('pointerleave', event => {
    if (compact.matches || event.pointerType !== 'mouse') return;
    hoveredGroups.delete(group);
    if (activeGroup === button && !group.contains(document.activeElement)) openGroup(null);
  });
  group.addEventListener('focusout', event => {
    // In the stacked menu, closing on focusout moves the next button before its click.
    if (compact.matches) return;
    if (activeGroup === button && !group.contains(event.relatedTarget) && !hoveredGroups.has(group)) openGroup(null);
  });
}

function positionMenu() {
  links.style.setProperty('--shore-menu-top', Math.max(0, header.getBoundingClientRect().bottom) + 'px');
}
function collapse() {
  if (links.matches(':popover-open')) links.hidePopover();
  openGroup(null);
}
function setMode() {
  collapse();
  hoveredGroups.clear();
  if (compact.matches) links.setAttribute('popover', 'auto');
  else links.removeAttribute('popover');
  menu.setAttribute('aria-expanded', 'false');
}
setMode();
compact.addEventListener('change', setMode);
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
  if (compact.matches && !links.contains(event.target) && !menu.contains(event.target)) collapse();
});
window.addEventListener('scroll', () => {
  if (links.matches(':popover-open')) positionMenu();
}, {passive:true});
window.addEventListener('pageshow', event => {
  if (event.persisted) { collapse(); restoreTheme(); }
});

// Track travelled CSS pixels, independent of wheel events and input device.
if (header.hasAttribute('data-profession-nav')) {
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
    direction = 0;
  }
  function onScroll() {
    const y = readY();
    header.toggleAttribute('data-at-top', y <= nearTop);
    if (y <= nearTop || header.querySelector(':focus-visible, [aria-expanded="true"]')) {
      reveal();
      return;
    }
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
  window.addEventListener('pageshow', reveal);
}
