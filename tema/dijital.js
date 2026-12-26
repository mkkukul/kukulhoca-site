(function(){
  if(!window.v21Tema) return;
  const CHARS='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let cols=[], W=0, H=0, step=18;
  function init(ctx,alan){
    W=alan.w; H=alan.h; step=alan.mobil?24:18;
    const n=Math.max(8,Math.floor(W/step));
    cols=Array.from({length:n},(_,i)=>({x:i*step+4,y:Math.random()*H,v:36+Math.random()*58,len:4+Math.floor(Math.random()*6),ch:Math.floor(Math.random()*CHARS.length)}));
  }
  function ciz(ctx,dt,t,alan){
    const dk=alan.koyu;
    ctx.font='700 12px ui-monospace,Consolas,monospace';
    for(let i=0;i<cols.length;i++){
      const c=cols[i];
      if(!alan.statik){
        c.y+=c.v*dt;
        if(c.y>H+c.len*14){ c.y=-14; c.ch=(c.ch+7)%CHARS.length; }
      }
      for(let k=0;k<c.len;k++){
        const py=c.y-k*13; if(py<0||py>H) continue;
        const alpha=(1-k/c.len)*(dk?0.58:0.32);
        ctx.fillStyle=k===0?(dk?'rgba(187,247,208,0.88)':'rgba(21,128,61,0.75)'):(dk?`rgba(0,255,102,${alpha})`:`rgba(22,101,52,${alpha})`);
        ctx.fillText(CHARS[(c.ch+k+Math.floor(t*4))%CHARS.length],c.x,py);
      }
    }
  }
  window.v21Tema.kaydet({
    id:'dijital', ad:'Dijital Yağmur', kartSinifi:'tm21-dijital',
    css:`.v19-card.tm21-dijital{background:rgba(6,14,10,.88)!important;color:#D1FAE5!important;border:1.5px solid #00FF66!important;box-shadow:0 0 22px rgba(0,255,102,.18)!important;font-family:ui-monospace,Consolas,monospace}
.v19-card.tm21-dijital input{background:#040A07!important;color:#86EFAC!important;border-color:rgba(0,255,102,.45)!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital{background:rgba(241,245,249,.92)!important;color:#064E3B!important;border-color:#15803D!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital input{background:#FFFFFF!important;color:#064E3B!important;border-color:#16A34A!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{cols=[];}
  });
})();
