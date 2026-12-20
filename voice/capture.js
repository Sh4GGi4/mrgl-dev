// Pass mono PCM in small batches. Recording stops when the controller closes this context.
class Mono extends AudioWorkletProcessor {
  constructor(){
    super();
    this.samples=new Float32Array(2048);
    this.used=0;
    this.port.onmessage=()=>{
      if(this.used)this.port.postMessage(this.samples.slice(0,this.used));
      this.port.postMessage(null);
      this.done=true;
    };
  }
  process(inputs){
    if(this.done)return false;
    const channel=inputs[0]?.[0];
    if(!channel)return true;
    for(const x of channel){
      this.samples[this.used++]=x;
      if(this.used===this.samples.length){
        this.port.postMessage(this.samples,[this.samples.buffer]);
        this.samples=new Float32Array(2048);
        this.used=0;
      }
    }
    return true;
  }
}
registerProcessor('mrgl-mono',Mono);
