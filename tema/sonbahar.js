(function(){
  if(!window.v21Tema) return;
  const UMB=['.22222.','2222222','...1...','..333..','..3.3..'];
  let leaves=[], walkers=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    const cols=['#EA580C','#D97706','#B45309','#DC2626','#EAB308'];
    leaves=Array.from({length:mob?14:28},()=>({x:Math.random()*W,y:Math.random()*H,r:3+Math.random()*3,vx:8+Math.random()*14,vy:14+Math.random()*18,ph:Math.random()*6.28,c:cols[Math.floor(Math.random()*cols.length)]}));
    walkers=Array.from({length:mob?2:3},(_,i)=>({x:30+i*150,vx:12+i*3,c:i%2?'#DC2626':'#D97706'}));
  }
  function ciz(ctx,dt,t,alan){
    for(let i=0;i<leaves.length;i++){
      const l=leaves[i];
      if(!alan.statik){ l.x+=l.vx*dt+Math.sin(t*1.5+l.ph)*12*dt; l.y+=l.vy*dt; if(l.y>H+8){l.y=-8;l.x=Math.random()*W;} if(l.x>W+8)l.x=-8; }
      ctx.save(); ctx.translate(l.x,l.y); ctx.rotate(Math.sin(t+l.ph)*0.8);
      ctx.fillStyle=l.c; ctx.globalAlpha=alan.koyu?0.6:0.78;
      ctx.beginPath(); ctx.ellipse(0,0,l.r*1.5,l.r*0.75,0,0,6.283); ctx.fill(); ctx.restore();
    }
    for(let i=0;i<walkers.length;i++){
      const wk=walkers[i];
      if(!alan.statik){ wk.x+=wk.vx*dt; if(wk.x>W-30||wk.x<10) wk.vx*=-1; }
      window.v21Tema.px(ctx,UMB,wk.x,H-34,3,{'1':'#78350F','2':wk.c,'3':'#334155'});
    }
  }
  window.v21Tema.kaydet({
    id:'sonbahar', ad:'Sonbahar', kartSinifi:'tm21-sonbahar',
    css:`.v19-card.tm21-sonbahar{background:linear-gradient(155deg,rgba(255,247,237,.86),rgba(254,243,199,.8))!important;backdrop-filter:blur(10px);border:1.5px solid rgba(251,146,60,.55)!important}
html[data-theme="dark"] .v19-card.tm21-sonbahar{background:linear-gradient(155deg,rgba(46,28,18,.88),rgba(34,22,16,.88))!important;border-color:rgba(245,158,11,.35)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{leaves=[];walkers=[];}
  });
})();
