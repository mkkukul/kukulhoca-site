(function(){
  if(!window.v21Tema) return;
  let pins=[], lens={x:80,y:120,a:0}, steps=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h;
    pins=[[40,76],[112,118],[58,185],[W-56,82],[W-92,165]];
    lens={x:64,y:110,a:0};
    steps=Array.from({length:8},(_,i)=>({x:26+i*36,y:H-24+(i%2?-4:4),a:0}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Kırmızı iple bağlı mantar pano notları
    ctx.strokeStyle='rgba(220,38,38,0.55)'; ctx.lineWidth=1.3;
    ctx.beginPath();
    for(let i=0;i<pins.length-1;i++){ ctx.moveTo(pins[i][0],pins[i][1]); ctx.lineTo(pins[i+1][0],pins[i+1][1]); }
    ctx.stroke();
    for(let i=0;i<pins.length;i++){
      const [px,py]=pins[i];
      ctx.fillStyle=dk?'rgba(254,243,199,0.22)':'rgba(254,243,199,0.75)';
      ctx.fillRect(px-12,py-8,24,18);
      ctx.fillStyle='#DC2626'; ctx.beginPath(); ctx.arc(px,py-6,2.5,0,6.283); ctx.fill();
    }
    // Gezinen büyüteç
    if(!alan.statik){ lens.a+=0.55*dt; lens.x=64+Math.cos(lens.a)*34; lens.y=130+Math.sin(lens.a*0.8)*42; }
    if(!window.v21Tema.yasakMi(lens.x,lens.y,alan,22)){
      ctx.save(); ctx.strokeStyle=dk?'#FDE68A':'#78350F'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(lens.x,lens.y,14,0,6.283); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lens.x+10,lens.y+10); ctx.lineTo(lens.x+20,lens.y+20); ctx.stroke(); ctx.restore();
    }
    // Kart kenarında yürüyen küçük ayak izleri
    const active=Math.floor(t*1.6)%steps.length;
    for(let i=0;i<steps.length;i++){
      const dist=(active-i+steps.length)%steps.length;
      if(dist>3) continue;
      ctx.fillStyle=`rgba(120,53,15,${(1-dist/4)*0.55})`;
      ctx.beginPath(); ctx.ellipse(steps[i].x,steps[i].y,5,2.5,0,0,6.283); ctx.fill();
    }
  }
  window.v21Tema.kaydet({
    id:'dedektif', ad:'Dedektif Masası', kartSinifi:'tm21-dedektif',
    css:`.v19-card.tm21-dedektif{background:linear-gradient(155deg,#FAF3E3,#EFE3C8)!important;color:#271B12!important;border:2px solid #78350F!important;box-shadow:0 16px 36px rgba(45,28,15,.22)!important}
html[data-theme="dark"] .v19-card.tm21-dedektif{background:linear-gradient(155deg,#1E1A16,#141210)!important;color:#F5EFE6!important;border-color:#A16207!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;pins=[[40,76],[112,118],[58,185],[W-56,82],[W-92,165]];}, durdur:()=>{pins=[];steps=[];}
  });
})();
