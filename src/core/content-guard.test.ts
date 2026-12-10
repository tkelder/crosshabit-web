/*
 * 5.8 (11.2): bewaking van de teksten bij de beroemde personen en de standaardinhoud, in alle talen.
 * Faalt als een omschrijving ontbreekt, leeg is, terugvalt op de sleutel, of leest als een instructie
 * ("schrijf…", "maximaal 60 tekens", "traduire…") in plaats van als de tekst zelf.
 */
import { describe, expect, test } from 'vitest'
import { I18n, LANG_KEYS } from './i18n'
import { STD_HABITS, STD_PEOPLE, stdHabit } from './content'

/** Zinnen die op een opdracht of een lengte-eis lijken, in de vijf talen. */
const INSTRUCTION = [
  /\b(max(imaal|imum|\.)?|min(imaal|imum)?|hoogstens|höchstens|au plus|como máximo|at most|up to)\s*\d+\s*(tekens|karakters|woorden|characters|chars|words|zeichen|wörter|caract[eè]res|mots|caracteres|palabras)\b/i,
  /\b\d+\s*(tekens|karakters|characters|chars|zeichen|caract[eè]res|caracteres)\b/i,
  /^\s*(schrijf|beschrijf|vertaal|geef|write|describe|translate|provide|schreibe|beschreibe|übersetze|écris|écrivez|décris|décrivez|traduis|traduisez|fournis|escribe|describe|traduce|proporciona)\b/i,
  /\b(instructie|instruction|anweisung|instrucción|placeholder|lorem ipsum)\b/i,
  /\b(TODO|FIXME|TBD|XXX)\b/,                // hoofdlettergevoelig: het Spaanse "todo" is gewoon tekst
  /\b(in het (nederlands|engels|frans)|in english|in french|en français|auf deutsch|en español)\b/i,
  /\{\{|\}\}|<\/?[a-z]+>|\[\[|\]\]/i,
]
/** Opdrachtvorm ("schrijf…") hoort alleen niet in omschrijvingen (die staan in de ik-vorm); habitnamen zijn zelf een opdracht. */
const IMPERATIVE = INSTRUCTION[2]
const looksLikeInstruction = (s: string, isHint = true) => INSTRUCTION.some(r => (isHint || r !== IMPERATIVE) && r.test(s))
const isHintKey = (k: string) => k.endsWith('/hint') || k.endsWith('/about')

/** Alle teksten die bij personen horen: rol, dagritme, en per habit naam en omschrijving. */
function personTexts(lang: string): [string, string][] {
  const out: [string, string][] = []
  for (const p of STD_PEOPLE) {
    out.push([`${p.key}/about`, p.about.of(lang)])
    p.lines.forEach(([t, l]) => out.push([`${p.key}/${t}`, l.of(lang)]))
    for (const k of p.habitKeys) {
      const h = stdHabit(k)
      out.push([`${p.key}/${k}/name`, h == null ? '' : h.name.of(lang)])
      out.push([`${p.key}/${k}/hint`, h == null ? '' : h.hint.of(lang)])
    }
  }
  return out
}

describe('inhoud personen en standaardhabits (11.2)', () => {
  test('elke persoonshabit bestaat en heeft in elke taal een naam en een omschrijving (geen sleutel, niet leeg)', () => {
    for (const lang of LANG_KEYS) {
      const bad = personTexts(lang).filter(([, v]) => v.trim() === '' || /^c_[a-z0-9_]+$/.test(v.trim())).map(([k]) => k)
      expect(bad, `${lang}: ontbrekende tekst`).toEqual([])
    }
  })
  test('geen instructie- of lengte-eisteksten in de inhoud van personen en standaardhabits', () => {
    for (const lang of LANG_KEYS) {
      const all = [...personTexts(lang), ...STD_HABITS.flatMap(h => [[`${h.key}/name`, h.name.of(lang)], [`${h.key}/hint`, h.hint.of(lang)]] as [string, string][])]
      expect(all.filter(([k, v]) => looksLikeInstruction(v, isHintKey(k))).map(([k, v]) => `${k}: ${v}`), `${lang}: instructietekst`).toEqual([])
    }
  })
  test('geen instructietekst in de vertaalbestanden zelf', () => {
    for (const lang of LANG_KEYS) {
      const t = I18n.table(lang)
      // sleutels die bewust over tekens/lengte gaan (wachtwoord, foutmeldingen) zijn geen inhoud
      const allowed = new Set(['pw_too_short'])
      expect(Object.entries(t).filter(([k, v]) => k.startsWith('c_') && !allowed.has(k) && looksLikeInstruction(v, false)).map(([k, v]) => `${k}: ${v}`), lang).toEqual([])
    }
  })
  test('een omschrijving is niet in een andere taal blijven staan (Frans ≠ Engels of Nederlands bij lange teksten)', () => {
    for (const lang of ['fr', 'de', 'es']) {
      const same = STD_HABITS.filter(h => { const v = h.hint.of(lang); return v.length > 25 && (v === h.hint.of('en') || v === h.hint.of('nl')) }).map(h => h.key)
      expect(same, `${lang}: onvertaalde omschrijvingen`).toEqual([])
    }
  })
  test('de detector herkent de bekende vormen', () => {
    for (const s of ['Écrivez une phrase courte de 60 caractères maximum.', 'Maximaal 60 tekens', 'Write a short motivating line', 'Traduisez ce texte', 'Describe the habit in English'])
      expect(looksLikeInstruction(s), s).toBe(true)
    for (const s of ["Je commence la journée l'esprit clair.", 'Na een rustpauze kan ik weer helder verder werken.', 'Ich lese jeden Abend zehn Seiten.'])
      expect(looksLikeInstruction(s), s).toBe(false)
  })
})
