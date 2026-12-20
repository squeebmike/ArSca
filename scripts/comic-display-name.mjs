// Distributor names often repeat the cover after " -- " ("... CVR B DUSTIN
// NGUYEN CARD STOCK VAR -- Cvr B Dustin Nguyen Card Stock"), or add filler
// ("-- Variant Title", "-- Non-Book Item"). Show the name once; keep a real
// extra (an artist or maker) after a dot.
const FILLER = /^(?:variant title|non-book item|main cover|regular cover)$/i;
const words = s => String(s || '').toLowerCase().match(/[a-z0-9:]+/g)?.map(w => (w === 'cvr' ? 'cover' : /^var(?:iant)?$/.test(w) ? '' : w)).filter(Boolean) || [];
export function comicDisplayName(name) {
  const s = String(name || '').trim(), at = s.indexOf(' -- ');
  if (at < 0) return s;
  const head = s.slice(0, at).trim(), tail = s.slice(at + 4).trim();
  if (!tail || FILLER.test(tail)) return head;
  const have = new Set(words(head));
  if (words(tail).every(w => have.has(w))) return head;
  return head + ' · ' + tail;
}
