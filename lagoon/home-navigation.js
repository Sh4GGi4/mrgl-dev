const header = document.querySelector('.page-index .village > .top');
const burger = header.querySelector('.burger');

header.querySelectorAll('.dd').forEach((dropdown) => {
  const trigger = dropdown.querySelector('.nl');
  const restore = () => delete dropdown.dataset.dismissed;
  dropdown.addEventListener('pointerleave', () => {
    if (!dropdown.contains(document.activeElement)) restore();
  });
  dropdown.addEventListener('focusout', (event) => {
    if (!dropdown.contains(event.relatedTarget)) restore();
  });
  trigger.addEventListener('click', restore);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (burger.getAttribute('aria-expanded') === 'true') {
    burger.click();
    burger.focus();
    return;
  }
  header.querySelectorAll('.dd:is(:focus-within, :hover, .open)').forEach((dropdown) => {
    dropdown.classList.remove('open');
    if (dropdown.contains(document.activeElement)) dropdown.querySelector('.nl').focus();
    dropdown.dataset.dismissed = '';
  });
});
