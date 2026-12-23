 function encadena(fs){const ini=f=>+f.startPosition||0,fin=f=>ini(f)+(+f.sz||0)*(f.side==="B"?1:-1),eq=(a,b)=>Math.abs(a-b)<=1e-9+1e-6*Math.max(Math.abs(a),Math.abs(b)),L=fs.slice().sort((a,b)=>a.time-b.time),out=[];let pos=null;for(let i=0;i<L.length;){let j=i;while(j<L.length&&+L[j].time===+L[i].time)j++;const R=L.slice(i,j);i=j;while(R.length){let k=pos==null?-1:R.findIndex(f=>eq(ini(f),pos));if(k<0)k=R.findIndex(f=>!R.some(h=>h!==f&&eq(fin(h),ini(f))));if(k<0)k=0;const f=R.splice(k,1)[0];pos=fin(f);out.push(f)}}return out}
 export function operaciones(fills,fund){const by={},abiertas=[];   /* #621 · las que siguen abiertas cuentan para repartir la financiación (como el bot) */for(const f of [...(fills||[])].sort((a,b)=>a.time-b.time))(by[f.coin]=by[f.coin]||[]).push(f);const out=[];
  const fin=(cur,t)=>{cur.t1=t;out.push(cur)};
  for(const [c,fs] of Object.entries(by)){let cur=null;for(const f of encadena(fs)){const st=+f.startPosition||0,sz=(+f.sz||0)*(f.side==="B"?1:-1),aft=st+sz,tol=Math.max(1e-9,Math.abs(sz)*1e-6),fee=(+f.fee||0)+(+f.builderFee||0);
    if(Math.abs(st)>tol&&Math.abs(aft)>tol&&Math.sign(st)!==Math.sign(aft)){const fr=Math.min(1,Math.abs(st)/Math.abs(sz));   /* #614 · un fill que da la VUELTA: la parte que cierra termina una operación y el resto abre otra (igual que el bot) */
     if(cur){cur.pnl+=+f.closedPnl||0;cur.fee+=fee*fr;fin(cur,+f.time)}cur={c,t0:+f.time,lado:aft>0?1:-1,pnl:0,fee:fee*(1-fr),v:Math.abs(aft)*(+f.px||0)};continue}
    if(!cur&&Math.abs(st)<=tol)cur={c,t0:+f.time,lado:sz>0?1:-1,pnl:0,fee:0,v:0};if(!cur)continue;cur.pnl+=+f.closedPnl||0;cur.fee+=fee;if(Math.sign(sz)===cur.lado)cur.v+=Math.abs(sz)*(+f.px||0);
    if(Math.abs(aft)<=tol){fin(cur,+f.time);cur=null}}if(cur)abiertas.push({...cur,t1:Date.now(),abierta:1})}
  /* #617 · la financiación de cada operación. Ojo: Hyperliquid junta en UNA fila por día (a las 00:00, con «nSamples») los pagos antiguos:
     esa fila se reparte entre las operaciones de esa moneda según las horas que estuvo abierta cada una ese día. Las filas de cada hora, a la suya. */
  for(const o of out)o.fu=0;const H1=3600e3;
  for(const o of abiertas)o.fu=0;
  for(const z of fund||[]){const d=z&&z.delta;if(!d)continue;const v=+d.usdc||0,t=+z.time,ns=+d.nSamples||1,ops=[...out,...abiertas].filter(o=>o.c===d.coin);if(!ops.length||!v)continue;
   if(ns>1){const t1=t+24*H1,w=ops.map(o=>Math.max(0,Math.min(o.t1,t1)-Math.max(o.t0,t))),W=w.reduce((a,b)=>a+b,0);if(W>0)ops.forEach((o,i)=>{o.fu+=v*w[i]/W})}
   else{const o=ops.find(o=>t>=o.t0&&t<=o.t1)||ops.find(o=>!o.abierta&&t>=o.t0&&t<=o.t1+60e3);if(o)o.fu+=v}}   /* #621 · primero la abierta en ese momento */
  for(const o of out)o.neto=o.pnl-o.fee+o.fu;
  return out.sort((a,b)=>b.t1-a.t1)}

