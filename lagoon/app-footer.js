class LagoonAppFooter extends HTMLElement {
  connectedCallback() {
    const note = this.querySelector('.app-showcase');
    const tools = this.closest('.lagoon-scene').querySelector('.lagoon-tools');
    const example = note.querySelector('.app-example');
    const summary = example.querySelector('summary');
    const desktop = matchMedia('(min-width: 821px)');
    this.listeners = new AbortController();
    const options = { signal: this.listeners.signal };

    const placeNote = () => {
      example.open = false;
      const destination = desktop.matches ? this : tools;
      if (note.parentNode !== destination) destination.append(note);
    };
    placeNote();
    desktop.addEventListener('change', placeNote, options);

    document.addEventListener('click', event => {
      if (desktop.matches && example.open && !example.contains(event.target)) example.open = false;
    }, options);
    document.addEventListener('keydown', event => {
      if (desktop.matches && event.key === 'Escape' && example.open) {
        example.open = false;
        summary.focus({ preventScroll: true });
      }
    }, options);
  }

  disconnectedCallback() {
    this.listeners.abort();
  }
}

customElements.define('lagoon-app-footer', LagoonAppFooter);
