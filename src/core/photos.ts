/**
 * H (11 dec): eigen achtergrondfoto's per persoon (sleutel = persoon-id). Alleen op dit apparaat, in IndexedDB, los van de gewone
 * gegevens (die passen niet in de opslag van de app en horen niet in de export). In het geheugen: een object-URL per persoon.
 */
import { signal } from '@preact/signals'

const DB_NAME = 'crosshabit-photos'
const STORE = 'photos'
const urls = new Map<string, string>()
/** Telt op bij elke wijziging (voor de UI). */
export const photoVersion = signal(0)

function open(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return }
      const r = indexedDB.open(DB_NAME, 1)
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open(); if (!db) return null
  return new Promise(resolve => {
    try {
      const t = db.transaction(STORE, mode); const req = run(t.objectStore(STORE))
      t.oncomplete = () => { db.close(); resolve(req.result) }
      t.onerror = () => { db.close(); resolve(null) }
    } catch { db.close(); resolve(null) }
  })
}
function setUrl(id: string, blob: Blob | null): void {
  const old = urls.get(id); if (old) URL.revokeObjectURL(old)
  if (blob) urls.set(id, URL.createObjectURL(blob)); else urls.delete(id)
  photoVersion.value++
}

export const Photos = {
  /** Eenmalig bij het starten: alle foto's in het geheugen. */
  async load(): Promise<void> {
    const db = await open(); if (!db) return
    await new Promise<void>(resolve => {
      try {
        const t = db.transaction(STORE, 'readonly'); const c = t.objectStore(STORE).openCursor()
        c.onsuccess = () => { const cur = c.result; if (cur) { if (cur.value instanceof Blob) setUrl(String(cur.key), cur.value); cur.continue() } }
        t.oncomplete = () => { db.close(); resolve() }; t.onerror = () => { db.close(); resolve() }
      } catch { db.close(); resolve() }
    })
  },
  /** Object-URL van de eigen foto, of null. */
  url(id: string): string | null { void photoVersion.value; return urls.get(id) ?? null },
  has(id: string): boolean { void photoVersion.value; return urls.has(id) },
  async put(id: string, blob: Blob): Promise<boolean> {
    const ok = await tx('readwrite', s => s.put(blob, id)); setUrl(id, blob); return ok != null
  },
  async remove(id: string): Promise<void> { await tx('readwrite', s => s.delete(id)); setUrl(id, null) },
  /** Opnieuw beginnen: alle eigen foto's weg. */
  async clear(): Promise<void> { await tx('readwrite', s => s.clear()); for (const id of [...urls.keys()]) setUrl(id, null) },
}

/**
 * Foto voorbereiden: staand bijsnijden op telefoonformaat (9:20, midden), verkleinen tot [w] x [h], JPEG. Geeft null als het
 * bestand geen leesbare afbeelding is.
 */
export async function preparePhoto(file: Blob, w: number, h: number, quality: number): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file)
    const target = w / h; const src = bmp.width / bmp.height
    let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0
    if (src > target) { sw = Math.round(bmp.height * target); sx = Math.round((bmp.width - sw) / 2) } else { sh = Math.round(bmp.width / target); sy = Math.round((bmp.height - sh) / 2) }
    const scale = Math.min(1, w / sw); const cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale))
    const c = document.createElement('canvas'); c.width = cw; c.height = ch
    const g = c.getContext('2d'); if (!g) return null
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, cw, ch); bmp.close?.()
    return await new Promise<Blob | null>(res => c.toBlob(b => res(b), 'image/jpeg', quality))
  } catch { return null }
}
