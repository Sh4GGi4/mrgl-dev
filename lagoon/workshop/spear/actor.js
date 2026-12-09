(() => {
  const script = new URL(document.currentScript.src);
  const assets = new URL('.', script);
  const blinkSteps = [0,2,4,6,7,7,6,5,4,3,2,1,0];
  const between = (min, max) => min + Math.random() * (max-min);
  class SpearWorker extends HTMLElement {
    connectedCallback() {
      if (!this.shadowRoot) {
        this.attachShadow({mode:'open'});
        const style = document.createElement('style');
        style.textContent = `
          :host { display:block; pointer-events:none; }
          .pose,img { position:absolute; inset:0; display:block; width:100%; height:100%; }
          .stroke { left:0; top:24.21875%; width:100%; height:62.5%; }
          .eyelids { position:absolute; overflow:hidden; left:46.09375%; top:23.2421875%; width:15.494792%; height:12.890625%; }
          .eyelids img { height:800%; max-height:none; }
          [hidden] {display:none}
        `;
        this.stage=document.createElement('span');
        this.stage.className='pose';
        this.shadowRoot.append(style,this.stage);
        this.version=0;
        this.refresh=()=>this.update();
      }
      this.inView=true;
      this.motion=matchMedia('(prefers-reduced-motion: reduce)');
      this.motion.addEventListener('change',this.refresh);
      document.addEventListener('visibilitychange',this.refresh);
      this.theme=new MutationObserver(this.refresh);
      this.theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
      this.viewport=new IntersectionObserver(([entry])=>{
        this.inView=entry.isIntersecting;
        this.update();
      });
      this.viewport.observe(this);
      this.update();
    }
    disconnectedCallback() {
      this.theme.disconnect();
      this.viewport.disconnect();
      this.motion.removeEventListener('change',this.refresh);
      document.removeEventListener('visibilitychange',this.refresh);
      this.stopBlink();
      this.version++;
      this.state=undefined;
    }
    stopBlink() {
      clearTimeout(this.blinkTimer);
      cancelAnimationFrame(this.blinkFrame);
      if(this.eyelids) this.eyelids.hidden=true;
    }
    nextBlink(version,first) {
      this.blinkTimer=setTimeout(()=>{
        if(this.version!==version)return;
        const start=performance.now();
        const tick=now=>{
          if(this.version!==version)return;
          const i=Math.max(0,Math.floor((now-start)/18));
          if(i>=blinkSteps.length) {
            this.eyelids.hidden=true;
            this.nextBlink(version,false);
            return;
          }
          this.eyelids.hidden=false;
          this.eyelids.firstChild.style.transform='translateY('+(-12.5*blinkSteps[i])+'%)';
          this.blinkFrame=requestAnimationFrame(tick);
        };
        this.blinkFrame=requestAnimationFrame(tick);
      },first?between(4000,6200):between(8500,14500));
    }
    async update() {
      const theme=document.documentElement.dataset.theme==='dark'?'night':'day';
      const moving=this.inView && !document.hidden && !this.motion.matches && !this.hasAttribute('rest');
      const key=theme+(moving?'-loop':'-rest');
      if(key===this.state)return;
      this.state=key;
      this.stopBlink();
      const version=++this.version;
      const load=name=>{
        const image=new Image(), url=new URL(theme+'-'+name+'.webp',assets);
        url.search=script.search;
        image.alt='';
        image.className=name;
        if(name==='stroke') {
          const small=new URL(theme+'-stroke-480.webp',assets);
          small.search=script.search;
          image.sizes=this.closest('.shore-plate')?'max(192px, 16.8vw)':'min(70vw, 504px)';
          image.srcset=small.href+' 480w, '+url.href+' 768w';
        }
        image.src=url.href;
        return image;
      };
      const rest=load('rest');
      try {
        await rest.decode();
        if(this.version!==version)return;
        this.stage.replaceChildren(rest);
        if(!moving)return;
        const layers=[load('body'),load('stroke')];
        await Promise.all(layers.map(img=>img.decode()));
        if(this.version!==version)return;
        this.stage.replaceChildren(...layers);
        const atlas=load('eyelids');
        atlas.className='atlas';
        await atlas.decode();
        if(this.version!==version)return;
        this.eyelids=document.createElement('span');
        this.eyelids.className='eyelids';
        this.eyelids.hidden=true;
        this.eyelids.append(atlas);
        this.stage.append(this.eyelids);
        this.nextBlink(version,true);
      } catch {
        // Keep the most recent complete pose if a layer cannot be decoded.
      }
    }
    static get observedAttributes(){return ['rest'];}
    attributeChangedCallback(){if(this.isConnected && this.stage)this.update();}
  }
  customElements.define('spear-worker',SpearWorker);
})();
