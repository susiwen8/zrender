// The mode policy here belongs to the demo. HTMLText itself always stays live.
declare const zrender: typeof import('../src/all');
const el = (id:string) => document.getElementById(id)!;
const en = document.documentElement.lang === 'en';
const names = en ? ['North','East','South','West'] : ['北区','东区','南区','西区'];
const values = [70,55,84,62];
const zr = zrender.init(el('chart'), {devicePixelRatio:2});
const barHeight = (i:number) => values[i]*2.4;
const baseline = 310;
const width = 64, height = 34;
let revision=0;
let clicks=0;

function label(i:number, interactive:boolean) {
  const node=document.createElement(interactive ? 'button' : 'span');
  node.className='counter';
  node.textContent=String(values[i])+(interactive ? ' +' : '');
  if (interactive) node.setAttribute('aria-label',names[i]+' +1');
  return node;
}

// Rasterize in a temporary, inert canvas. Dispose before presenting the image.
async function snapshot(i:number) {
  const scratch=document.createElement('canvas');
  scratch.setAttribute('content','drawable');
  scratch.inert=true;
  scratch.width=width*2;
  scratch.height=height*2;
  scratch.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none;width:64px;height:34px';
  const ctx=scratch.getContext('2d')! as CanvasRenderingContext2D & {
    drawElementImage(node:HTMLElement,x:number,y:number,w:number,h:number):void;
  };
  const node=label(i,false);
  node.setAttribute('drawable','');
  node.style.cssText='position:absolute;left:0;top:0';
  scratch.append(node);
  const image=document.createElement('canvas');
  image.width=scratch.width;
  image.height=scratch.height;
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Canvas paint timeout')),5000);
      scratch.addEventListener('paint',()=>{
        clearTimeout(timer);
        try {
          ctx.drawElementImage(node,0,0,image.width,image.height);
          image.getContext('2d')!.drawImage(scratch,0,0);
          resolve();
        } catch(error) { reject(error); }
      },{once:true});
      document.body.append(scratch);
      (scratch as HTMLCanvasElement & {requestPaint?():void}).requestPaint?.();
    });
    return image;
  } finally {
    scratch.remove();
    scratch.width=scratch.height=0;
  }
}

async function draw() {
  const job=++revision;
  const mode=['live','snapshot'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'auto';
  const supported=zrender.supportsHTMLText();
  document.querySelectorAll('nav a').forEach(a=>{
    if (a.getAttribute('href')==='#'+mode) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  el('hint').textContent=!supported ? (en?'HTML-in-Canvas unavailable. Showing text.':'当前浏览器不支持 HTML-in-Canvas，已显示普通文字。')
    : mode==='snapshot' ? (en?'All four values are bitmaps. Switch to Auto or Live DOM to edit.':'四个数值都已绘制成位图。切换到 Auto 或 Live DOM 可以编辑。')
    : mode==='live' ? (en?'Inspect four canvas children. Click + or press Tab and Enter to edit.':'在 Canvas 下可以审查四个节点。点击 + 或按 Tab 和 Enter 更新数值。')
    : (en?'Two live buttons and two bitmaps. Try Tab and Enter.':'两个按钮保留真实节点，两个静态数值使用位图。试试 Tab 和 Enter。');
  zr.clear();
  const step=zr.getWidth()/4;
  const w=Math.min(70,step*.62);
  await Promise.all(values.map(async (value,i)=>{
    const x=step*(i+.5);
    const bar=new zrender.Rect({shape:{x:x-w/2,y:baseline-barHeight(i),width:w,height:barHeight(i),r:[7,7,0,0]},
      style:{fill:i%2 ? '#b7b0ed' : '#7968ed'}});
    zr.add(bar);
    zr.add(new zrender.Text({style:{x,y:baseline+12,text:names[i],align:'center',fill:'#535c79',font:'14px system-ui'}}));
    const pos={x:x-width/2,y:baseline-barHeight(i)-height-9};
    const interactive=i%2===0;
    if (supported && (mode==='snapshot' || (mode==='auto' && !interactive))) {
      const image=await snapshot(i);
      if (job===revision) zr.add(new zrender.Image({...pos,style:{image,width,height}}));
      return;
    }
    const node=label(i,interactive);
    const text=new zrender.HTMLText({...pos,style:{html:node,text:String(value),width,height}});
    if (interactive) node.onclick=()=>{
      values[i]=values[i]===100 ? 1 : values[i]+1;
      node.textContent=values[i]+' +';
      const shape={height:barHeight(i),y:baseline-barHeight(i)};
      const next={y:shape.y-height-9};
      bar.stopAnimation();
      text.stopAnimation();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        bar.setShape(shape);
        text.attr(next);
      } else {
        const motion={duration:280,easing:'cubicInOut' as const};
        bar.animateTo({shape},motion);
        text.animateTo(next,motion);
      }
      text.setStyle({text:String(values[i]),htmlRevision:++clicks});
      report();
    };
    zr.add(text);
  }));
  if (job!==revision) return;
  zr.refreshImmediately();
  if (!await zr.whenHTMLTextReady(5000)) throw Error('HTMLText paint timeout');
  if (job===revision) report();
}
function report() {
  const count=el('chart').querySelectorAll('canvas [drawable]').length;
  el('counts').textContent=zrender.supportsHTMLText()
    ? 'Live DOM '+count+'  ·  Snapshot '+(4-count)+'  ·  DOM click × '+clicks : 'Text';
}
function redraw() {
  draw().catch(err=>{el('counts').textContent=String(err);});
}
window.addEventListener('hashchange',redraw);
window.addEventListener('resize',()=>{zr.resize();redraw();});
redraw();
