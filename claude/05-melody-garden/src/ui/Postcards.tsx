/** Dev sheet (?postcards): the seeds as plant prints, to judge the drawing by eye. */
import { SEEDS, seedMel } from '../engine/seeds';
import { Plant } from './parts';

export function Postcards() {
  return (
    <div class="postcards">
      {SEEDS.slice(0, 12).map((d) => (
        <figure>
          <Plant mel={seedMel(d)} seedKey={d.id} width={220} height={310} card />
          <figcaption>{d.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
