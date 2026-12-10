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
          .pose,img,canvas { position:absolute; inset:0; display:block; width:100%; height:100%; }
          .stroke { left:0; top:24.21875%; width:100%; height:62.5%; }
          video { position:absolute; inset:0; width:100%; height:100%; opacity:0; }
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
      this.releaseVideo();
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
    releaseVideo() {
      if (!this.video) return;
      this.pauseVideo();
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
      this.video = null;
    }
    pauseVideo() {
      if (!this.video) return;
      this.video.pause();
      if (this.videoFrame != null) this.video.cancelVideoFrameCallback(this.videoFrame);
      this.videoFrame = null;
    }
    makePlayer(theme) {
      const video = document.createElement('video');
      const screen = document.createElement('canvas');
      const scratch = document.createElement('canvas');
      const read = scratch.getContext('2d', {willReadFrequently:true});
      const draw = screen.getContext('2d');
      if (!draw || !read || !video.requestVideoFrameCallback || !video.canPlayType('video/mp4')) return;
      video.muted = true;
      video.playsInline = true;
      video.loop = true;
      const url = new URL(theme + '-motion.mp4', assets);
      url.search = script.search;
      video.src = url.href;
      screen.className = 'stroke';
      this.video = video;
      this.screen = screen;

      this.drawFrame = () => {
        if (video.paused || video.readyState < 2) return;
        const width = Math.min(video.videoWidth, Math.max(1, Math.round(this.clientWidth * devicePixelRatio)));
        const height = Math.max(1, Math.round(width * video.videoHeight / (2 * video.videoWidth)));
        if (screen.width !== width || screen.height !== height) {
          screen.width = scratch.width = width;
          screen.height = height;
          scratch.height = 2 * height;
        }
        // RGB and its matte are two halves of the same video frame.
        read.drawImage(video, 0, 0, width, height * 2);
        const frame = read.getImageData(0, 0, width, height * 2);
        const pixels = frame.data;
        const half = width * height * 4;
        for (let i = 0; i < half; i += 4) pixels[i + 3] = pixels[half + i];
        draw.putImageData(frame, 0, 0, 0, 0, width, height);
      };
    }
    async update() {
      const theme=document.documentElement.dataset.theme==='dark'?'night':'day';
      const moving=this.inView && !document.hidden && !this.motion.matches && !this.hasAttribute('rest');
      const key=theme+(moving?'-loop':'-rest');
      if(key===this.state)return;
      this.state=key;
      this.stopBlink();
      this.pauseVideo();
      const version=++this.version;
      if (this.artTheme !== theme) {
        this.releaseVideo();
        this.artTheme = theme;
        this.images = new Map();
        this.videoFailed = false;
      }
      const load=name=>{
        if (this.images.has(name)) return this.images.get(name);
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
        this.images.set(name,image);
        return image;
      };
      const rest=load('rest');
      try {
        await rest.decode();
        if(this.version!==version)return;
        this.stage.replaceChildren(rest);
        if(!moving)return;
        const body = load('body');
        await body.decode();
        if(this.version!==version)return;
        if (!this.video && !this.videoFailed) this.makePlayer(theme);
        if (this.video) {
          const video = this.video;
          this.stage.append(video);
          try {
            await video.play();
            if (this.version !== version) return;
            this.drawFrame();
            rest.replaceWith(body, this.screen);
            const tick = () => {
              if (this.version !== version) return;
              this.drawFrame();
              this.videoFrame = video.requestVideoFrameCallback(tick);
            };
            this.videoFrame = video.requestVideoFrameCallback(tick);
          } catch {
            if (this.version !== version) return;
            this.releaseVideo();
            this.videoFailed = true;
          }
        }
        if (!this.video) {
          const stroke = load('stroke');
          await stroke.decode();
          if(this.version!==version)return;
          this.stage.replaceChildren(body, stroke);
        }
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
