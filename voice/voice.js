'use strict';
// This file runs in a sandboxed renderer or a regular web page. Only the model is cached.
window.MRGLVoice=(()=>{
  const path=new URL('.',document.currentScript.src);
  const model=new URL('ru-0.22.zip',path).href;
  const web=location.protocol!=='file:';
  const limit=15;
  let engine, idle, active, available=false;
  const symbols={
    mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4"/>',
    stop:'<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" stroke="none"/>',
    cancel:'<path d="M6 6l12 12M6 18 18 6"/>'
  };
  function button(b,name,label){
    b.type='button';
    b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">'+symbols[name]+'</svg>';
  }
  function unload(){
    clearTimeout(idle);
    const old=engine;engine=null;
    old?.worker.terminate();
    old?.reject?.(Error('stopped'));
  }
  function task(message,timeout,transfer=[]){
    const instance=engine;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>bad(),timeout);
      function done(){
        clearTimeout(timer);
        instance.reject=null;
        instance.worker.onmessage=instance.worker.onerror=null;
      }
      function bad(){
        done();
        if(instance===engine)unload();
        reject(Error('engine'));
      }
      instance.reject=bad;
      instance.worker.onerror=bad;
      instance.worker.onmessage=({data})=>{
        if(data.error)return bad();
        done();resolve(data);
      };
      instance.worker.postMessage(message,transfer);
    });
  }
  async function prepare(){
    clearTimeout(idle);
    if(engine)return;
    engine={worker:new Worker(new URL('decode.js',path))};
    const result=await task({url:model},120000);
    if(!result.loaded)throw Error('engine');
    available=true;
  }
  function release(r){
    clearInterval(r.timer);
    cancelAnimationFrame(r.frame);r.resize?.disconnect();r.meter?.disconnect();
    clearTimeout(r.guard);
    r.stream?.getTracks().forEach(t=>t.stop());
    r.source?.disconnect();r.node?.disconnect();
    if(r.node)r.node.port.onmessage=null;
    if(r.ctx?.state!=='closed')r.ctx?.close().catch(()=>{});
    r.finish?.();
    r.chunks.length=0;
  }
  function normalize(s){
    // Repair split geographical names only in unambiguous forms.
    const t=s.trim().replace(/(^|\s)шторм град(е|а|у|ом)?(?=\s|$)/giu,'$1Штормград$2')
      .replace(/(^|\s)до золота зелья(?=\s|$)/giu,'$1до Златоземья')
      .replace(/(^|\s)в золото зелье(?=\s|$)/giu,'$1в Златоземье');
    return t.slice(0,1).toUpperCase()+t.slice(1);
  }
  function audio(r){
    const n=r.chunks.reduce((sum,c)=>sum+c.length,0);
    const samples=new Float32Array(n);
    let at=0;
    for(const c of r.chunks){samples.set(c,at);at+=c.length}
    const step=r.ctx.sampleRate/16000;
    const pcm=new Float32Array(Math.floor(n/step));
    let j=0,loud=0;
    for(let i=0;i<pcm.length;i++){
      const end=Math.min(n,Math.round((i+1)*step));
      let sum=0,start=j;
      while(j<end)sum+=samples[j++];
      const value=sum/Math.max(1,j-start);
      if(Math.abs(value)>.014)loud++;
      pcm[i]=value*32768;
    }
    return pcm.length>=5600&&loud>250?pcm:null;
  }
  function mount(input,{key=()=>true,autoSend,blocked=()=>false}={}){
    const form=input.form;
    const review=!autoSend;
    const send=form.querySelector('button[type=submit]');
    const mic=form.querySelector('#voice-help')||document.createElement('button');
    if(!mic.parentNode)send.before(mic);
    mic.classList.add('voice-mic');
    const cancel=document.createElement('button');
    cancel.className='voice-cancel';button(cancel,'cancel','Отменить запись (Esc)');
    const bar=document.createElement('div');
    bar.className='voice-strip';
    bar.innerHTML='<span role="status"></span><canvas aria-hidden="true" width="200" height="52"></canvas>';
    const label=bar.querySelector('span'),canvas=bar.querySelector('canvas'),pen=canvas.getContext('2d');
    const notice=web?document.querySelector('#voice-tip'):document.createElement('div');
    if(!web){
      notice.className='voice-notice';notice.setAttribute('role','status');
      notice.hidden=true;form.after(notice);
    }
    const message=web?notice.querySelector('#voice-info'):notice;
    const confirm=web?notice.querySelector('#start-dictation'):null;
    mic.before(bar);mic.after(cancel);
    const title=review?'Продиктовать вопрос':'Голосовой вопрос · после остановки отправится сразу';
    let run=null,errorTimer;
    function ui(stage=''){
      const recording=stage==='record';
      if(stage)form.dataset.voice=stage;
      else delete form.dataset.voice;
      bar.hidden=cancel.hidden=!stage;
      canvas.hidden=!recording;
      mic.disabled=stage?!recording:!!blocked();
      button(mic,recording?'stop':'mic',recording?(review?'Завершить диктовку':'Остановить и отправить'):title);
      label.textContent=({load:'Загружаю модель…',request:'Доступ к микрофону…',record:review?'Говори':'Отправлю сразу',decode:'Распознаю…'})[stage]||'';
      if(stage&&input===document.activeElement)mic.focus({preventScroll:true});
    }
    function hideInfo(){
      notice.hidden=true;clearTimeout(errorTimer);
      if(web){confirm.hidden=true;mic.setAttribute('aria-expanded','false')}
    }
    function info(text,install=false){
      hideInfo();message.textContent=text;notice.hidden=false;
      if(web){mic.setAttribute('aria-expanded','true');confirm.hidden=!install}
      if(!install)errorTimer=setTimeout(hideInfo,6500);
    }
    function reset(){
      const r=run;
      run=null;hideInfo();
      if(r){
        if(active===reset)active=null;
        if(engine?.reject)unload();
        release(r);idle=setTimeout(unload,60000);
      }
      ui();
    }
    function valid(r){
      if(r!==run)return false;
      if(!input.isConnected||key()!==r.key||blocked()||document.hidden||input.value!==r.original){reset();return false}
      return true;
    }
    function fail(r,text){
      if(!valid(r))return;
      reset();info(text);
    }
    // Paint on the display clock, not on audio packet arrival. The analyser
    // sees the latest microphone samples even between worklet messages.
    function visualize(r){
      const samples=new Float32Array(r.meter.fftSize);
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      const levels=[];
      let energy=0,previous=performance.now(),seconds=-1;
      let width=0,height=0,count=0,step=0,color='';
      const resize=()=>{
        width=canvas.clientWidth;height=canvas.clientHeight;
        if(!width||!height)return;
        const scale=Math.min(devicePixelRatio||1,3);
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        pen.setTransform(scale,0,0,scale,0,0);
        pen.lineCap='round';
        count=Math.max(4,Math.floor(width/4.5));
        step=width/count;
        pen.lineWidth=Math.min(2.65,step*.56);
        color=getComputedStyle(canvas).color;
      };
      r.resize=new ResizeObserver(resize);r.resize.observe(canvas);resize();
      function draw(t){
        if(!r.recording||r!==run)return;
        r.frame=requestAnimationFrame(draw);
        const elapsed=Math.max(0,Math.floor((t-r.t0)/1000));
        if(elapsed!==seconds){
          seconds=elapsed;
          label.textContent=(review?'Говори':'Сразу в чат')+' · 0:'+String(Math.min(seconds,limit)).padStart(2,'0');
        }
        if(!width||!height||reduced.matches)return;
        r.meter.getFloatTimeDomainData(samples);
        let sum=0;
        for(const x of samples)sum+=x*x;
        // A fast attack keeps consonants, a longer decay softens syllable gaps.
        const level=Math.min(1,Math.log1p(40*Math.max(0,Math.sqrt(sum/samples.length)-.003))/2.1);
        const dt=Math.max(0,Math.min(100,t-previous));previous=t;
        energy+=(level-energy)*(1-Math.exp(-dt/(level>energy?24:105)));
        levels.push([t,energy]);
        while(levels.length>2&&levels[1][0]<t-920)levels.shift();
        pen.clearRect(0,0,width,height);
        pen.strokeStyle=color;pen.beginPath();
        let k=0;
        for(let i=0;i<count;i++){
          const u=(i+.5)/count;
          const time=t-(1-u)*Math.min(860,count*33);
          while(k+1<levels.length&&levels[k+1][0]<time)k++;
          const [a,x]=levels[k],[b,y]=levels[k+1]||levels[k];
          const v=time<a?0:x+(y-x)*Math.min(1,(time-a)/Math.max(1,b-a));
          const edge=Math.min(1,u*7,(1-u)*7);
          const size=.25+v*(height*.45-1)*edge;
          const pos=(i+.5)*step;
          pen.moveTo(pos,height*.5-size);pen.lineTo(pos,height*.5+size);
        }
        pen.stroke();
      }
      r.frame=requestAnimationFrame(draw);
    }
    async function stop(){
      const r=run;
      if(!r?.recording||!valid(r))return;
      r.recording=false;clearInterval(r.timer);ui('decode');
      r.source.disconnect();
      r.stream.getTracks().forEach(t=>t.stop());
      await new Promise(resolve=>{
        r.finish=resolve;
        r.guard=setTimeout(resolve,200);
        r.node.port.postMessage('finish');
      });
      if(!valid(r))return;
      const pcm=audio(r);release(r);
      if(!pcm)return fail(r,'Не слышу речи. Попробуй ещё раз.');
      try{
        const result=await task({pcm},20000,[pcm.buffer]);
        if(!valid(r))return;
        const phrase=normalize(result.text);
        if(!phrase)return fail(r,'Не разобрал вопрос. Повтори или напиши его.');
        const value=review?[r.original.trimEnd(),phrase].filter(Boolean).join(' '):phrase;
        if(value.length>input.maxLength)return fail(r,'Вопрос слишком длинный. Попробуй короче.');
        reset();
        if(!review){autoSend(phrase);return}
        input.value=value;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus({preventScroll:true});input.setSelectionRange(value.length,value.length);
      }catch{fail(r,'Не удалось распознать речь. Попробуй ещё раз.')}
    }
    async function start(approved=false){
      if(run||blocked())return;
      active?.();hideInfo();
      if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode||!window.Worker||!window.DecompressionStream||!window.crypto?.subtle){
        info('Здесь диктовка недоступна. Можно ввести вопрос с клавиатуры.');return;
      }
      const r=run={key:key(),original:input.value,chunks:[]};
      active=reset;
      if(web&&!approved&&!available){
        const cached=await window.caches?.match(model).catch(()=>null);
        if(!valid(r))return;
        if(!cached){
          reset();info('Речь распознаётся на устройстве. Для первого запуска скачай русскую модель и движок (51 МБ).',true);
          confirm.textContent='Загрузить и начать';confirm.focus({preventScroll:true});return;
        }
      }
      let loading=true;
      try{
        ui('load');
        r.ctx=new AudioContext({sampleRate:16000});
        const ready=r.ctx.resume().catch(()=>{});
        await Promise.all([prepare(),r.ctx.audioWorklet.addModule(new URL('capture.js',path))]);
        if(!valid(r))return;
        loading=false;ui('request');
        const stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
        if(!valid(r)){stream.getTracks().forEach(t=>t.stop());return}
        r.stream=stream;
        r.guard=setTimeout(()=>fail(r,'Микрофон не отвечает. Повтори попытку.'),4500);
        await r.ctx.resume();await ready;
        if(!valid(r))return;
        clearTimeout(r.guard);
        r.source=r.ctx.createMediaStreamSource(stream);
        r.node=new AudioWorkletNode(r.ctx,'mrgl-mono',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
        r.node.port.onmessage=({data})=>{
          if(r!==run)return;
          if(!data){r.finish?.();return}
          if(r.chunks.length<128){r.chunks.push(data)}
        };
        r.node.onprocessorerror=()=>fail(r,'Не удалось записать звук. Попробуй ещё раз.');
        for(const track of stream.getTracks())track.onended=()=>fail(r,'Микрофон отключён. Проверь подключение.');
        r.meter=r.ctx.createAnalyser();r.meter.fftSize=512;
        r.source.connect(r.meter);r.meter.connect(r.node);r.node.connect(r.ctx.destination);
        r.recording=true;r.t0=performance.now();ui('record');visualize(r);
        r.timer=setInterval(()=>{if(valid(r)&&performance.now()-r.t0>=limit*1000)void stop()},100);
      }catch(e){
        const denied=['NotAllowedError','SecurityError'].includes(e.name);
        fail(r,loading?'Не удалось загрузить распознавание. Попробуй ещё раз.':denied?
          'Разреши доступ к микрофону или введи вопрос с клавиатуры.':'Микрофон недоступен. Проверь устройство и повтори.');
      }
    }
    mic.onclick=()=>{if(run)void stop();else if(web&&!notice.hidden&&!confirm.hidden)reset();else void start()};
    if(confirm)confirm.onclick=()=>void start(true);
    cancel.onclick=()=>{reset();input.focus({preventScroll:true})};
    ui();
    return {reset,busy:()=>!!run,update(){if(run)valid(run);else mic.disabled=!!blocked()},
      dispose(){if(run||input.isConnected)reset();clearTimeout(errorTimer)}};
  }
  document.addEventListener('keydown',e=>{
    if(!active||e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();active()}
    else if(e.key==='Enter'&&e.target.matches('textarea')){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)active?.()});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!active&&e.target.closest?.('#voice-tip'))e.target.closest('#voice-tip').hidden=true;
  });
  window.addEventListener('pagehide',()=>{active?.();unload()});
  return {mount};
})();
