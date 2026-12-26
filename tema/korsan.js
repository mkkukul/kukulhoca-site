(function(){
  if(!window.v21Tema) return;
  const SHIP=['....2...','...222..','..22222.','....1...','11111111','.111111.'];
  const GULL=[['1...1','.1.1.','..1..'],['..1..','.1.1.','1...1']];
  let ship={x:40,vx:16}, gulls=[], W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; ship={x:40,vx:16};
    gulls=Array.from({length:alan.mobil?1:2},(_,i)=>({x:80+i*180,y:62+i*28,vx:18+i*5,ph:i*2}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Dalgalı deniz şeridi
    ctx.fillStyle=dk?'rgba(15,40,70,0.55)':'rgba(30,100,150,0.22)';
    ctx.beginPath(); ctx.moveTo(0,H);
    for(let x=0;x<=W;x+=24){ ctx.lineTo(x,H-36+Math.sin(x*0.04+t*2)*4); }
    ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
    // Yelkenli gemi
    if(!alan.statik){ ship.x+=ship.vx*dt; if(ship.x<12||ship.x>W-36) ship.vx*=-1; }
    const sy=H-54+Math.sin(t*2.2)*3;
    window.v21Tema.px(ctx,SHIP,ship.x,sy,3,{'1':'#78350F','2':'#FEF3C7'});
    // Martılar
    for(let i=0;i<gulls.length;i++){
      const g=gulls[i];
      if(!alan.statik){ g.x+=g.vx*dt; if(g.x>W+20) g.x=-20; }
      if(!window.v21Tema.yasakMi(g.x,g.y,alan,12)) window.v21Tema.px(ctx,GULL[Math.floor(t*4+g.ph)%2],g.x,g.y+Math.sin(t*2+g.ph)*4,2,{'1':dk?'#E2E8F0':'#334155'});
    }
    // Özgün pusula gülü (sağ alt)
    const cx=W-38, cy=H-42, ang=Math.sin(t*1.2)*0.35;
    ctx.save(); ctx.translate(cx,cy); ctx.strokeStyle='rgba(146,64,14,0.65)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(0,0,16,0,6.283); ctx.stroke();
    ctx.rotate(ang); ctx.fillStyle='#DC2626'; ctx.beginPath(); ctx.moveTo(0,-12); ctx.lineTo(3,0); ctx.lineTo(-3,0); ctx.fill();
    ctx.fillStyle='#475569'; ctx.beginPath(); ctx.moveTo(0,12); ctx.lineTo(3,0); ctx.lineTo(-3,0); ctx.fill(); ctx.restore();
  }
  window.v21Tema.kaydet({
    id:'korsan', ad:'Korsan Haritası', kartSinifi:'tm21-korsan',
    css:`.v19-card.tm21-korsan{background:linear-gradient(155deg,#FBF1D4,#EED7A1)!important;color:#2D1E0F!important;border:2px solid #92400E!important;box-shadow:inset 0 0 24px rgba(120,53,15,.26)!important}
.v19-card.tm21-korsan .v19-btn::before{content:'✕ ';color:#FDE047;font-weight:900}
html[data-theme="dark"] .v19-card.tm21-korsan{background:linear-gradient(155deg,#1A2230,#211A14)!important;color:#FEF3C7!important;border-color:#B45309!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{gulls=[];}
  });
})();
