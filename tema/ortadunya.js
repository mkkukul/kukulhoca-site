(function(){
  if(!window.v21Tema) return;
  const HIKER=['..11..','.2222.','.2332.','..22..','..4.4.'];
  const BIRD=[['1....1','.1111.','..11..'],['..11..','.1111.','1....1']];
  let hikers=[], birds=[], embers=[], W=0, H=0, evening=false;
  function init(ctx,alan){
    W=alan.w; H=alan.h; evening=new Date().getHours()>=18;
    const mob=alan.mobil;
    hikers=Array.from({length:mob?2:4},(_,i)=>({x:30+i*36,y:H-34,vx:11}));
    birds=Array.from({length:mob?1:2},(_,i)=>({x:80+i*220,y:64+i*30,vx:16+i*5,ph:i*2}));
    embers=Array.from({length:mob?8:16},()=>({x:26+Math.random()*28,y:H-24-Math.random()*40,vy:12+Math.random()*16,ph:Math.random()*6.28}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu||evening;
    // Uzak karlı dağlar ve yeşil yuvarlak tepeler
    ctx.fillStyle=dk?'rgba(30,41,59,0.5)':'rgba(148,163,184,0.28)';
    ctx.beginPath(); ctx.moveTo(0,H-50); ctx.lineTo(W*0.2,H-125); ctx.lineTo(W*0.38,H-65); ctx.lineTo(W*0.62,H-135); ctx.lineTo(W*0.85,H-60); ctx.lineTo(W,H-95); ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
    ctx.fillStyle=dk?'rgba(20,60,40,0.55)':'rgba(74,148,88,0.34)';
    ctx.beginPath(); ctx.arc(W*0.22,H+20,110,Math.PI,0); ctx.arc(W*0.76,H+18,125,Math.PI,0); ctx.fill();
    // Yuvarlak kapılı küçük tepe evi
    ctx.fillStyle='#92400E'; ctx.beginPath(); ctx.arc(W*0.22,H-30,11,0,6.283); ctx.fill();
    ctx.fillStyle='#FDE047'; ctx.beginPath(); ctx.arc(W*0.22+18,H-32,4,0,6.283); ctx.fill();
    // Kesik harita yolu
    ctx.save(); ctx.setLineDash([6,5]); ctx.strokeStyle=dk?'rgba(217,179,108,0.4)':'rgba(120,70,25,0.45)';
    ctx.beginPath(); ctx.moveTo(10,H-20); ctx.quadraticCurveTo(W*0.5,H-32,W-10,H-18); ctx.stroke(); ctx.restore();
    // Yolcular
    for(let i=0;i<hikers.length;i++){
      const h=hikers[i];
      if(!alan.statik){ h.x+=h.vx*dt; if(h.x>W-24) h.x=16; }
      window.v21Tema.px(ctx,HIKER,h.x,h.y,2,{'1':'#FDE68A','2':'#166534','3':'#92400E','4':'#451A03'});
    }
    // Kartallar
    for(let i=0;i<birds.length;i++){
      const b=birds[i];
      if(!alan.statik){ b.x+=b.vx*dt; if(b.x>W+30) b.x=-30; }
      if(!window.v21Tema.yasakMi(b.x,b.y,alan,14)) window.v21Tema.px(ctx,BIRD[Math.floor(t*3+b.ph)%2],b.x,b.y+Math.sin(t+b.ph)*4,2,{'1':dk?'#CBD5E1':'#475569'});
    }
    // Akşam kamp ateşi kıvılcımları / gündüz kelebekler
    for(let i=0;i<embers.length;i++){
      const e=embers[i];
      if(!alan.statik){ e.y-=e.vy*dt; e.x+=Math.sin(t*2+e.ph)*6*dt; if(e.y<H-95){ e.y=H-18; e.x=22+Math.random()*30; } }
      ctx.fillStyle=evening?'#FB923C':'#FDE047'; ctx.globalAlpha=0.75; ctx.fillRect(e.x,e.y,2.5,2.5);
    }
    ctx.globalAlpha=1;
  }
  window.v21Tema.kaydet({
    id:'ortadunya', ad:'Orta Dünya Yolculuğu', kartSinifi:'tm21-ortadunya',
    css:`.v19-card.tm21-ortadunya{background:linear-gradient(155deg,#F7EFE0,#EDE0C8)!important;border:2px solid #B08D57!important;box-shadow:inset 0 0 22px rgba(101,67,33,.2),0 18px 40px rgba(35,45,25,.18)!important}
.v19-card.tm21-ortadunya .v19-btn:hover{box-shadow:0 0 0 3px rgba(212,163,89,.55),0 0 18px rgba(212,163,89,.5)!important}
html[data-theme="dark"] .v19-card.tm21-ortadunya{background:linear-gradient(155deg,#15201A,#1C1914)!important;border-color:#C9A227!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{hikers=[];birds=[];embers=[];}
  });
})();
