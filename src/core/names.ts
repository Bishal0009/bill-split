/** 'A', 'A and B', 'A, B and C'. */
export function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Relations offered when grouping housemates. Any other text is allowed too. */
export const RELATIONS = ['couple', 'friends', 'siblings'] as const;

export function relationLabel(relation: string | undefined): string {
  return (relation ?? '').trim() || 'together';
}

export function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
