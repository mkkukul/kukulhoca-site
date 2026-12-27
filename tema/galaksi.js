(function(){
  if(!window.v21Tema) return;
  const SHIP=['..11..','.1221.','111111','.3..3.'];
  let stars=[], ships=[], warp=1.2, crawlY=0, crawlDone=false, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; warp=alan.statik?0:1.2; crawlY=H*0.26; crawlDone=alan.statik;
    const mob=alan.mobil;
    stars=Array.from({length:mob?28:60},()=>({x:Math.random()*W,y:Math.random()*H,z:0.4+Math.random()*1.4,ph:Math.random()*6.28}));
    ships=Array.from({length:mob?2:3},(_,i)=>({x:30+i*180,y:65+i*60,vx:(i%2?-1:1)*(22+i*8)}));
  }
  function ciz(ctx,dt,t,alan){
    const cx=W/2, cy=H/2;
    if(warp>0&&!alan.statik) warp=Math.max(0,warp-dt);
    // Uzak gezegen
    ctx.fillStyle=alan.koyu?'rgba(56,189,248,0.16)':'rgba(37,99,235,0.12)';
    ctx.beginPath(); ctx.arc(W-70,84,34,0,6.283); ctx.fill();
    // Yıldızlar + açılış ışık hızı uzaması
    for(let i=0;i<stars.length;i++){
      const s=stars[i];
      if(warp>0){
        const dx=(s.x-cx)*warp*0.22, dy=(s.y-cy)*warp*0.22;
        ctx.strokeStyle='rgba(186,230,253,0.75)'; ctx.lineWidth=1.2;
        ctx.beginPath(); ctx.moveTo(s.x,s.y); ctx.lineTo(s.x+dx,s.y+dy); ctx.stroke();
      } else {
        ctx.fillStyle=`rgba(224,242,254,${0.35+0.45*Math.sin(t*2+s.ph)})`;
        ctx.fillRect(s.x,s.y,s.z*1.4,s.z*1.4);
      }
    }
    // Özgün tek seferlik karşılama kayan yazısı
    if(!crawlDone&&!alan.statik){
      crawlY-=22*dt;
      if(crawlY<32) crawlDone=true;
      else {
        ctx.save(); ctx.fillStyle='rgba(250,204,21,0.85)'; ctx.font='700 12px system-ui,sans-serif'; ctx.textAlign='center';
        ctx.fillText('Uzak bir hedefte... bir öğrenci sınavına hazırlanıyordu.',W/2,crawlY); ctx.restore();
      }
    }
    // Özgün küçük uzay gemileri
    for(let i=0;i<ships.length;i++){
      const sh=ships[i];
      if(!alan.statik){
        const nx=sh.x+sh.vx*dt;
        if(nx<10||nx>W-26) sh.vx*=-1;
        if(!window.v21Tema.yasakMi(nx+10,sh.y+6,alan,16)) sh.x=nx; else sh.vx*=-1;
      }
      window.v21Tema.px(ctx,SHIP,sh.x,sh.y,2,{'1':'#CBD5E1','2':'#38BDF8','3':'#F59E0B'});
    }
  }
  window.v21Tema.kaydet({
    id:'galaksi', ad:'Galaksi Savaşları', kartSinifi:'tm21-galaksi',
    css:`.v19-card.tm21-galaksi{background:linear-gradient(155deg,rgba(17,26,48,.94),rgba(23,37,84,.92))!important;color:#F8FAFC!important;border:1.5px solid rgba(56,189,248,.68)!important;box-shadow:0 0 24px rgba(56,189,248,.22)!important}
.v19-card.tm21-galaksi h2,.v19-card.tm21-galaksi .v19-card-h h2{color:#FFFFFF!important}
.v19-card.tm21-galaksi .sub,.v19-card.tm21-galaksi label.f,.v19-card.tm21-galaksi .note{color:#E0F2FE!important}
.v19-card.tm21-galaksi .v20-lglinks a,.v19-card.tm21-galaksi .v20-lglinks button,.v19-card.tm21-galaksi a,.v19-card.tm21-galaksi .lnk{color:#7DD3FC!important}
.v19-card.tm21-galaksi .v19-btn{box-shadow:0 0 0 1.5px #38BDF8,0 0 14px rgba(56,189,248,.45)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{stars=[];ships=[];}
  });
})();
