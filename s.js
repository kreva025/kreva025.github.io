const $=(s,r=document)=>r.querySelector(s),all=[...document.querySelectorAll('.m')];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;

// ролики, которые крутятся сами: первый экран и слайд мультика
const hv=$('.hv video');
const loop=(v,hp)=>{
  const set=()=>{hp.classList.toggle('off',v.paused);hp.setAttribute('aria-label',v.paused?hp.dataset.play:hp.dataset.pause)};
  v.onplay=v.onpause=set;
  hp.onclick=()=>{v.paused?v.play().catch(()=>{}):v.pause()};
  if(calm){v.removeAttribute('autoplay');v.pause()}
  set();
};
if(hv)loop(hv,$('.hv .hp'));
// слайд с петлями: одна кнопка на все ролики слайда, играют только пока слайд на экране
const slides=[...document.querySelectorAll('.film,.duo')].map(sec=>{
  const vs=[...sec.querySelectorAll('video[data-loop]')],hp=$('.hp',sec),o={on:!calm,seen:false};
  o.sync=()=>{
    const go=o.on&&o.seen&&!$('.lb').open;
    hp.classList.toggle('off',!o.on);hp.setAttribute('aria-label',o.on?hp.dataset.pause:hp.dataset.play);
    vs.forEach(v=>{if(!go)return v.pause();if(!v.src)v.src=v.dataset.loop;v.play().catch(()=>{})});
  };
  hp.onclick=()=>{o.on=!o.on;o.sync()}; // остановили кнопкой - сам больше не запускается
  const in_=new Set(),io=new IntersectionObserver(es=>{es.forEach(x=>in_[x.isIntersecting?'add':'delete'](x.target));o.seen=in_.size>0;o.sync()},{threshold:.25});
  vs.forEach(v=>io.observe(v)); // на телефоне форматы стоят друг под другом: хватает любого на экране
  if(vs[1]){ // два формата одного ролика: каждый круг начинают вместе
    vs.forEach(v=>{v.loop=false});
    vs[0].addEventListener('ended',()=>{vs.forEach(v=>{v.currentTime=0});o.sync()});
  }
  o.sync();return o;
});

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
  const st=$('.st',lb),cap=$('.cap',lb);let i=0,was=false,by=null;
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
  all.forEach((m,n)=>m.addEventListener('click',()=>{was=hv&&!hv.paused;hv?.pause();show(n);lb.showModal();slides.forEach(o=>o.sync());document.documentElement.style.overflow='hidden'}));
  document.addEventListener('by',e=>{by=e.detail});
  $('.x',lb).onclick=()=>lb.close();$('.pv',lb).onclick=()=>show(i-1);$('.nx',lb).onclick=()=>show(i+1);
  st.onclick=e=>{if(e.target===st)lb.close()};
  lb.addEventListener('keydown',e=>{if(e.target.tagName==='VIDEO')return;if(e.key==='ArrowLeft')show(i-1);if(e.key==='ArrowRight')show(i+1)});
  let x0=null;st.addEventListener('touchstart',e=>{x0=e.target.tagName==='VIDEO'?null:e.touches[0].clientX},{passive:true});
  st.addEventListener('touchend',e=>{if(x0===null)return;const d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)show(i+(d<0?1:-1))});
  lb.addEventListener('close',()=>{kill();st.replaceChildren();document.documentElement.style.overflow='';(by||all[i]).focus({preventScroll:false});by=null;if(was)hv.play();slides.forEach(o=>o.sync())});
}

// кнопка «Смотреть мультик»
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{all.find(m=>m.dataset.src.endsWith('/'+b.dataset.open+'.mp4'))?.click();document.dispatchEvent(new CustomEvent('by',{detail:b}))});
