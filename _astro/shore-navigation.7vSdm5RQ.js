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
