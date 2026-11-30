/** Advanced view only (hidden by default): real note names. */
export const NAME_OF_PC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function noteName(p: number): string {
  const r = Math.round(p);
  const cents = Math.round((p - r) * 100);
  const name = `${NAME_OF_PC[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`;
  return cents ? `${name}${cents > 0 ? '+' : ''}${cents}¢` : name;
}
