(function(){
  if(!window.v21Tema) return;
  const OWL=[['..1111..','.121121.','11133111','..1111..','..4444..'],['1..11..1','.121121.','..1331..','..1111..','..4444..']];
  const RIDER=['...11...','..1111..','..2222..','33333333','...2.2..'];
  const CANDLE=['..3..','.343.','..2..','..1..','..1..','..1..'];
  let candles=[], owls=[], riders=[], sparks=[], trail=[], ball={x:0,y:0,a:0,t:24}, env={x:0,y:0,a:0}, W=0, H=0, tIdx=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    candles=Array.from({length:mob?4:7},(_,i)=>({x:(W/(mob?5:8))*(i+1),y:54+(i%3)*18,ph:i*1.1}));
    owls=Array.from({length:mob?1:2},(_,i)=>({x:-40-i*180,y:76+i*42,vx:28+i*8,wait:8+i*12,drop:45+i*30}));
    riders=Array.from({length:mob?2:3},(_,i)=>({x:40+i*140,y:120+i*55,vx:(i%2?-1:1)*(22+i*5),ph:i*1.8}));
    sparks=Array.from({length:mob?12:26},()=>({x:Math.random()*W,y:Math.random()*H,ph:Math.random()*6.28,c:Math.random()<0.65?'#F59E0B':'#A855F7'}));
    trail=Array.from({length:36},()=>({x:0,y:0,a:0}));
  }
  function onMove(x,y){ trail[tIdx].x=x; trail[tIdx].y=y; trail[tIdx].a=0.9; tIdx=(tIdx+1)%trail.length; }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Uzakta özgün şato silueti (Hedef & Şehir dışında)
    if(!alan.hedefMod){
      ctx.fillStyle=dk?'rgba(15,23,42,0.45)':'rgba(55,48,80,0.14)';
      ctx.beginPath();
      ctx.moveTo(0,H); ctx.lineTo(0,H-55); ctx.lineTo(42,H-55); ctx.lineTo(52,H-95); ctx.lineTo(62,H-55);
      ctx.lineTo(105,H-55); ctx.lineTo(118,H-112); ctx.lineTo(132,H-55); ctx.lineTo(190,H-55);
      ctx.lineTo(205,H-85); ctx.lineTo(220,H-55); ctx.lineTo(W,H-55); ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
      ctx.fillStyle='rgba(251,191,36,'+(0.45+0.35*Math.sin(t*2.1))+')';
      ctx.fillRect(50,H-78,4,6); ctx.fillRect(116,H-92,4,7); ctx.fillRect(203,H-72,4,5);
    }
    // Yıldız ışıltıları
    for(let i=0;i<sparks.length;i++){
      const s=sparks[i], a=0.2+0.6*(0.5+0.5*Math.sin(t*2.5+s.ph));
      ctx.fillStyle=s.c; ctx.globalAlpha=a; ctx.fillRect(s.x,s.y,2,2);
    }
    ctx.globalAlpha=1;
    // Süzülen mumlar
    for(let i=0;i<candles.length;i++){
      const c=candles[i], cy=c.y+(alan.statik?0:Math.sin(t*1.4+c.ph)*4);
      if(dk){ const gr=ctx.createRadialGradient(c.x+5,cy+4,1,c.x+5,cy+4,16); gr.addColorStop(0,'rgba(251,191,36,0.32)'); gr.addColorStop(1,'rgba(251,191,36,0)'); ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(c.x+5,cy+4,16,0,6.283); ctx.fill(); }
      const flick=Math.floor(t*8+c.ph)%2?'#FDE047':'#FB923C';
      window.v21Tema.px(ctx,CANDLE,c.x,cy,2,{'1':'#FEF3C7','2':'#78350F','3':flick,'4':'#FFFFFF'});
    }
    // Mektup taşıyan baykuşlar
    for(let i=0;i<owls.length;i++){
      const o=owls[i];
      if(!alan.statik){
        if(o.wait>0){ o.wait-=dt; continue; }
        o.x+=o.vx*dt; o.drop-=dt;
        if(o.drop<=0&&o.x>W*0.3&&o.x<W*0.7){ env={x:o.x,y:o.y+12,a:2.0}; o.drop=55; }
        if(o.x>W+40){ o.x=-40; o.y=60+Math.random()*90; o.wait=14+Math.random()*10; }
      }
      if(!window.v21Tema.yasakMi(o.x+10,o.y+8,alan,16)){
        window.v21Tema.px(ctx,OWL[Math.floor(t*5+i)%2],o.x,o.y,2,{'1':'#B45309','2':'#FDE047','3':'#78350F','4':'#FEF9C3'});
      }
    }
    if(env.a>0){ if(!alan.statik) env.a=Math.max(0,env.a-dt); ctx.fillStyle=`rgba(254,243,199,${Math.min(1,env.a)})`; ctx.fillRect(env.x,env.y,10,7); ctx.fillStyle='#DC2626'; ctx.fillRect(env.x+4,env.y+2,2,2); }
    // Süpürgeli karakterler ve kanatlı altın top
    for(let i=0;i<riders.length;i++){
      const r=riders[i];
      if(!alan.statik){
        const nx=r.x+r.vx*dt, ny=r.y+Math.sin(t*1.5+r.ph)*12*dt;
        if(nx<14||nx>W-36) r.vx*=-1;
        if(window.v21Tema.yasakMi(nx+12,ny+8,alan,20)) r.vx*=-1;
        else { r.x=nx; r.y=Math.max(55,Math.min(H-65,ny)); }
      }
      window.v21Tema.px(ctx,RIDER,r.x,r.y,2,{'1':'#4C1D95','2':'#1E1B4B','3':'#B45309'});
    }
    if(!alan.statik){
      ball.t-=dt;
      if(ball.t<=0){ ball={x:W*0.2,y:H*0.25,a:4.5,t:28+Math.random()*14}; }
      if(ball.a>0){ ball.a-=dt; ball.x+=75*dt; ball.y+=Math.sin(t*10)*45*dt; ctx.fillStyle='#FACC15'; ctx.beginPath(); ctx.arc(ball.x,ball.y,3.5,0,6.283); ctx.fill(); ctx.fillStyle='rgba(255,255,255,0.75)'; ctx.fillRect(ball.x-7,ball.y-2,5,2); ctx.fillRect(ball.x+2,ball.y-2,5,2); }
    }
    // Asa ışıltı izi
    for(let i=0;i<trail.length;i++){
      const tr=trail[i]; if(tr.a<=0) continue;
      if(!alan.statik) tr.a=Math.max(0,tr.a-dt*1.9);
      ctx.fillStyle=`rgba(250,204,21,${tr.a})`; ctx.fillRect(tr.x,tr.y,3,3);
    }
  }
  window.v21Tema.kaydet({
    id:'buyu', ad:'Büyü Okulu', kartSinifi:'tm21-buyu',
    css:`.v19-card.tm21-buyu{background:linear-gradient(160deg,#FBF3DC,#F3E3BD)!important;color:#2E1D12!important;border:2px solid #C9A227!important;box-shadow:inset 0 0 28px rgba(120,70,25,.24),0 18px 42px rgba(45,25,10,.22)!important;animation:tm21PageOpen .55s ease-out}
.v19-card.tm21-buyu .v19-btn:hover{box-shadow:0 0 18px rgba(201,162,39,.65)!important}
html[data-theme="dark"] .v19-card.tm21-buyu{background:linear-gradient(160deg,#121D34,#1A1836)!important;color:#F8FAFC!important;border:2px solid #D4A359!important;box-shadow:inset 0 0 26px rgba(212,163,89,.16),0 20px 48px rgba(0,0,0,.55)!important}
@keyframes tm21PageOpen{from{opacity:.3;transform:scale(.97)}to{opacity:1;transform:none}}`,
    baslat:init, ciz:ciz, onPointer:onMove, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{candles=[];owls=[];riders=[];sparks=[];trail=[];}
  });
})();
