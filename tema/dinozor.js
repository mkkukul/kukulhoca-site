(function(){
  if(!window.v21Tema) return;
  const DINO=['.....11.','....1111','...11...','..1111..','1111111.','..1..1..'];
  const FLYER=['1.....1','.11111.','...1...'];
  let dinos=[], bugs=[], flyer={x:40,y:68,vx:22}, stompT=32, ripple=0, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    dinos=Array.from({length:mob?2:3},(_,i)=>({x:30+i*170,vx:(i%2?-1:1)*(9+i*3)}));
    bugs=Array.from({length:mob?8:16},()=>({x:Math.random()*W,y:Math.random()*H,ph:Math.random()*6.28}));
    flyer={x:40,y:64,vx:22}; stompT=30; ripple=0;
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Orman zemini ve ağaç siluetleri
    ctx.fillStyle=dk?'rgba(20,55,35,0.45)':'rgba(34,120,65,0.22)';
    ctx.fillRect(0,H-36,W,36);
    for(let i=0;i<dinos.length;i++){
      const d=dinos[i];
      if(!alan.statik){ d.x+=d.vx*dt; if(d.x<12||d.x>W-36) d.vx*=-1; }
      window.v21Tema.px(ctx,DINO,d.x,H-50,3,{'1':dk?'#4ADE80':'#15803D'});
    }
    if(!alan.statik){ flyer.x+=flyer.vx*dt; if(flyer.x>W+30) flyer.x=-30; }
    if(!window.v21Tema.yasakMi(flyer.x,flyer.y,alan,12)) window.v21Tema.px(ctx,FLYER,flyer.x,flyer.y+Math.sin(t*3)*4,2,{'1':dk?'#94A3B8':'#334155'});
    // Koyu modda ateş böcekleri
    if(dk){
      for(let i=0;i<bugs.length;i++){
        const b=bugs[i];
        ctx.fillStyle=`rgba(190,242,100,${0.25+0.55*(0.5+0.5*Math.sin(t*3+b.ph))})`;
        ctx.fillRect(b.x+Math.sin(t+b.ph)*8,b.y+Math.cos(t+b.ph)*6,2.5,2.5);
      }
    }
    // ~35 sn'de bir su bardağı dalgalanması + 2 px sarsıntı
    if(!alan.statik){
      stompT-=dt; if(stompT<=0){ ripple=1.6; stompT=34+Math.random()*10; }
      if(ripple>0){
        ripple=Math.max(0,ripple-dt);
        ctx.strokeStyle='rgba(56,189,248,0.65)'; ctx.lineWidth=1.5;
        ctx.beginPath(); ctx.ellipse(32,H-20,10+(1.6-ripple)*6,4+(1.6-ripple)*2,0,0,6.283); ctx.stroke();
      }
    }
  }
  window.v21Tema.kaydet({
    id:'dinozor', ad:'Dinozor Vadisi', kartSinifi:'tm21-dinozor',
    css:`.v19-card.tm21-dinozor{background:linear-gradient(155deg,rgba(240,253,244,.88),rgba(236,253,245,.82))!important;backdrop-filter:blur(8px);border:2px solid rgba(22,163,74,.55)!important}
html[data-theme="dark"] .v19-card.tm21-dinozor{background:linear-gradient(155deg,rgba(14,34,24,.9),rgba(16,28,22,.9))!important;border-color:rgba(74,222,128,.35)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{dinos=[];bugs=[];}
  });
})();
