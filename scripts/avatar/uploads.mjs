// Characters a host uploaded from Avatar Studio (scripts/live-studio-api.mjs avatarFile): fetched with the avatar
// link, since the file sits in the store's private storage, then handed to the VRM loader as a local blob.
import { CHARACTERS, characterById } from './characters.mjs';

// The character for an id: a built-in one, else one from the room's list (uploads come only from there).
export const pickCharacter = (id, list) => characterById(id) || (Array.isArray(list) ? list.find(c => c?.id === id) : null) || null;

const urls = new Map();
export function uploadedVrmUrl({ worker, store, token }, id) {
  if (!worker || !store || !token) return Promise.reject(new Error('needs the avatar link'));
  if (!urls.has(id)) {
    const u = new URL('/live-studio/avatar-file', worker);
    u.search = new URLSearchParams({ store_id: store, id }).toString();
    const p = fetch(u, { headers: { Authorization: 'Bearer ' + token } })
      .then(r => { if (!r.ok) throw new Error('download failed (' + r.status + ')'); return r.blob(); })
      .then(b => URL.createObjectURL(b));
    p.catch(() => urls.delete(id));
    urls.set(id, p);
  }
  return urls.get(id);
}

// Upload a .vrm for this seat; resolves to { id, avatar } from the room.
export async function uploadVrm({ worker, store, token }, seat, file, name) {
  const u = new URL('/live-studio/avatar-file', worker);
  u.search = new URLSearchParams({ store_id: store, seat, name: name || '' }).toString();
  const r = await fetch(u, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream' }, body: file });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(d.error || 'upload failed (' + r.status + ')');
  return d;
}
// Upload a hat / glove / mic model (.glb, from Codex) to the props list; resolves to { id, avatar } from the room.
export async function uploadGear({ worker, store, token }, file, name, gear, fit = '') {
  const u = new URL('/live-studio/avatar-file', worker);
  u.search = new URLSearchParams({ store_id: store, kind: 'gear', gear, name: name || '', ...(fit === 'rig' ? { fit } : {}) }).toString();
  const r = await fetch(u, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream' }, body: file });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(d.error || 'upload failed (' + r.status + ')');
  return d;
}
export { CHARACTERS };
