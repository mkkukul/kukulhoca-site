(function(){
  if(!window.v21Tema) return;
  const SP=[
    ['..2222..','..1111..','.333333.','..4444..','.444444.','..4..4..','..5..5..','.6....6.'],
    ['..2222..','..1111..','.333333.','..4444..','.444444.','...44...','...55...','..6..6..']
  ];
  const PALS=[
    {'1':'#FDE68A','2':'#DC2626','3':'#EF4444','4':'#1E3A8A','5':'#334155','6':'#E2E8F0'},
    {'1':'#FDE68A','2':'#2563EB','3':'#93C5FD','4':'#0F766E','5':'#1E293B','6':'#F1F5F9'},
    {'1':'#FED7AA','2':'#16A34A','3':'#FACC15','4':'#15803D','5':'#334155','6':'#E2E8F0'},
    {'1':'#FDE68A','2':'#EAB308','3':'#FB923C','4':'#7C3AED','5':'#1E293B','6':'#F8FAFC'}
  ];
  const FLAG=['1111','1211','1111'];
  let snow=[], skaters=[], trails=[], cracks=[], W=0, H=0, specialDay=false, calm=false;
  function checkDates(){
    const n=new Date(), m=n.getMonth()+1, d=n.getDate();
    specialDay=(m===10&&d===29)||(m===5&&d===19);
    calm=(m===6&&d>=7&&d<=21);
  }
  function makeCracks(w,h){
    cracks=[];
    let seed=1337; const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
    for(let i=0;i<5;i++){
      const pts=[]; let x=rnd()*w, y=rnd()*h;
      pts.push([x,y]);
      for(let s=0;s<4;s++){ x+=(rnd()-0.5)*140; y+=(rnd()-0.5)*90; pts.push([x,y]); }
      cracks.push(pts);
    }
  }
  function init(ctx,alan){
    W=alan.w; H=alan.h; checkDates(); makeCracks(W,H);
    const mob=alan.mobil, nSnow=calm?10:(mob?15:32), nSk=calm?2:(mob?3:6);
    snow=Array.from({length:nSnow},()=>({x:Math.random()*W,y:Math.random()*H,r:1.2+Math.random()*2.2,vy:14+Math.random()*22,ph:Math.random()*6.28,op:0.35+Math.random()*0.4}));
    skaters=Array.from({length:nSk},(_,i)=>({
      x:40+Math.random()*Math.max(40,W-80), y:60+Math.random()*Math.max(40,H-120),
      vx:(Math.random()<0.5?-1:1)*(12+Math.random()*12), vy:(Math.random()-0.5)*8,
      pal:PALS[i%PALS.length], ph:i*1.3, spin:0, nextTrick:20+Math.random()*22, flag:specialDay&&i===0
    }));
    trails=Array.from({length:60},()=>({x:0,y:0,a:0}));
  }
  let tIdx=0;
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    // Sabit buz çatlakları
    ctx.save();
    ctx.strokeStyle=dk?'rgba(186,230,253,0.22)':'rgba(255,255,255,0.34)';
    ctx.lineWidth=0.9;
    for(let i=0;i<cracks.length;i++){
      const p=cracks[i]; ctx.beginPath(); ctx.moveTo(p[0][0],p[0][1]);
      for(let j=1;j<p.length;j++) ctx.lineTo(p[j][0],p[j][1]);
      ctx.stroke();
    }
    ctx.restore();
    // Paten izleri
    for(let i=0;i<trails.length;i++){
      const tr=trails[i]; if(tr.a<=0) continue;
      if(!alan.statik) tr.a=Math.max(0,tr.a-dt*0.75);
      ctx.fillStyle=dk?`rgba(224,242,254,${tr.a*0.35})`:`rgba(255,255,255,${tr.a*0.55})`;
      ctx.fillRect(tr.x,tr.y,3,1.5);
    }
    // Patenciler
    const sc=alan.mobil?2:3;
    for(let i=0;i<skaters.length;i++){
      const s=skaters[i];
      if(!alan.statik){
        const nx=s.x+s.vx*dt, ny=s.y+(s.vy+Math.sin(t*1.2+s.ph)*6)*dt;
        if(nx<18||nx>W-36) s.vx*=-1;
        if(ny<45||ny>H-45) s.vy*=-1;
        if(window.v21Tema.yasakMi(nx+12,ny+15,alan,18)){ s.vx*=-1; s.vy*=-1; }
        else { s.x=Math.max(12,Math.min(W-34,nx)); s.y=Math.max(36,Math.min(H-42,ny)); }
        s.nextTrick-=dt;
        if(s.nextTrick<=0){ s.spin=1.1; s.nextTrick=24+Math.random()*20; }
        if(s.spin>0) s.spin=Math.max(0,s.spin-dt);
        if(Math.random()<0.35){ trails[tIdx].x=s.x+sc*3; trails[tIdx].y=s.y+sc*7.5; trails[tIdx].a=0.8; tIdx=(tIdx+1)%trails.length; }
      }
      const frame=Math.floor(t*3.2+s.ph)%2;
      ctx.save();
      if(s.spin>0){ ctx.translate(s.x+sc*4,s.y+sc*4); ctx.scale(Math.cos(s.spin*12)||0.3,1); ctx.translate(-(s.x+sc*4),-(s.y+sc*4)); }
      window.v21Tema.px(ctx,SP[frame],s.x,s.y,sc,s.pal);
      if(s.flag) window.v21Tema.px(ctx,FLAG,s.x+sc*7,s.y-sc*2,2,{'1':'#DC2626','2':'#FFFFFF'});
      ctx.restore();
    }
    // Kar taneleri
    for(let i=0;i<snow.length;i++){
      const f=snow[i];
      if(!alan.statik){
        f.y+=f.vy*dt; f.x+=Math.sin(t*1.1+f.ph)*10*dt;
        if(f.y>H+6){ f.y=-6; f.x=Math.random()*W; }
      }
      ctx.fillStyle=dk?`rgba(226,232,240,${f.op*0.65})`:`rgba(255,255,255,${f.op})`;
      ctx.beginPath(); ctx.arc(f.x,f.y,f.r,0,6.283); ctx.fill();
    }
  }
  window.v21Tema.kaydet({
    id:'kis', ad:'Kış', kartSinifi:'tm21-kis',
    css:`.v19-card.tm21-kis{background:linear-gradient(155deg,rgba(218,236,252,.78),rgba(186,218,245,.68))!important;backdrop-filter:blur(10px) saturate(130%);-webkit-backdrop-filter:blur(10px) saturate(130%);border:1.5px solid rgba(255,255,255,.72)!important;box-shadow:inset 0 0 20px rgba(255,255,255,.42),0 18px 42px rgba(15,35,66,.16)!important}
html[data-theme="dark"] .v19-card.tm21-kis,.v19-shell[data-v19="radar"] .v19-card.tm21-kis{background:linear-gradient(155deg,rgba(28,54,82,.82),rgba(18,36,58,.86))!important;border-color:rgba(147,197,253,.32)!important;box-shadow:inset 0 0 20px rgba(186,230,253,.14),0 18px 42px rgba(0,0,0,.45)!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;makeCracks(w,h);}, durdur:()=>{snow=[];skaters=[];trails=[];}
  });
})();
