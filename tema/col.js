(function(){
  if(!window.v21Tema) return;
  const CAMEL=['..11..','11111.','.1..1.'];
  let sand=[], waveT=36, waveX=-100, caravan=20, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    sand=Array.from({length:mob?16:34},()=>({x:Math.random()*W,y:Math.random()*H,vx:28+Math.random()*36,r:1.2+Math.random()*1.5}));
    waveT=35; waveX=-100; caravan=24;
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // İki güneş / koyu modda iki ay
    ctx.fillStyle=dk?'rgba(196,181,253,0.45)':'rgba(249,115,22,0.45)';
    ctx.beginPath(); ctx.arc(W*0.78,76,22,0,6.283); ctx.fill();
    ctx.fillStyle=dk?'rgba(147,197,253,0.35)':'rgba(253,224,71,0.42)';
    ctx.beginPath(); ctx.arc(W*0.85,96,11,0,6.283); ctx.fill();
    // Katmanlı kum tepeleri
    ctx.fillStyle=dk?'rgba(55,40,75,0.45)':'rgba(217,119,6,0.22)';
    ctx.beginPath(); ctx.moveTo(0,H); ctx.quadraticCurveTo(W*0.25,H-78,W*0.55,H-42); ctx.quadraticCurveTo(W*0.8,H-18,W,H-64); ctx.lineTo(W,H); ctx.fill();
    // ~40 sn'de bir uzakta kabaran kum dalgası izi
    if(!alan.statik){
      waveT-=dt; if(waveT<=0){ waveX=0; waveT=40; }
      if(waveX>=0&&waveX<W+40){ waveX+=60*dt; ctx.strokeStyle=dk?'rgba(251,191,36,0.45)':'rgba(180,83,9,0.55)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(waveX,H-44,14,Math.PI,0); ctx.stroke(); }
      caravan+=8*dt; if(caravan>W-20) caravan=12;
    }
    window.v21Tema.px(ctx,CAMEL,caravan,H-30,2,{'1':dk?'#FDE68A':'#78350F'});
    window.v21Tema.px(ctx,CAMEL,caravan-18,H-29,2,{'1':dk?'#FDE68A':'#78350F'});
    // Yatay savrulan kum parçacıkları
    for(let i=0;i<sand.length;i++){
      const s=sand[i];
      if(!alan.statik){ s.x+=s.vx*dt; if(s.x>W+6){ s.x=-6; s.y=Math.random()*H; } }
      ctx.fillStyle=dk?'rgba(253,230,138,0.28)':'rgba(180,83,9,0.3)';
      ctx.fillRect(s.x,s.y,s.r*2.4,s.r);
    }
  }
  window.v21Tema.kaydet({
    id:'col', ad:'Çöl Gezegeni', kartSinifi:'tm21-col',
    css:`.v19-card.tm21-col{background:linear-gradient(155deg,rgba(254,243,199,.86),rgba(253,230,138,.76))!important;backdrop-filter:blur(8px);border:1.5px solid rgba(217,119,6,.55)!important}
html[data-theme="dark"] .v19-card.tm21-col{background:linear-gradient(155deg,rgba(36,24,48,.88),rgba(44,28,20,.88))!important;border-color:rgba(245,158,11,.42)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{sand=[];}
  });
})();
