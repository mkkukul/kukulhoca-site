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
    css:`.v19-card.tm21-dijital{background:rgba(10,20,16,.93)!important;color:#D1FAE5!important;border:1.5px solid #22C55E!important;box-shadow:0 0 22px rgba(34,197,94,.22)!important;font-family:ui-monospace,Consolas,monospace}
.v19-card.tm21-dijital h2,.v19-card.tm21-dijital .v19-card-h h2{color:#ECFDF5!important}
.v19-card.tm21-dijital .sub,.v19-card.tm21-dijital label.f,.v19-card.tm21-dijital .note{color:#D1FAE5!important}
.v19-card.tm21-dijital .v20-lglinks a,.v19-card.tm21-dijital .v20-lglinks button,.v19-card.tm21-dijital a,.v19-card.tm21-dijital .lnk{color:#86EFAC!important}
.v19-card.tm21-dijital input{background:#07130D!important;color:#ECFDF5!important;border-color:rgba(34,197,94,.55)!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital{background:rgba(241,245,249,.95)!important;color:#064E3B!important;border-color:#15803D!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital h2,html:not([data-theme="dark"]) .v19-card.tm21-dijital .v19-card-h h2{color:#052E16!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital .sub,html:not([data-theme="dark"]) .v19-card.tm21-dijital label.f,html:not([data-theme="dark"]) .v19-card.tm21-dijital .note{color:#065F46!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital .v20-lglinks a,html:not([data-theme="dark"]) .v19-card.tm21-dijital .v20-lglinks button{color:#15803D!important}
html:not([data-theme="dark"]) .v19-card.tm21-dijital input{background:#FFFFFF!important;color:#064E3B!important;border-color:#16A34A!important}`,
    baslat:init, ciz:ciz, boyutla:(w,h)=>{W=w;H=h;}, durdur:()=>{cols=[];}
  });
})();
