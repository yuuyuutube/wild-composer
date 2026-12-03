// The readout follows the song timeline, including when auditioning one section.
export function playbackTime(positionTick,totalTicks,tempoBpm){
  const total=Math.ceil(totalTicks*60/(tempoBpm*960));
  const elapsed=positionTick>=totalTicks?total:Math.min(total,Math.floor(Math.max(0,positionTick)*60/(tempoBpm*960)+1e-7));
  return {elapsed,total,label:`已播 ${elapsed} 秒 / 共 ${total} 秒`};
}
