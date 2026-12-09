# CrossHabit-web verhuizen naar techpainter.github.io

Het doel: de webversie staat straks op **https://techpainter.github.io/crosshabit-web/** in plaats van op tkelder.github.io.

Hoe: Ties zet de repository `tkelder/crosshabit-web` over naar het GitHub-account `Techpainter`. De code, de geschiedenis en de gepubliceerde versie (branch `gh-pages`) gaan mee. Er hoeft niets opnieuw gebouwd te worden, want de app gebruikt alleen relatieve paden en werkt dus op elk adres.

Let op: je habits, afvinkingen en instellingen staan in je browser, gekoppeld aan het adres. Het nieuwe adres begint leeg, en het oude adres werkt na de overdracht niet meer. Exporteer je gegevens daarom eerst (stap 1).

## Stap 1 – Rik: gegevens bewaren (vóór de overdracht)
1. Open op je telefoon de huidige webversie: https://tkelder.github.io/crosshabit-web/
2. Ga naar **Instellingen** (tandwiel rechtsboven).
3. Tik op **Exporteren** en bewaar het bestand, bijvoorbeeld in Downloads. Je kunt ook **Delen** gebruiken en het naar jezelf sturen.
4. Laat Ties weten dat het bestand bewaard is.

## Stap 2 – Ties: repository overdragen
1. Ga naar https://github.com/tkelder/crosshabit-web → **Settings**.
2. Scroll naar **Danger Zone** → **Transfer ownership**.
3. Kies **Specify an organization or username**, vul `Techpainter` in en typ ter bevestiging `tkelder/crosshabit-web`.
4. Klik op **I understand, transfer this repository**.

## Stap 3 – Rik: overdracht accepteren
1. Je krijgt een e-mail van GitHub ("tkelder would like to transfer crosshabit-web to you"). Open de link en accepteer. De link is één dag geldig.
2. De repository staat daarna op https://github.com/Techpainter/crosshabit-web

## Stap 4 – Rik: GitHub Pages aanzetten
1. Ga in https://github.com/Techpainter/crosshabit-web naar **Settings** → **Pages** (in het menu links).
2. Kies bij **Source** de optie **Deploy from a branch**.
3. Kies bij **Branch** `gh-pages` en map `/ (root)`, en klik op **Save**.
4. Wacht 1 à 2 minuten en open https://techpainter.github.io/crosshabit-web/
   (Bovenaan de Pages-pagina verschijnt "Your site is live at …".)

## Stap 5 – Rik: Ties toegang geven (voor updates)
Zodat Ties en Claude nieuwe versies kunnen blijven publiceren:
1. **Settings** → **Collaborators** → **Add people**.
2. Zoek `tkelder` en kies **Add tkelder to this repository**. Ties accepteert de uitnodiging.

## Stap 6 – Rik: gegevens terugzetten en app installeren
1. Open op je telefoon https://techpainter.github.io/crosshabit-web/
2. Ga naar **Instellingen** → **Importeren** en kies het bestand uit stap 1. Je habits en afvinkingen staan er weer.
3. Zet de app op je beginscherm via het browsermenu → **Toevoegen aan startscherm** (of **App installeren**).
4. Verwijder het oude CrossHabit-icoon van tkelder.github.io van je beginscherm; dat adres werkt niet meer.

## Wat Ties/Claude daarna doet
- Het adres van de repository bijwerken: `git remote set-url origin https://github.com/Techpainter/crosshabit-web`.
- Publiceren gaat daarna zoals altijd naar de branch `gh-pages`, nu op techpainter.github.io.
