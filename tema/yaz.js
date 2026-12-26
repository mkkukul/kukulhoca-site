(function(){
  if(!window.v21Tema) return;
  const BOAT=['...2....','..222...','..2222..','11111111','.111111.'];
  let glints=[], boats=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    glints=Array.from({length:mob?14:26},()=>({x:Math.random()*W,y:H*0.55+Math.random()*H*0.42,w:10+Math.random()*22,ph:Math.random()*6.28}));
    boats=Array.from({length:mob?2:3},(_,i)=>({x:40+i*180,y:H-54-i*14,vx:(i%2?-1:1)*(12+i*4),ph:i*2}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    ctx.fillStyle=dk?'rgba(14,116,144,0.16)':'rgba(6,182,212,0.14)';
    ctx.fillRect(0,H-78,W,78);
    for(let i=0;i<glints.length;i++){
      const g=glints[i];
      const a=0.2+0.35*(0.5+0.5*Math.sin(t*2+g.ph));
      ctx.fillStyle=dk?`rgba(165,243,252,${a*0.6})`:`rgba(255,255,255,${a})`;
      ctx.fillRect(g.x+Math.sin(t+g.ph)*6,g.y,g.w,2);
    }
    for(let i=0;i<boats.length;i++){
      const b=boats[i];
      if(!alan.statik){ b.x+=b.vx*dt; if(b.x<12||b.x>W-36) b.vx*=-1; }
      const by=b.y+Math.sin(t*2.4+b.ph)*3;
      if(!window.v21Tema.yasakMi(b.x+12,by+8,alan,12)){
        window.v21Tema.px(ctx,BOAT,b.x,by,3,{'1':'#92400E','2':'#FFFFFF'});
      }
    }
  }
  window.v21Tema.kaydet({
    id:'yaz', ad:'Yaz', kartSinifi:'tm21-yaz',
    css:`.v19-card.tm21-yaz{background:linear-gradient(155deg,rgba(236,254,255,.86),rgba(254,249,195,.78))!important;backdrop-filter:blur(10px);border:1.5px solid rgba(103,232,249,.7)!important}
html[data-theme="dark"] .v19-card.tm21-yaz{background:linear-gradient(155deg,rgba(12,48,62,.88),rgba(20,38,56,.88))!important;border-color:rgba(34,211,238,.32)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{glints=[];boats=[];}
  });
})();
