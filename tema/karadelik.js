(function(){
  if(!window.v21Tema) return;
  const ASTRO=['..11..','.1221.','.1111.','..11..','.1..1.'];
  let dust=[], astro={x:60,y:120,vx:10,vy:6}, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    dust=Array.from({length:mob?20:42},()=>({a:Math.random()*6.28,r:48+Math.random()*130,v:0.25+Math.random()*0.45}));
    astro={x:W*0.18,y:H*0.32,vx:9,vy:5};
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu, bx=W*0.8, by=H*0.26, op=dk?0.9:0.42;
    ctx.save(); ctx.globalAlpha=op;
    // Turuncu-altın yassı ışık halkası + kara delik çekirdeği
    const g=ctx.createRadialGradient(bx,by,18,bx,by,84);
    g.addColorStop(0,'rgba(0,0,0,1)'); g.addColorStop(0.32,'rgba(249,115,22,0.85)'); g.addColorStop(0.55,'rgba(251,191,36,0.45)'); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(bx,by,88,28,-0.22,0,6.283); ctx.fill();
    ctx.fillStyle='#020408'; ctx.beginPath(); ctx.arc(bx,by,22,0,6.283); ctx.fill();
    ctx.strokeStyle='rgba(253,186,116,0.75)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(bx,by,23,0,6.283); ctx.stroke();
    // Spiral yıldız tozu
    for(let i=0;i<dust.length;i++){
      const d=dust[i];
      if(!alan.statik){ d.a+=d.v*dt; d.r-=8*dt; if(d.r<25) d.r=95+Math.random()*75; }
      const px=bx+Math.cos(d.a)*d.r, py=by+Math.sin(d.a)*d.r*0.36;
      ctx.fillStyle='#FDE68A'; ctx.fillRect(px,py,2,2);
    }
    ctx.restore();
    // Yavaş süzülen piksel astronot
    if(!alan.statik){
      const nx=astro.x+astro.vx*dt, ny=astro.y+Math.sin(t*0.9)*6*dt;
      if(nx<14||nx>W-30) astro.vx*=-1;
      if(!window.v21Tema.yasakMi(nx+8,ny+8,alan,18)){ astro.x=nx; astro.y=Math.max(40,Math.min(H-50,ny)); } else astro.vx*=-1;
    }
    ctx.save(); ctx.translate(astro.x+8,astro.y+8); if(!alan.statik) ctx.rotate(Math.sin(t*0.7)*0.25);
    window.v21Tema.px(ctx,ASTRO,-8,-8,2,{'1':'#F8FAFC','2':'#F59E0B'}); ctx.restore();
  }
  window.v21Tema.kaydet({
    id:'karadelik', ad:'Kara Delik Yolculuğu', kartSinifi:'tm21-karadelik',
    css:`.v19-card.tm21-karadelik{background:rgba(16,20,30,.92)!important;color:#F8FAFC!important;backdrop-filter:blur(12px);border:1.5px solid rgba(251,191,36,.55)!important;box-shadow:0 20px 48px rgba(0,0,0,.48)!important}
.v19-card.tm21-karadelik h2,.v19-card.tm21-karadelik .v19-card-h h2{color:#FFFFFF!important}
.v19-card.tm21-karadelik .sub,.v19-card.tm21-karadelik label.f,.v19-card.tm21-karadelik .note{color:#E2E8F0!important}
.v19-card.tm21-karadelik .v20-lglinks a,.v19-card.tm21-karadelik .v20-lglinks button,.v19-card.tm21-karadelik a,.v19-card.tm21-karadelik .lnk{color:#FDE68A!important}
html:not([data-theme="dark"]) .v19-card.tm21-karadelik{background:rgba(248,250,252,.94)!important;color:#0F172A!important;border-color:rgba(217,119,6,.55)!important}
html:not([data-theme="dark"]) .v19-card.tm21-karadelik h2,html:not([data-theme="dark"]) .v19-card.tm21-karadelik .v19-card-h h2{color:#0F172A!important}
html:not([data-theme="dark"]) .v19-card.tm21-karadelik .sub,html:not([data-theme="dark"]) .v19-card.tm21-karadelik label.f,html:not([data-theme="dark"]) .v19-card.tm21-karadelik .note{color:#334155!important}
html:not([data-theme="dark"]) .v19-card.tm21-karadelik .v20-lglinks a,html:not([data-theme="dark"]) .v19-card.tm21-karadelik .v20-lglinks button{color:#B45309!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{dust=[];}
  });
})();
