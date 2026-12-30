// Reads one MTG set's cards from the per-set byte ranges the daily bundle writes
// (cards-by-set.gz + cards-by-set-index.json). A cache miss on a set or card page
// then unzips only that set, not the whole catalog. Falls back to `fallback()`
// (the full-catalog stream) when an older bundle has no per-set files.
const indexMemo = new Map();

async function readSetIndex(bucket, descriptor) {
  const key = String(descriptor?.path || '');
  if(!key) return null;
  const memoKey = key + '|' + (descriptor.sha256 || '');
  if(indexMemo.has(memoKey)) return indexMemo.get(memoKey);
  const object = await bucket.get(key);
  const parsed = object ? await object.json().catch(() => null) : null;
  const sets = parsed?.format === 'gzip-member-per-set' && parsed.sets && typeof parsed.sets === 'object' ? parsed.sets : null;
  if(sets) { indexMemo.clear(); indexMemo.set(memoKey, sets); }
  return sets;
}

async function gunzipLines(stream) {
  const text = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text();
  const rows = [];
  for(const line of text.split('\n')) if(line.trim()) rows.push(JSON.parse(line));
  return rows;
}

export async function loadMtgSetCards(bucket, files, setCode, fallback) {
  const code = String(setCode || '').toLowerCase();
  try {
    if(bucket && files?.cardsBySet?.path && files?.cardsBySetIndex?.path) {
      const sets = await readSetIndex(bucket, files.cardsBySetIndex);
      if(sets) {
        const entry = sets[code];
        if(!entry) return [];
        const object = await bucket.get(files.cardsBySet.path, { range:{ offset:entry.offset, length:entry.length } });
        if(object?.body) return await gunzipLines(object.body);
      }
    }
  } catch {}
  return fallback();
}
