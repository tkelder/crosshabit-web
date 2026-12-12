/* Round-trip: een JSON-bestand zoals de Android-app (Store.kt, org.json) het schrijft, wordt ingelezen en weer gelijkwaardig weggeschreven. */
import { describe, expect, test } from 'vitest'
import { Json, MemoryStore, readStored, writeStored } from './store'

/** Zoals Android 5.6.2 het wegschrijft: dezelfde sleutelvolgorde, expliciete nulls, org.json-escape van "/" (\/). */
const ANDROID = String.raw`{"app":"habit-tracker","versie":2,
"categories":[{"id":"c_work","key":"work","name":null,"emoji":null},{"id":"c_ab12","key":null,"name":"Tuin\/balkon","emoji":"🌱"}],
"habits":[
 {"id":"s_s03","key":"s03","name":null,"times":["21:00"],"goal":"10 bladzijden","start":"2026-11-02","created":1762000000000,"symbol":"📚","days":[1,2,3,4,5,6,7],"category":null,"active":true,"source":"std","inLibrary":true,"folder":"f_rest"},
 {"id":"h_k9x2","key":null,"name":"Water drinken","times":["08:00","12:00","20:00"],"below":true,"created":1762100000000,"days":[1,3,5],"category":"c_ab12","active":true,"source":"own","inLibrary":true,"folder":"folder:new"},
 {"id":"h_p001","key":null,"name":"Brief schrijven","times":[],"origin":"h_k9x2","libraryId":"h_k9x2","days":[1,2,3,4,5,6,7],"category":null,"active":false,"source":"person:p_oma1","inLibrary":false}],
"archive":[{"habit":{"id":"h_old1","key":null,"name":"Oud","times":["07:00"],"days":[2,4],"category":"c_work","active":true,"source":"own","inLibrary":true,"folder":"folder:new"},"at":1764500000000,"links":[{"person":"p_oma1","index":1}]}],
"checks":[
 {"habit":"s_s03","date":"2026-12-01","name":"Lees een boek","time":"21:00","category":null,"categoryName":null},
 {"habit":"h_k9x2","date":"2026-12-01","name":"Water drinken","time":"12:00","category":"c_ab12","categoryName":"Tuin\/balkon"},
 {"habit":"h_old1","date":"2026-11-03","name":"Oud","time":"07:00","category":"c_work","categoryName":"Werk"}],
"persons":[
 {"id":"p_oma1","key":null,"name":"Oma","about":"Breister","lines":[{"time":"08:00","text":"Opstaan"},{"time":"10:00","text":"Koffie"}],"habits":["h_p001"],"emoji":"🌻"},
 {"id":"p_darw","key":"darwin","name":null,"about":null,"lines":null,"habits":[],"emoji":""}],
"folders":[{"id":"folder:new","name":null,"expanded":true,"key":null,"color":null},{"id":"f_rest","name":null,"expanded":false,"key":"rest","color":"D3ECD9"},{"id":"f_och","name":"Ochtend","expanded":true,"key":null,"color":null}],
"settings":{"lang":"en","paused":false,"customOrder":true,"sort":"az","personSort":"new","foldersSeeded":true,"personCopies":true,"theme":"dark","sound":false,"goalsFromHints":true,"startDates":true,"todayZones":true,"looseExpanded":true,"tasksOpen":false,"archiveOpen":true,"blocks":["tasks","untimed","timed"],"blocksSeeded":true,"taskSeq":7,"timedOpen":true,"untimedOpen":false,"rainbow":true,"quotes":true,"dayView":"compact","dayFont":"standard","introOpens":5,"introActs":2,"monthOrder":["h_k9x2","s_s03"],"monthOpen":["h_k9x2"],"pausedCategories":[],"migrated55":true,"monthSort":"color","iconsSeeded":true,"pickedSeeded":true,"removedPeople":["kant"],"removedHabits":["w01"],"monthArchiveOpen":true},
"dayTimes":{"2026-12-01|h_k9x2|08:00":"09:15"},
"tasks":[{"id":"t_1","text":"Boodschappen doen","done":true,"status":"archived","day":"2026-11-30","seq":3},{"id":"t_2","text":"Bellen","done":false,"status":"active","day":"2026-12-01","seq":7}]}`

/** Gelijkwaardig = zelfde inhoud; de sleutelvolgorde binnen objecten telt niet (org.json garandeert die ook niet). */
const canon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canon)
    : v != null && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon((v as Record<string, unknown>)[k])]))
      : v

describe('round-trip Android-JSON', () => {
  test('inlezen_en_wegschrijven_geeftGelijkwaardigeJson', () => {
    const d = Json.readV2(JSON.parse(ANDROID))!
    expect(d).not.toBeNull()
    // 5.8: een 5.7-bestand krijgt het blok Gedaan erbij (onderaan); verder blijft alles gelijk
    const want = JSON.parse(ANDROID); want.settings.blocks = [...want.settings.blocks, 'done']
    // G1 (11 dec): geen to-do-archief meer: gearchiveerde to-do's en de inklapstand van het archief vallen weg
    want.tasks = want.tasks.filter((t: { status?: string }) => t.status !== 'archived'); delete want.settings.archiveOpen
    expect(canon(Json.writeV2(d))).toEqual(canon(want))
  })
  test('inhoud_komtGoedBinnen', () => {
    const d = Json.readV2(JSON.parse(ANDROID))!
    expect(d.category('c_ab12')!.customName).toBe('Tuin/balkon')
    expect(d.habit('h_k9x2')!.times).toEqual(['08:00', '12:00', '20:00']); expect(d.habit('h_k9x2')!.below).toBe(true)
    expect(d.habit('s_s03')!.icon).toBe('📚'); expect(d.habit('h_p001')!.libraryHabitId).toBe('h_k9x2')
    expect(d.archivedIds()).toEqual(['h_old1']); expect(d.isChecked('h_k9x2', '2026-12-01', '12:00')).toBe(true)
    expect(d.person('p_darw')!.emoji()).toBe(''); expect(d.person('p_oma1')!.habitIds).toEqual(['h_p001'])
    expect(d.dayTime('2026-12-01', 'h_k9x2', '08:00')).toBe('09:15')
    expect(d.settings.removedPeople.has('kant')).toBe(true); expect(d.settings.blocks).toEqual(['tasks', 'untimed', 'timed', 'done'])
    expect(d.activeTasks().map(t => t.id)).toEqual(['t_2']); expect(d.task('t_1')).toBeUndefined()     // G1: archief bij laden verwijderd
  })
  test('import_export_import_isStabiel_naAanvullen', () => {
    const a = Json.parseImport(ANDROID)!          // import vult standaardinhoud aan (addMissingDefaults), zoals op Android
    const once = JSON.parse(Json.exportText(a)); delete once.geexporteerd
    const b = Json.parseImport(Json.exportText(a))!
    const twice = JSON.parse(Json.exportText(b)); delete twice.geexporteerd
    expect(canon(twice)).toEqual(canon(once))
    expect(b.habit('h_k9x2')!.name('nl')).toBe('Water drinken'); expect(b.isChecked('s_s03', '2026-12-01', '21:00')).toBe(true)
  })
  test('opslag_localStorageSleutel_leestTerug', () => {
    const kv = new MemoryStore(); kv.set('crosshabit', ANDROID)
    const d = readStored(kv)!; expect(d.habit('h_k9x2')).toBeDefined()
    writeStored(kv, d); expect(readStored(new MemoryStoreFrom(kv))!.habit('h_k9x2')!.times).toEqual(['08:00', '12:00', '20:00'])
  })
})

class MemoryStoreFrom extends MemoryStore {
  constructor(src: MemoryStore) { super(); const v = src.get('crosshabit'); if (v != null) this.set('crosshabit', v) }
}
