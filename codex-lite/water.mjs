// Morph the three surfaces together; the foam follows the exact front surface.
// tick is the audible transport position (one swell per four beats).
export function waveFrame(width,height,shift=0,tick=0,strength=1){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Invalid wave dimensions');
  const W=width,H=height,s=Number.isFinite(shift)?shift:0;
  const phase=(Number.isFinite(tick)?tick:0)/3840*Math.PI*2,a=Math.max(0,Math.min(1,Number.isFinite(strength)?strength:0));
  const n=x=>Number(x.toFixed(2)),swell=i=>(Math.sin(phase+i)-Math.sin(i))*a,pulse=Math.sin(phase*4)*a,drift=Math.sin(phase)*W*.018*a;
  const y0=swell(.3)*H*.025+pulse*H*.003,y1=swell(1.1)*H*.035+pulse*H*.004,y2=swell(2)*H*.028+pulse*H*.006;
  const stems=[
    `M0 ${n(H*.48+y0)}Q${n(W*.18+drift)} ${n(H*.23+s-y0)} ${n(W*.37)} ${n(H*.53+y0)}T${n(W*.77-drift)} ${n(H*.44-y0)}T${W} ${n(H*.5+y0)}`,
    `M0 ${n(H*.6+y1)}Q${n(W*.17-drift)} ${n(H*.4-y1)} ${n(W*.39)} ${n(H*.66+y1)}T${n(W*.8+drift)} ${n(H*.54-y1)}T${W} ${n(H*.59+y1)}`,
    `M0 ${n(H*.67+y2)}Q${n(W*.2+drift)} ${n(H*.95-y2)} ${n(W*.44)} ${n(H*.76+y2)}T${n(W*.79-drift)} ${n(H*.68-y2)}T${W} ${n(H*.7+y2)}`
  ];
  return {layers:stems.map(d=>d+`V${H}H0Z`),foam:stems[2]};
}
