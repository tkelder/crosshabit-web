import { it } from 'vitest'
import { Db, ALL_DAYS } from '../../src/core/model'
import { Json, MemoryStore, writeStored, STORE_KEY } from '../../src/core/store'
import { addDaysKey } from '../../src/core/dates'

/** Audit stap 6: 10 habits, 5000 afvinkingen over ±3 jaar (Node, geen browser of toestel). */
it('prestaties met 5000 afvinkingen', () => {
  const d = Db.seeded('nl')
  const hs = Array.from({ length: 10 }, (_, i) => d.createHabit('Perf ' + (i + 1), i % 2 ? `${String(7 + i).padStart(2, '0')}:00` : null, ALL_DAYS, null))
  const vandaag = new Date().toISOString().slice(0, 10); const start = addDaysKey(vandaag, -1095)
  let n = 0, i = 0
  while (n < 5000) { const h = hs[i % 10]; const dk = addDaysKey(start, Math.floor(i * 7 / 10) % 1095); if (!d.isChecked(h.id, dk)) { d.toggleCheck(h.id, dk); n++ } i++ }
  for (let k = 0; k < 20; k++) d.todayParts(vandaag)
  let t = performance.now(); for (let k = 0; k < 100; k++) d.todayParts(vandaag); const tp = (performance.now() - t) / 100
  const kv = new MemoryStore(); t = performance.now(); for (let k = 0; k < 5; k++) writeStored(kv, d); const ts = (performance.now() - t) / 5
  const bytes = new TextEncoder().encode(kv.get(STORE_KEY)!).length
  console.log(`AUDIT PERF web: habits=${d.habits.length} checks=${d.checks.size} todayParts=${tp.toFixed(3)} ms save=${ts.toFixed(2)} ms json=${bytes} bytes (${(bytes / 1024).toFixed(0)} kB), export=${(Json.exportText(d).length / 1024).toFixed(0)} kB`)
})
