const rotationData = document.querySelector('#rotations');
if (rotationData) {
  const rotations = JSON.parse(rotationData.textContent);
  const buttons = Array.from(document.querySelectorAll('#play button'));
  const list = document.querySelector('#play ol');
  const template = list.firstElementChild.cloneNode(true);
  function showStage(index) {
    list.replaceChildren(...rotations[index].steps.map((step, i) => {
      const row = template.cloneNode(true);
      row.children[0].textContent = i + 1;
      row.children[1].textContent = step;
      return row;
    }));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => showStage(i)));
  document.querySelectorAll('[data-stage]').forEach(link => {
    link.addEventListener('click', () => showStage(Number(link.dataset.stage)));
  });
}
