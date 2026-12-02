/** Filter a long library by family (主旋律, 弦樂, 搖擺…). Hidden when there is only one family. */
export function FamilyChips({ families, value, onChange, names, total }: { families: string[]; value: string | null; onChange: (f: string | null) => void; names: Record<string, string>; total: number }) {
  if (families.length < 2) return null;
  return (
    <div class="stamp-families" role="group" aria-label="分類">
      <button type="button" class={`pill pill-sm${!value ? ' is-active' : ''}`} aria-pressed={!value} onClick={() => onChange(null)}>全部 {total}</button>
      {families.map((f) => <button type="button" class={`pill pill-sm${value === f ? ' is-active' : ''}`} aria-pressed={value === f} onClick={() => onChange(value === f ? null : f)}>{names[f] ?? f}</button>)}
    </div>
  );
}

/** Families present in a list, in first-seen order. */
export function familiesOf<T extends { id: string }>(items: T[], meta: Record<string, { family: string } | undefined>): string[] {
  return [...new Set(items.map((x) => meta[x.id]?.family).filter((f): f is string => !!f))];
}
