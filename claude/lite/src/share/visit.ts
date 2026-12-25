/** Opening a link: read the piece, and see whether it is already on your own shelf. */
import type { Piece } from '../state/piece';
import { listPieces } from '../storage/db';
import { openCode, samePiece } from './link';

export interface Visit { piece?: Piece; /** the very same piece is on this shelf, so that one is opened */ mine?: boolean; why?: 'broken' | 'newer' }
export async function visit(h: string): Promise<Visit> {
  const r = await openCode(h);
  if (!r.ok) return { why: r.why };
  // a shelf that is slow or closed (private windows) must not keep the music from opening
  const shelf = await Promise.race([listPieces().catch(() => [] as Piece[]), new Promise<Piece[]>((ok) => setTimeout(() => ok([]), 1200))]);
  const own = shelf.find((p) => p.music && samePiece(p, r.piece));
  return own ? { piece: own, mine: true } : { piece: r.piece };
}
