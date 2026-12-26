(function(){
  if(!window.v21Tema) return;
  const BFLY=[['1.1.1','11211','.1.1.'],['.1.1.','11211','1.1.1']];
  const WALK=[['..11..','.2222.','..33..','.3..3.'],['..11..','.2222.','..33..','..33..']];
  let petals=[], bugs=[], walkers=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    petals=Array.from({length:mob?14:28},()=>({x:Math.random()*W,y:Math.random()*H,r:2+Math.random()*2.5,vx:10+Math.random()*14,vy:12+Math.random()*16,ph:Math.random()*6.28,c:Math.random()<0.5?'#F9A8D4':'#FDE68A'}));
    bugs=Array.from({length:mob?2:4},(_,i)=>({x:50+Math.random()*(W-100),y:60+Math.random()*(H-140),vx:16+Math.random()*10,ph:i*1.7,c:i%2?'#F472B6':'#38BDF8'}));
    walkers=Array.from({length:mob?2:3},(_,i)=>({x:30+i*120,y:H-42,vx:14+i*3,ph:i}));
  }
  function ciz(ctx,dt,t,alan){
    for(let i=0;i<petals.length;i++){
      const p=petals[i];
      if(!alan.statik){ p.x+=p.vx*dt+Math.sin(t+p.ph)*8*dt; p.y+=p.vy*dt; if(p.y>H+8){p.y=-8;p.x=Math.random()*W;} if(p.x>W+8)p.x=-8; }
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(t+p.ph);
      ctx.fillStyle=p.c; ctx.globalAlpha=alan.koyu?0.55:0.75;
      ctx.beginPath(); ctx.ellipse(0,0,p.r*1.4,p.r*0.7,0,0,6.283); ctx.fill(); ctx.restore();
    }
    for(let i=0;i<bugs.length;i++){
      const b=bugs[i];
      if(!alan.statik){
        const nx=b.x+b.vx*dt, ny=b.y+Math.sin(t*2.4+b.ph)*16*dt;
        if(nx<16||nx>W-26) b.vx*=-1;
        if(!window.v21Tema.yasakMi(nx,ny,alan,16)){ b.x=nx; b.y=Math.max(40,Math.min(H-50,ny)); } else b.vx*=-1;
      }
      window.v21Tema.px(ctx,BFLY[Math.floor(t*6+b.ph)%2],b.x,b.y,2,{'1':b.c,'2':'#1E293B'});
    }
    for(let i=0;i<walkers.length;i++){
      const wk=walkers[i];
      if(!alan.statik){ wk.x+=wk.vx*dt; if(wk.x>W-24||wk.x<12) wk.vx*=-1; }
      window.v21Tema.px(ctx,WALK[Math.floor(t*4+wk.ph)%2],wk.x,H-36,3,{'1':'#FDE68A','2':'#10B981','3':'#1E3A8A'});
    }
  }
  window.v21Tema.kaydet({
    id:'ilkbahar', ad:'İlkbahar', kartSinifi:'tm21-ilkbahar',
    css:`.v19-card.tm21-ilkbahar{background:linear-gradient(155deg,rgba(236,253,245,.86),rgba(253,242,248,.82))!important;backdrop-filter:blur(10px);border:1.5px solid rgba(167,243,208,.75)!important}
html[data-theme="dark"] .v19-card.tm21-ilkbahar{background:linear-gradient(155deg,rgba(16,44,36,.88),rgba(44,24,42,.86))!important;border-color:rgba(110,231,183,.3)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{petals=[];bugs=[];walkers=[];}
  });
})();
