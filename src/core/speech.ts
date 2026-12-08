/*
 * Spraakherkenning: alleen de pure regels uit Speech.kt (de herkenning zelf, bijv. de Web Speech API, is UI-werk).
 */
import { I18n, trl } from './i18n'

export type SpeechOutcome =
  | { kind: 'heard'; text: string }
  | { kind: 'cancelled' } | { kind: 'noMatch' } | { kind: 'audio' } | { kind: 'network' } | { kind: 'failed' }

export const Speech = {
  /** Taalcode voor de herkenning, in de taal van de app. */
  tag(lang: string): string { return I18n.locale(lang) },
  /**
   * Vaste regel: de herkende tekst komt er met een spatie achter (toevoegen, nooit vervangen). Een leeg veld begint met een hoofdletter.
   * Een punt aan het eind valt weg. Nooit langer dan [max] tekens.
   */
  append(old: string, heard: string, max: number): string {
    const h = heard.trim().replace(/\s+/g, ' ').replace(/[. ]+$/, ''); if (h.length === 0) return old
    const base = old.trimEnd()
    return (base.length === 0 ? h.charAt(0).toUpperCase() + h.slice(1) : `${base} ${h}`).substring(0, max)
  },
  /** Opnieuw inspreken: staat het vorige resultaat nog ongewijzigd in het veld, dan terug naar de tekst van daarvoor. */
  beforeRedictate(value: string, base: string | null, produced: string | null): string { return produced != null && value === produced ? base ?? '' : value },
  /** Korte uitleg bij een fout (null = niets melden). */
  message(o: SpeechOutcome, lang: string): string | null {
    switch (o.kind) {
      case 'heard': case 'cancelled': return null
      case 'noMatch': return trl(lang, 'no_text_recognised_try_again_or')
      case 'audio': return trl(lang, 'the_microphone_is_not_available_allow')
      case 'network': return trl(lang, 'speech_recognition_could_not_connect_try')
      default: return trl(lang, 'speech_recognition_did_not_work_try')
    }
  },
  unavailable(lang: string): string { return trl(lang, 'speech_unavailable') },
}
