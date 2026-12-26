(function(){
  if(!window.v21Tema) return;
  const PLANE=['..11..','111111','.111..'];
  const STU=['..11..','.2222.','.2322.','..22..'];
  const QUOTES=['Bugün de çalıştık!','Hedefe az kaldı','Sınav yaklaşıyor, gayret!'];
  let planes=[], chalk={x:30,vx:22}, bellT=58, bellShake=0, qIdx=0, qT=0, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    planes=Array.from({length:mob?2:3},(_,i)=>({x:20+i*140,y:76+i*44,vx:26+i*6,ph:i*1.9}));
    chalk={x:30,vx:20}; bellT=55; bellShake=0; qIdx=0; qT=0;
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Duvarda gerçek saati gösteren okul saati (sol üst)
    const cx=42, cy=86, now=new Date(), hr=(now.getHours()%12)*0.5236+now.getMinutes()*0.0087, mn=now.getMinutes()*0.1047;
    ctx.save(); ctx.translate(cx,cy);
    ctx.fillStyle=dk?'#1E293B':'#FEF9C3'; ctx.strokeStyle='#78350F'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,15,0,6.283); ctx.fill(); ctx.stroke();
    ctx.strokeStyle=dk?'#F8FAFC':'#1E293B'; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.sin(hr)*7,-Math.cos(hr)*7); ctx.stroke();
    ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.sin(mn)*11,-Math.cos(mn)*11); ctx.stroke();
    ctx.restore();
    // Duvardaki okul zili (60 sn'de bir sessiz sallanma)
    if(!alan.statik){ bellT-=dt; if(bellT<=0){ bellShake=2.0; bellT=60; } if(bellShake>0) bellShake=Math.max(0,bellShake-dt); }
    ctx.save(); ctx.translate(W-38,84); if(bellShake>0) ctx.rotate(Math.sin(t*28)*0.22);
    ctx.fillStyle='#D97706'; ctx.beginPath(); ctx.arc(0,0,9,Math.PI,0); ctx.lineTo(11,8); ctx.lineTo(-11,8); ctx.closePath(); ctx.fill(); ctx.restore();
    // Tahtada tebeşir motivasyon cümlesi
    if(!alan.statik){ qT+=dt; if(qT>6){ qT=0; qIdx=(qIdx+1)%QUOTES.length; } }
    ctx.fillStyle=dk?'rgba(226,232,240,0.45)':'rgba(255,255,255,0.68)';
    ctx.font='italic 700 12px Georgia,serif'; ctx.textAlign='center';
    ctx.fillText('“'+QUOTES[qIdx]+'”',W/2,44);
    // Kâğıt uçaklar
    for(let i=0;i<planes.length;i++){
      const p=planes[i];
      if(!alan.statik){
        const nx=p.x+p.vx*dt, ny=p.y+Math.sin(t*1.6+p.ph)*14*dt;
        if(nx>W+24) p.x=-24;
        else if(!window.v21Tema.yasakMi(nx+8,ny+4,alan,16)){ p.x=nx; p.y=Math.max(60,Math.min(H-60,ny)); }
        else p.y=Math.max(60,p.y-24);
      }
      window.v21Tema.px(ctx,PLANE,p.x,p.y,2,{'1':'#F8FAFC'});
    }
    // Alt sıradaki özgün piksel öğrenciler ve yuvarlanan tebeşir
    const hop=bellShake>0?Math.abs(Math.sin(t*14))*4:0;
    for(let i=0;i<(alan.mobil?3:5);i++){
      const sx=26+i*62;
      ctx.fillStyle='#92400E'; ctx.fillRect(sx-4,H-18,26,10);
      window.v21Tema.px(ctx,STU,sx+2,H-34-hop,2,{'1':'#FDE68A','2':'#1E3A8A','3':'#DC2626'});
    }
    if(!alan.statik){ chalk.x+=chalk.vx*dt; if(chalk.x>W-20||chalk.x<12) chalk.vx*=-1; }
    ctx.fillStyle='#FFFFFF'; ctx.fillRect(chalk.x,H-8,10,3);
  }
  window.v21Tema.kaydet({
    id:'hababam', ad:'Eski Okul Sınıfı', kartSinifi:'tm21-hababam',
    css:`.v19-card.tm21-hababam{background:linear-gradient(155deg,#1D4B34,#163B28)!important;color:#F8FAFC!important;border:4px solid #8B5A2B!important;box-shadow:inset 0 0 24px rgba(255,255,255,.08),0 18px 40px rgba(0,0,0,.32)!important}
.v19-card.tm21-hababam input{background:rgba(255,255,255,.1)!important;color:#FFFFFF!important;border:1.5px dashed rgba(255,255,255,.55)!important}
.v19-card.tm21-hababam input::placeholder{color:rgba(255,255,255,.7)!important}
.v19-card.tm21-hababam .v19-btn::before{content:'📋 Yoklama: Burada! · ';font-size:12px;opacity:.92}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{planes=[];}
  });
})();
