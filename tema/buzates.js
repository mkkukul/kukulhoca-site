(function(){
  if(!window.v21Tema) return;
  const DRAG=[['1......1','.112211.','..2222..','...22...'],['...22...','.112211.','1..22..1','...22...']];
  let snow=[], embers=[], drags=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    snow=Array.from({length:mob?12:24},()=>({x:Math.random()*W,y:Math.random()*H,vy:14+Math.random()*18,r:1.5+Math.random()*1.5}));
    embers=Array.from({length:mob?10:20},()=>({x:Math.random()*W,y:H-Math.random()*H*0.5,vy:18+Math.random()*22,ph:Math.random()*6.28}));
    drags=Array.from({length:mob?1:2},(_,i)=>({a:i*3.14,rx:W*0.32,ry:42,cx:W*0.5,cy:78+i*24,fire:0}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Uzakta karlı buz duvarı silueti
    ctx.fillStyle=dk?'rgba(148,163,184,0.22)':'rgba(186,230,253,0.45)';
    ctx.fillRect(0,H-46,W,46);
    ctx.fillStyle='rgba(249,115,22,0.75)';
    for(let x=40;x<W;x+=140){ ctx.fillRect(x,H-54,4,8); }
    // Özgün piksel ejderhalar
    for(let i=0;i<drags.length;i++){
      const d=drags[i];
      if(!alan.statik){ d.a+=0.35*dt; }
      const dx=d.cx+Math.cos(d.a)*d.rx, dy=d.cy+Math.sin(d.a)*d.ry;
      if(!window.v21Tema.yasakMi(dx+8,dy+6,alan,18)){
        window.v21Tema.px(ctx,DRAG[Math.floor(t*4+i)%2],dx,dy,2,{'1':'#334155','2':'#DC2626'});
        if(!alan.statik&&Math.sin(t*0.5+i*2)>0.92){
          ctx.fillStyle='rgba(251,146,60,0.75)'; ctx.beginPath(); ctx.moveTo(dx+14,dy+6); ctx.lineTo(dx+38,dy+2); ctx.lineTo(dx+38,dy+12); ctx.fill();
        }
      }
    }
    // Kar (aşağı) + kıvılcımlar (yukarı)
    for(let i=0;i<snow.length;i++){
      const f=snow[i]; if(!alan.statik){ f.y+=f.vy*dt; if(f.y>H) f.y=-4; }
      ctx.fillStyle='rgba(224,242,254,0.6)'; ctx.fillRect(f.x,f.y,f.r,f.r);
    }
    for(let i=0;i<embers.length;i++){
      const e=embers[i]; if(!alan.statik){ e.y-=e.vy*dt; e.x+=Math.sin(t*2+e.ph)*8*dt; if(e.y<0){e.y=H;e.x=Math.random()*W;} }
      ctx.fillStyle='rgba(251,146,60,0.72)'; ctx.fillRect(e.x,e.y,2.2,2.2);
    }
  }
  window.v21Tema.kaydet({
    id:'buzates', ad:'Buz ve Ateş Krallığı', kartSinifi:'tm21-buzates',
    css:`.v19-card.tm21-buzates{background:linear-gradient(160deg,rgba(224,242,254,.86),rgba(255,237,213,.8))!important;border:2px solid rgba(56,189,248,.6)!important;box-shadow:inset 0 3px 16px rgba(249,115,22,.28),0 18px 40px rgba(15,23,42,.2)!important}
html[data-theme="dark"] .v19-card.tm21-buzates{background:linear-gradient(160deg,rgba(15,28,44,.9),rgba(42,20,16,.88))!important;border-color:rgba(249,115,22,.45)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{snow=[];embers=[];drags=[];}
  });
})();
