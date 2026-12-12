import { normalizeName, normalizePhone } from './normalization.js';
export type DuplicateCandidate = { name: string; address?: string | null; phone?: string | null; location?: { coordinates: [number, number] } | null };
export function isDuplicate(a: DuplicateCandidate, b: DuplicateCandidate): boolean {
  const sameName = normalizeName(a.name) === normalizeName(b.name);
  const samePhone = normalizePhone(a.phone) && normalizePhone(a.phone) === normalizePhone(b.phone);
  const sameAddress = a.address && b.address && a.address.toLowerCase().trim() === b.address.toLowerCase().trim();
  const conflictingAddresses = a.address && b.address && !sameAddress;
  return Boolean(!conflictingAddresses && sameName && (samePhone || sameAddress));
}
