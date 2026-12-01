export function parseRangeGroupsSafe(input: string, pageCount?: number): number[][] | null {
  if (!pageCount || !input.trim()) return null;
  const groups: number[][] = [];
  for (const part of input.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return null;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || start > end || end > pageCount) return null;
    groups.push(Array.from({ length: end - start + 1 }, (_, index) => start + index));
  }
  return groups;
}

export function rangeIsValid(value: string, pageCount?: number): boolean {
  return parseRangeGroupsSafe(value, pageCount) !== null;
}

export function selectedPagesList(input: string, pageCount?: number): number[] {
  if (!pageCount) return [];
  if (!input.trim()) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const groups = parseRangeGroupsSafe(input, pageCount);
  if (!groups) return [];
  return groups.flat();
}
