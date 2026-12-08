/*
 * Emoji-hulpjes (port van de pure delen van Emoji.kt). De kiezer zelf is UI en hoort in src/ui.
 * Precies één emoji per icoon (vlag, huidskleur of familie telt als één), opgeslagen als tekst.
 */

function firstGrapheme(s: string): string {
  try {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter
    if (Seg) { for (const x of new Seg(undefined, { granularity: 'grapheme' }).segment(s)) return x.segment; return '' }
  } catch { /* terugval hieronder */ }
  // terugval zonder Intl.Segmenter: één codepunt met eventuele variatiekiezers, huidskleuren en ZWJ-reeksen
  const m = s.match(/^(?:\p{RI}\p{RI}|[\s\S](?:[︎️⃣]|\p{Emoji_Modifier})*(?:‍[\s\S](?:[︎️]|\p{Emoji_Modifier})*)*)/u)
  return m ? m[0] : ''
}

export const Emoji = {
  /** Precies één emoji (één grafeemcluster met een emojiteken erin), anders null. */
  single(text: string): string | null {
    const s = text.trim(); if (s.length === 0) return null
    if (firstGrapheme(s) !== s) return null                         // meer dan één teken
    for (const ch of s) {
      const cp = ch.codePointAt(0)!
      if (/\p{So}/u.test(ch) || (cp >= 0x1F1E6 && cp <= 0x1F1FF) || cp === 0x20E3 || (cp >= 0x1F300 && cp <= 0x1FAFF)) return s
    }
    return null
  },
  /** Te tonen icoon: de emoji, of [fallback] als er geen is. (Controle op een ontbrekend glyph is UI-werk.) */
  show(e: string | null | undefined, fallback: string): string { return e == null || e === '' ? fallback : e },
}
