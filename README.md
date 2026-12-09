# CrossHabit Web

CrossHabit als mobiele webapp (PWA): dezelfde app als de Android-versie 5.6.2, maar dan in de browser.
Werkt op elke telefoon (Android en iPhone), is te installeren op het beginscherm en werkt daarna ook offline.

## Gebruiken
Open de site op je telefoon en kies **Toevoegen aan startscherm** (Android: menu ⋮ → *App installeren*; iPhone/Safari: deelknop → *Zet op beginscherm*).

- **Gegevens** blijven op je eigen toestel, in de browser (localStorage). Er is geen account en geen server.
- **Overzetten** tussen de Android-app en de website: Instellingen → *Exporteren* en op het andere toestel *Importeren*. Het bestand is hetzelfde formaat.
- **Herinneringen**: een website kan zonder server geen meldingen op vaste tijden sturen. Daarom maakt de webapp in Instellingen een **agendabestand** (.ics): elke habit in Dag met een tijd wordt een terugkerende afspraak met melding. Zet ze in een aparte agenda 'CrossHabit'; bij wijzigingen verwijder je die agenda en voeg je het nieuwe bestand toe (de app meldt wanneer je planning sinds het laatste bestand is veranderd).
- Browsergegevens wissen = je CrossHabit-gegevens kwijt. Exporteer af en toe een reservekopie.

## Ontwikkelen
```bash
npm install
npm run dev          # ontwikkelserver
npx vitest run       # logicatests (zelfde gevallen als de Android-tests)
npm run build        # productie in dist/
```
Opbouw: zie [ARCHITECTURE.md](ARCHITECTURE.md). De teksten (5 talen) in `src/i18n/` zijn dezelfde als in de Android-app.

## Publiceren op GitHub Pages
```bash
scripts/deploy.sh                 # bouwt en zet dist/ op de branch gh-pages
git push origin gh-pages
```
Eenmalig in de repo: *Settings → Pages → Build and deployment → Deploy from a branch → `gh-pages` / `(root)`*.
De site gebruikt relatieve paden, dus hij werkt onder elk adres (bijv. `…github.io/crosshabit-web/`).

## Licentie
Lettertype Caveat: SIL Open Font License (zie `public/fonts/caveat-OFL.txt`).
