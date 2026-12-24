const $=(s,r=document)=>r.querySelector(s),all=[...document.querySelectorAll('.m')];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;

// ролики, которые крутятся сами: первый экран и слайд мультика
const hv=$('.hv video'),fv=$('video[data-loop]');
const loop=(v,hp)=>{
  const set=()=>{hp.classList.toggle('off',v.paused);hp.setAttribute('aria-label',v.paused?hp.dataset.play:hp.dataset.pause)};
  v.onplay=v.onpause=set;
  hp.onclick=()=>{if(!v.src)v.src=v.dataset.loop;v.paused?v.play().catch(()=>{}):v.pause()};
  if(calm){v.removeAttribute('autoplay');v.pause()}
  set();
};
if(hv)loop(hv,$('.hv .hp'));
if(fv){
  const hp=$('.film .hp');loop(fv,hp);
  let on=true;hp.addEventListener('click',()=>{on=!fv.paused}); // остановили кнопкой - сам больше не запускается
  if(!calm)new IntersectionObserver(([x])=>{
    if(!x.isIntersecting)fv.pause();
    else if(on&&!$('.lb').open){if(!fv.src)fv.src=fv.dataset.loop;fv.play().catch(()=>{})}
  },{threshold:.25}).observe(fv);
}

// немой просмотр при наведении мыши
if(matchMedia('(hover:hover) and (pointer:fine)').matches&&!calm){
  all.filter(m=>m.dataset.k==='v'&&!$('[data-loop]',m)).forEach(m=>{
    let t,v;
    const stop=()=>{clearTimeout(t);if(v){v.pause();v.removeAttribute('src');v.load();v.remove();v=null}};
    m.addEventListener('pointerenter',()=>{t=setTimeout(()=>{
      v=Object.assign(document.createElement('video'),{muted:true,loop:true,playsInline:true,src:m.dataset.src});
      v.style.opacity=0;v.onplaying=()=>{if(v)v.style.opacity=1};
      $('img',m).after(v);v.play().catch(()=>{});
    },180)});
    m.addEventListener('pointerleave',stop);m.addEventListener('click',stop);
  });
}

// просмотр во весь экран
const lb=$('.lb');
if(lb){
  const st=$('.st',lb),cap=$('.cap',lb);let i=0,was=false,fw=false,by=null;
  // без сброса источника закрытый ролик качается дальше и тормозит следующий
  const kill=()=>{const v=st.querySelector('video');if(v){v.pause();v.removeAttribute('src');v.load()}};
  const show=n=>{
    i=(n+all.length)%all.length;const m=all[i],f=m.parentElement;let el;
    kill();
    if(m.dataset.k==='v'){el=document.createElement('video');Object.assign(el,{controls:true,playsInline:true,autoplay:true,loop:false,poster:$('img',m).src,src:m.dataset.src})}
    else{el=new Image();el.alt=$('img',m).alt;el.src=m.dataset.src}
    if(m.dataset.sub){const t=document.createElement('track');Object.assign(t,{kind:'subtitles',srclang:'en',label:'English',default:true,src:m.dataset.sub});el.append(t);t.track.mode='showing'}
    el.width=m.dataset.w;el.height=m.dataset.h;st.replaceChildren(el);cap.textContent=$('b',f).textContent;
    if(m.dataset.k==='v')el.play().catch(()=>{});
  };
  all.forEach((m,n)=>m.addEventListener('click',()=>{was=hv&&!hv.paused;hv?.pause();fw=fv&&!fv.paused;fv?.pause();show(n);lb.showModal();document.documentElement.style.overflow='hidden'}));
  document.addEventListener('by',e=>{by=e.detail});
  $('.x',lb).onclick=()=>lb.close();$('.pv',lb).onclick=()=>show(i-1);$('.nx',lb).onclick=()=>show(i+1);
  st.onclick=e=>{if(e.target===st)lb.close()};
  lb.addEventListener('keydown',e=>{if(e.target.tagName==='VIDEO')return;if(e.key==='ArrowLeft')show(i-1);if(e.key==='ArrowRight')show(i+1)});
  let x0=null;st.addEventListener('touchstart',e=>{x0=e.target.tagName==='VIDEO'?null:e.touches[0].clientX},{passive:true});
  st.addEventListener('touchend',e=>{if(x0===null)return;const d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)show(i+(d<0?1:-1))});
  lb.addEventListener('close',()=>{kill();st.replaceChildren();document.documentElement.style.overflow='';(by||all[i]).focus({preventScroll:false});by=null;if(was)hv.play();if(fw)fv.play()});
}

// кнопка «Смотреть мультик»
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{all.find(m=>m.dataset.src.endsWith('/'+b.dataset.open+'.mp4'))?.click();document.dispatchEvent(new CustomEvent('by',{detail:b}))});
