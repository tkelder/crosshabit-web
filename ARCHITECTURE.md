# CrossHabit Web – architectuur

Mobiele webapp (PWA) van CrossHabit, een port van de Android-app (Kotlin/Compose, versie 5.8).
Bron van waarheid voor gedrag en uiterlijk: `/home/user/habit-tracker-android/app/src/main/java/app/habittracker/*.kt`
(en de schermafbeeldingen in `/home/user/crosshabit-ref/screenshots/`, 800 px breed = 400dp × 2, tot 5200 px hoog).

## Techniek
- Vite + Preact + TypeScript (strict), `@preact/signals` voor reactiviteit. Geen andere UI-bibliotheken.
- Tests: vitest (`npx vitest run`). Build: `npm run build` → `dist/` (relatieve paden, base `./`).
- Alles draait in de browser; opslag in `localStorage` (sleutel `crosshabit`), geen server, geen pushmeldingen; herinneringen als agendabestand (`src/core/calendar.ts`).

## Mappen
- `src/core/` – pure logica, geen DOM/Preact (port van Model.kt, Store.kt, Content.kt, HabitLinks.kt, Planner.kt, I18n.kt, Emoji.kt):
  - `model.ts` – klassen/types (Habit, Category, Check, Person, Task, Settings, Archived …) en `Db` met alle bewerkingen (zelfde namen als in Kotlin, camelCase).
  - `content.ts` – standaardinhoud (categorieën, habits, personen, mappen, iconen).
  - `store.ts` – (de)serialisatie: hetzelfde JSON-formaat als Store.kt, zodat export/import tussen Android en web uitwisselbaar is; laden/opslaan in localStorage.
  - `i18n.ts` – `tr(key, ...args)`, `trl(lang, key, ...args)`, `trn(key, n)`; catalogi in `src/i18n/*.json` (gedeeld met Android, niet hand-bewerken behalve via nieuwe sleutels in alle 5 talen).
  - `crypto.ts` – versleutelde export (5.8): PBKDF2-SHA256 (600k, zout 16 bytes) → AES-256-GCM (IV 12 bytes), AAD met formaat, kdf, iteraties en zout; zelfde envelop en testvectoren als ExportCrypto.kt (`audit/vectoren/`).
  - `personsearch.ts` – matcher van de zoekbalk bij een persoon (5.8, Deel A); gelijk aan PersonSearch.kt.
  - `content-guard.test.ts` – bewaakt de teksten van personen in alle talen (geen instructies of lengte-eisen, geen lege teksten).
  - `planner.ts`, `links.ts`, `emoji.ts`, `dates.ts` (datumsleutels "yyyy-MM-dd", dag 1 = maandag … 7 = zondag).
- `src/state.ts` – app-staat: `AppStore` (db + `commit()` = opslaan + hertekenen) en `Ui` (tijdelijke schermstaat zoals in Ui.kt: open mappen, filters, toast, taskEdit, overlay …) als signals.
- `src/ui/` – thema (kleurtokens als CSS-variabelen, licht/donker, pastels), gedeelde componenten (SwipeCard, FoldHeader, FilterButton, SortIcon, SearchField, PlusMark, iconen als SVG-paden, Melding/toast, menu's).
- `src/screens/` – Dag (`today.tsx` + `tasks.tsx`), Habits (`habits.tsx` + bewerken), Inspiratie (`people.tsx` + `person-add.tsx`), Maand (`month.tsx`), Instellingen (`settings.tsx`), exporteren/importeren en opslagmeldingen (`export-flow.tsx`).
- Opslag (5.8): onleesbare of nieuwere gegevens worden eerst als reservekopie bewaard (`crosshabit-reserve-…`) en gemeld; mislukt opslaan, dan een melding met de vraag om te exporteren.

## Afspraken
- Teksten altijd via i18n (5 talen: nl, en, de, fr, es). Nieuwe sleutels in alle vijf de JSON-bestanden.
- Maten: 1dp = 1 CSS px; sp = px (de app volgt de browserlettergrootte niet apart).
- Mobiel eerst: max-breedte 600px gecentreerd op grote schermen; touch-gebaren (vegen, lang indrukken en slepen) met Pointer Events.
- Geen klikanimaties/ripples (zoals de app). Respecteer `prefers-reduced-motion`.
- Lettertype dagplanning: Caveat (`public/fonts/caveat.ttf`) of systeemlettertype.
- Commentaar in het Nederlands, kort, zoals in de Kotlin-bron.
