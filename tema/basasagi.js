(function(){
  if(!window.v21Tema) return;
  const WORDS=['ÇALIŞ','HEDEF','BAŞAR'];
  const COLORS=['#EF4444','#FACC15','#3B82F6','#22C55E','#EC4899'];
  let ash=[], wordIdx=0, charIdx=0, stepT=0, W=0, H=0;
  function init(ctx,alan){
    W=alan.w; H=alan.h; const mob=alan.mobil;
    ash=Array.from({length:mob?16:32},()=>({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-0.5)*10,vy:6+Math.random()*12,r:1.2+Math.random()*1.8}));
    wordIdx=0; charIdx=0; stepT=0;
  }
  function ciz(ctx,dt,t,alan){
    // Üstte renkli ampul sırası + sırayla yanan motive edici harfler
    const w=WORDS[wordIdx];
    if(!alan.statik){ stepT+=dt; if(stepT>0.9){ stepT=0; charIdx++; if(charIdx>w.length+2){ charIdx=0; wordIdx=(wordIdx+1)%WORDS.length; } } }
    const n=w.length, span=Math.min(W-80,260), startX=(W-span)/2, gap=span/Math.max(1,n-1);
    ctx.strokeStyle='rgba(148,163,184,0.45)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(startX-14,54); ctx.quadraticCurveTo(W/2,64,startX+span+14,54); ctx.stroke();
    ctx.font='800 11px ui-monospace,Consolas,monospace'; ctx.textAlign='center';
    for(let i=0;i<n;i++){
      const bx=startX+i*gap, by=58, lit=!alan.statik&&i===charIdx;
      const col=COLORS[i%COLORS.length];
      if(lit){ ctx.fillStyle=col; ctx.globalAlpha=0.35; ctx.beginPath(); ctx.arc(bx,by,13,0,6.283); ctx.fill(); ctx.globalAlpha=1; }
      ctx.fillStyle=lit?col:'rgba(148,163,184,0.45)';
      ctx.beginPath(); ctx.arc(bx,by,4.5,0,6.283); ctx.fill();
      ctx.fillStyle=lit?'#F8FAFC':(alan.koyu?'rgba(203,213,225,0.45)':'rgba(51,65,85,0.5)');
      ctx.fillText(w[i],bx,by+18);
    }
    // Süzülen kül/toz parçacıkları
    for(let i=0;i<ash.length;i++){
      const a=ash[i];
      if(!alan.statik){ a.x+=a.vx*dt; a.y-=a.vy*dt; if(a.y<-4){a.y=H+4;a.x=Math.random()*W;} }
      ctx.fillStyle=alan.koyu?'rgba(248,113,113,0.32)':'rgba(127,29,29,0.22)';
      ctx.fillRect(a.x,a.y,a.r,a.r);
    }
  }
  window.v21Tema.kaydet({
    id:'basasagi', ad:'Baş Aşağı Dünya', kartSinifi:'tm21-basasagi',
    css:`.v19-card.tm21-basasagi{background:linear-gradient(160deg,rgba(18,20,38,.95),rgba(38,16,32,.94))!important;color:#F8FAFC!important;border:1.5px solid #EF4444!important;box-shadow:0 0 24px rgba(239,68,68,.28)!important}
.v19-card.tm21-basasagi h2,.v19-card.tm21-basasagi .v19-card-h h2{color:#FCA5A5!important;text-shadow:0 0 12px rgba(239,68,68,.45)}
.v19-card.tm21-basasagi .sub,.v19-card.tm21-basasagi label.f,.v19-card.tm21-basasagi .note{color:#E2E8F0!important}
.v19-card.tm21-basasagi .v20-lglinks a,.v19-card.tm21-basasagi .v20-lglinks button,.v19-card.tm21-basasagi a,.v19-card.tm21-basasagi .lnk{color:#FDA4AF!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{ash=[];}
  });
})();
