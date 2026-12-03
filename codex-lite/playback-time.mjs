// The readout follows the song timeline, including when auditioning one section.
export function formatTime(seconds){
  const whole=Math.max(0,Math.floor(seconds));
  return `${String(Math.floor(whole/60)).padStart(2,'0')}:${String(whole%60).padStart(2,'0')}`;
}
export function playbackTime(positionTick,totalTicks,tempoBpm){
  const total=Math.ceil(totalTicks*60/(tempoBpm*960));
  const elapsed=positionTick>=totalTicks?total:Math.min(total,Math.floor(Math.max(0,positionTick)*60/(tempoBpm*960)+1e-7));
  const elapsedLabel=formatTime(elapsed),totalLabel=formatTime(total);
  return {elapsed,total,elapsedLabel,totalLabel,label:`${elapsedLabel} / ${totalLabel}`};
}
