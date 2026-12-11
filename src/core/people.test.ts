/* 12-2026: inspiratiebibliotheek (brief punt 11) en doelen als motivatie: inhoud, planning, volgorde, migratie en opslag. */
import { describe, expect, test } from 'vitest'
import { ALL_DAYS, Db, Habit } from './model'
import { Json } from './store'
import { planLabel } from './labels'
import { HabitLinks } from './links'
import { LANG_KEYS } from './i18n'
import { PERSON_REC, STD_HABITS, STD_HABIT_BY_KEY, STD_PEOPLE, stdHabit } from './content'
import { OLD_GOALS, OLD_PEOPLE_1226 } from './oldgoals'

/* eslint-disable @typescript-eslint/no-explicit-any */
const words = (s: string) => s.trim().split(/\s+/).length
const set = (...n: number[]) => new Set(n)
const A = [1, 2, 3, 4, 5, 6, 7]
const nlNames = (person: string) => STD_PEOPLE.find(p => p.key === person)!.habitKeys.map(k => STD_HABIT_BY_KEY[k].name.nl)

/** De habitlijsten uit de brief, in volgorde (Nederlands, zonder slotpunt). */
const BRIEF: Record<string, string[]> = {
  franklin: ['Kies één voornemen als leidraad voor je dag', 'Lees iets dat je kennis vergroot', 'Houd je inkomsten en uitgaven bij', 'Leg je spullen op hun plek',
    "Kijk 's avonds eerlijk terug op je dag", 'Houd een vaste bedtijd aan'],
  darwin: ['Werk in ongestoorde blokken met volledige aandacht', 'Maak een wandeling over een vertrouwde route', "Neem 's middags rust", "Speel 's avonds een spelletje met iemand"],
  kant: ['Sta op een vast tijdstip op', 'Begin de ochtend rustig met een kop thee', 'Maak een wandeling op een vast tijdstip'],
  murakami: ['Begin de ochtend met schrijven', 'Ga hardlopen of zwemmen', 'Luister aandachtig naar muziek', "Lees een paar pagina's literatuur", 'Ga op een vast tijdstip naar bed'],
  beethoven: ['Bereid je ochtendkoffie met aandacht', 'Begin vroeg met componeren', 'Noteer muzikale ideeën zodra ze opkomen', 'Speel piano en oefen je muziek',
    'Bestudeer een muziekpartituur', 'Maak een lange wandeling met een notitieboekje', 'Luister aandachtig naar een muziekstuk'],
  vangogh: ['Kijk bewust naar het licht en de kleuren buiten', 'Maak buiten een schets of schilderstudie', 'Draag een schetsboekje bij je', 'Schilder naar directe waarneming',
    'Maak voorbereidende studies voor een schilderij', 'Observeer bewust de kleuren om je heen', 'Bestudeer kunst van andere kunstenaars', 'Maak een tekening van mensen of landschappen',
    'Bekijk je werk en noteer verbeterpunten', 'Schrijf een oprechte brief aan iemand die je dierbaar is', 'Schrijf of teken wat je die dag heeft geraakt',
    'Bewaar een bijzonder idee voor je volgende schilderij'],
  monet: ['Verzorg je tuin en planten', 'Loop door je tuin en observeer wat veranderd is', 'Kijk bewust naar het veranderende ochtendlicht', 'Schilder of schets buiten',
    'Schilder hetzelfde onderwerp onder verschillende lichtomstandigheden', 'Maak studieschetsen van bloemen en landschappen', 'Observeer weerspiegelingen in water',
    'Vergelijk meerdere schilderijen van hetzelfde onderwerp', 'Werk verder aan onafgemaakte schilderijen', 'Observeer hoe je tuin door de seizoenen verandert',
    'Bekijk je schilderijen naast elkaar', 'Bedenk welk onderwerp je opnieuw wilt schilderen'],
  davinci: ['Draag een notitieboekje bij je', 'Schrijf vragen op die je wilt onderzoeken', 'Bestudeer iets bijzonders uit de natuur', 'Maak een schets van een voorwerp of mechanisme',
    'Onderzoek hoe een alledaags voorwerp in elkaar zit', 'Maak een anatomische schets', 'Bestudeer de beweging van water, lucht of vogels',
    'Experimenteer met een nieuwe techniek of materiaal', 'Onderzoek een technisch probleem', 'Leer iets buiten je eigen vakgebied',
    'Maak een verzameling van interessante tekeningen en observaties', 'Orden je losse aantekeningen per onderwerp', 'Lees een wetenschappelijke of filosofische tekst'],
  einstein: ['Denk na over een onbeantwoorde vraag', 'Stel een vanzelfsprekend idee ter discussie', 'Lees iets over wetenschap of filosofie', 'Werk aan een ingewikkeld vraagstuk',
    'Maak een gedachte-experiment', 'Maak een wandeling om na te denken', 'Maak tijd voor een gesprek over grote vragen', 'Ga zeilen wanneer de gelegenheid zich voordoet',
    'Besteed tijd aan een hobby zonder prestatiedoel', 'Denk na over een natuurkundig verschijnsel', 'Speel viool of improviseer op de piano',
    "Wissel gedachten uit met vrienden of collega's", 'Geef jezelf voldoende tijd om te slapen'],
  gandhi: ['Begin met een moment van stilte', 'Doe iets praktisch met je handen', 'Maak een rustige wandeling', 'Help mee met praktische werkzaamheden in de keuken',
    'Neem bewust een periode van stilte', 'Spin katoen met aandacht', 'Maak een korte avondwandeling'],
  tesla: ['Visualiseer een ontwerp voordat je eraan begint', 'Noteer technische ideeën en ingevingen', 'Bedenk hoe een machine eenvoudiger kan functioneren',
    'Richt je aandacht op één technisch vraagstuk', 'Maak een technische schets van een nieuw idee', 'Onderzoek hoe een elektrisch of mechanisch systeem werkt',
    'Experimenteer met een klein technisch idee', 'Controleer je berekeningen en technische tekeningen', 'Bestudeer een nieuw technisch of wetenschappelijk onderwerp',
    'Voer de vogels in het park', 'Maak een lange wandeling', 'Denk rustig na over een onopgelost probleem', 'Schrijf op waar je bij je volgende experiment verdergaat'],
  armstrong: ['Maak een checklist voor belangrijke taken', 'Controleer je materiaal voordat je begint', 'Bestudeer het vluchtplan en de procedures',
    'Doe fysieke oefeningen om fit te blijven', 'Oefen het moeilijkste onderdeel opnieuw', 'Oefen een vluchtscenario in de simulator', 'Bestudeer de techniek achter je instrumenten',
    'Herhaal procedures totdat ze vertrouwd aanvoelen', 'Bespreek het vluchtplan met je team', 'Bespreek achteraf wat goed ging en beter kon',
    'Schrijf belangrijke lessen op uit je training', 'Bestudeer een technisch onderwerp dat je nog niet beheerst', 'Neem voldoende tijd om te herstellen'],
  dahl: ['Slijp je potloden voordat je begint met schrijven', 'Werk op je eigen vaste, rustige plek', 'Bescherm een ongestoord schrijfblok in de ochtend',
    'Schrijf een begin voor een nieuw verhaal', "Neem 's middags een korte rustpauze", 'Werk opnieuw aan je verhaal na de middagpauze'],
  dali: ['Noteer beelden die je je uit je dromen herinnert', 'Maak een snelle schets van een vreemd beeld', 'Schrijf een vreemd of onlogisch idee op',
    'Bestudeer klassieke schildertechnieken', 'Bekijk een alledaags voorwerp vanuit een vreemde invalshoek', 'Verzamel vreemde beelden en inspiratie',
    'Maak een collage van onverenigbare beelden', 'Schilder een landschap alsof het uit een droom komt', 'Doe een kort dutje met een sleutel in je hand',
    'Maak een schets waarin droom en werkelijkheid samenkomen', 'Maak een tekening zonder voorafgaand plan', 'Bekijk je schilderijen en zoek naar verborgen details',
    'Bewaar een bijzondere gedachte voor een volgend kunstwerk'],
  kafka: ['Doe lichte oefeningen bij een open raam', 'Maak een avondwandeling met een vriend', "Schrijf wanneer het 's avonds stil is"],
  babbage: ['Noteer een opvallende observatie uit je omgeving', 'Formuleer een wiskundig of technisch vraagstuk', 'Bekijk je eerdere berekeningen en aantekeningen',
    'Verdeel een ingewikkeld probleem in kleine stappen', 'Werk aan een eigen uitvinding', 'Teken een mechanisch ontwerp op papier', 'Controleer berekeningen en zoek naar fouten',
    'Onderzoek hoe een apparaat of systeem werkt', 'Test een technisch idee met een klein model', 'Leg je ontwerp of berekeningen uit aan iemand anders',
    'Lees over een nieuwe wetenschappelijke ontwikkeling', 'Werk je technische aantekeningen zorgvuldig bij', 'Nodig mensen uit voor een avond met goede gesprekken',
    'Wissel ideeën uit met andere wetenschappers en uitvinders'],
}

/** Deel 1: de gedocumenteerde planning per habit (in volgorde): [tijden, dagen]. */
const DEEL1: Record<string, [string[], number[]][]> = {
  franklin: [[['06:00'], A], [['12:00'], A], [['12:00'], A], [['18:00'], A], [['21:00'], A], [['22:00'], A]],
  darwin: [[['08:00'], A], [['12:00'], A], [['15:00'], A], [[], A]],
  kant: [[['05:00'], A], [['05:00'], A], [[], A]],
  murakami: [[['04:00'], A], [[], A], [[], A], [[], A], [['21:00'], A]],
  beethoven: [[[], []], [['05:00'], []], [[], []], [[], []], [[], []], [[], []], [[], []]],
  gandhi: [[['04:20'], A], [['07:00'], A], [['07:00'], A], [['07:00'], A], [[], [1]], [['16:30'], A], [['18:30'], A]],
  dahl: [[[], A], [['10:00'], A], [['10:00'], A], [['10:00'], A], [[], A], [['16:00'], A]],
  kafka: [[['19:30'], []], [['19:40'], []], [['22:30'], []]],
}
const recOf = (k: string) => { const r = PERSON_REC[k]; return [[...r[0]], [...r[1]].sort((a, b) => a - b)] }

describe('inspiratiebibliotheek 12-2026', () => {
  test('volgordeVanElkePersoon_isDeVolgordeUitDeBrief', () => {
    expect(new Set(Object.keys(BRIEF))).toEqual(new Set(STD_PEOPLE.map(p => p.key)))
    for (const [p, l] of Object.entries(BRIEF)) expect(nlNames(p), p).toEqual(l)
  })
  test('deel1_precieszoGepland_alsInDeBrief', () => {
    for (const [p, l] of Object.entries(DEEL1)) expect(STD_PEOPLE.find(x => x.key === p)!.habitKeys.map(recOf), p).toEqual(l)
  })
  test('deel2en4_geenVerzondenDagenOfTijden', () => {
    for (const p of ['vangogh', 'davinci', 'einstein', 'tesla', 'armstrong', 'dali', 'babbage', 'monet']) for (const k of STD_PEOPLE.find(x => x.key === p)!.habitKeys) {
      const [t, d] = recOf(k)
      expect(t, k).toEqual([])
      const allowed = k === 'p.babbage.3' ? [6] : k === 'p.monet.1' || k === 'p.monet.2' ? A : []
      expect(d, k).toEqual(allowed)
    }
    // geen tijden in een dagschema voor wie geen betrouwbaar vast schema heeft
    for (const p of ['vangogh', 'monet', 'davinci', 'einstein', 'tesla', 'armstrong', 'dali', 'babbage']) expect(STD_PEOPLE.find(x => x.key === p)!.lines, p).toEqual([])
  })
  test('elkePersoonshabit_heeftEenPlanningEnHoortBijPrecies1Persoon', () => {
    const personKeys = STD_PEOPLE.flatMap(p => p.habitKeys)
    expect(new Set(personKeys).size).toBe(personKeys.length)
    expect(new Set(personKeys)).toEqual(new Set(STD_HABITS.filter(h => h.key.startsWith('p.')).map(h => h.key)))
    expect(new Set(Object.keys(PERSON_REC))).toEqual(new Set(personKeys))
    // alle habits die er al waren, bestaan nog (Darwins middagrust is nu een eigen habit in plaats van s06)
    for (const [p, l] of Object.entries(OLD_PEOPLE_1226.keys)) for (const k of l) expect(personKeys.includes(k === 's06' ? 'p.darwin.3' : k), `${p} ${k}`).toBe(true)
  })
  test('namenEnDoelen_kortInElkeTaal_doelInIkVorm', () => {
    for (const k of STD_PEOPLE.flatMap(p => p.habitKeys)) {
      const h = STD_HABIT_BY_KEY[k]
      expect(words(h.name.nl), `${k} naam`).toBeLessThanOrEqual(10)
      expect(words(h.hint.nl), `${k} doel: ${h.hint.nl}`).toBeLessThanOrEqual(12)
      expect(h.hint.nl.endsWith('.'), k).toBe(true)
      for (const lang of LANG_KEYS) {
        expect(h.name.of(lang).startsWith('c_') || h.hint.of(lang).startsWith('c_'), `${lang} ${k}`).toBe(false)
        expect(/\d{1,2}[:.]\d{2}/.test(h.name.of(lang) + h.hint.of(lang)), `${lang} ${k}`).toBe(false)
      }
      // Frans: vaste spatie vóór ? ! : ;
      expect(/[^\u00a0][?!:;]/.test(h.name.of('fr') + ' ' + h.hint.of('fr')), `fr ${k}`).toBe(false)
    }
  })
  test('standaarddoelen_motivatieZonderFrequentieOfTijd', () => {
    for (const sh of STD_HABITS.filter(h => !h.key.startsWith('p.'))) {
      expect(words(sh.hint.nl), sh.key).toBeLessThanOrEqual(12)
      expect(/[.]$/.test(sh.hint.nl), sh.key).toBe(true)
      expect(/\b(elke|iedere|dagelijks|per (dag|week))\b|minimaal|\d/i.test(sh.hint.nl), `${sh.key}: ${sh.hint.nl}`).toBe(false)
      for (const lang of LANG_KEYS) expect(/\d{1,2}:\d{2}/.test(sh.hint.of(lang)), `${lang} ${sh.key}`).toBe(false)
    }
  })
})

describe('opslag en weergave zonder dagen', () => {
  test('legeDagen_blijvenLeegNaExportEnImport', () => {
    const d = Db.seeded(); const h = d.createHabit('Zomaar', null, ALL_DAYS, null); h.days = new Set(); h.times = ['07:00']
    const json: any = JSON.parse(JSON.stringify(Json.writeV2(d)))
    expect(json.habits.find((x: any) => x.id === h.id).days).toEqual([])
    const back = Json.readV2(json)!; expect(back.habit(h.id)!.days).toEqual(set()); expect(back.habit(h.id)!.times).toEqual(['07:00'])
    const again = Json.parseImport(Json.exportText(back))!; expect(again.habit(h.id)!.days).toEqual(set())
    // persoonshabits zonder planning blijven zonder planning
    const vg = again.persons.find(p => p.key === 'vangogh')!; expect(vg.habitIds.every(id => again.habit(id)!.days.size === 0)).toBe(true)
    // oude data: geen "days" of alleen ongeldige waarden = elke dag
    const old: any = JSON.parse(JSON.stringify(json)); const oh = old.habits.find((x: any) => x.id === h.id)
    delete oh.days; expect(Json.readV2(old)!.habit(h.id)!.days).toEqual(ALL_DAYS)
    oh.days = [0, 9]; expect(Json.readV2(old)!.habit(h.id)!.days).toEqual(ALL_DAYS)
  })
  test('planLabel_zonderDagen_nietGepland', () => {
    const h = new Habit('x', { days: new Set(), times: ['05:00'] })
    expect(planLabel(h, 'nl')).toBe('Niet gepland'); h.times = []; expect(planLabel(h, 'nl')).toBe('Niet gepland')
    h.days = new Set([1]); expect(planLabel(h, 'nl')).toBe('Ma')
  })
  test('overnemenNaarHabits_alleenIngevuldeDagenEnTijd_doelVolledig', () => {
    const d = Db.seeded(); const p = d.persons.find(x => x.key === 'tesla')!
    const src = d.habit(p.habitIds[0])!; const c = HabitLinks.addToLibrary(d, src.id)!
    expect(c.days).toEqual(set()); expect(c.times).toEqual([]); expect(c.goal).toBe(STD_HABIT_BY_KEY['p.tesla.1'].hint.nl)
  })
})

/** Zet de bekende personen terug naar de inhoud van vóór 12-2026 (zoals een bestaande gebruiker ze heeft). */
function toOld(d: Db): void {
  const O = OLD_PEOPLE_1226
  for (const p of d.persons) {
    if (p.key == null) continue
    const keep: string[] = []
    for (const k of O.keys[p.key]) {
      const id = p.habitIds.find(x => d.habit(x)!.key === (k === 's06' ? 'p.darwin.3' : k))!
      const h = d.habit(id)!
      if (k === 's06') { h.key = 's06'; h.icon = stdHabit('s06')!.emoji }
      const r = O.rec[k === 's06' ? 's06@darwin' : k]
      h.times = r ? [...r[0]] : []; h.days = new Set(r ? r[1] : ALL_DAYS)
      h.goal = OLD_GOALS[h.key!][0]
      if (O.icons[k]) h.icon = O.icons[k]
      keep.push(id)
    }
    const drop = p.habitIds.filter(x => !keep.includes(x))
    d.habits = d.habits.filter(h => !drop.includes(h.id))
    p.habitIds.splice(0, p.habitIds.length, ...keep)
  }
  d.settings.people1226 = false
}
const view = (d: Db) => d.persons.filter(p => p.key != null).map(p => [p.key, p.habitIds.map(id => {
  const h = d.habit(id)!; return [h.key, h.customName, h.times, [...h.days].sort(), h.goal, h.icon]
})])

describe('migratie 12-2026', () => {
  test('bestaandeGebruiker_krijgtNieuweInhoud_zoalsEenNieuweInstallatie', () => {
    const fresh = Db.seeded(); const d = Db.seeded(); toOld(d)
    expect(d.persons.find(p => p.key === 'darwin')!.habitIds.map(id => d.habit(id)!.key)).toEqual(['p.darwin.1', 'p.darwin.2', 's06', 'p.darwin.4'])
    const back = Json.readV2(JSON.parse(JSON.stringify(Json.writeV2(d))))!; expect(back.settings.people1226).toBe(false)
    back.addMissingDefaults()
    expect(back.settings.people1226).toBe(true)
    expect(view(back)).toEqual(view(fresh))
    // eenmalig en herhaalbaar: nog eens draaien verandert niets
    const once = JSON.stringify(Json.writeV2(back)); back.settings.people1226 = false; back.addMissingDefaults()
    expect(JSON.stringify(Json.writeV2(back))).toBe(once)
    const again = Json.parseImport(once)!; expect(JSON.stringify(Json.writeV2(again))).toBe(once)
  })
  test('eigenAanpassingenEnHabitsInDeBibliotheek_blijvenOnaangeroerd', () => {
    const d = Db.seeded(); toOld(d)
    const of = (person: string, key: string) => d.persons.find(p => p.key === person)!.habitIds.map(id => d.habit(id)!).find(h => h.key === key)!
    const kant = d.persons.find(p => p.key === 'kant')!
    const walk = of('kant', 'p.kant.3'); walk.times = ['16:00']                       // zelf gepland
    const tea = of('kant', 'p.kant.2'); kant.habitIds.splice(kant.habitIds.indexOf(tea.id), 1)   // zelf weggehaald
    const bed = of('franklin', 'p.franklin.4'); const oldBedName = OLD_PEOPLE_1226.names['p.franklin.4'][0]
    const lib = HabitLinks.addToLibrary(d, bed.id)!; lib.goal = OLD_GOALS['p.franklin.4'][0]      // kopie in Habits met de oude standaardtekst
    const ownGoal = of('franklin', 'p.franklin.1'); ownGoal.goal = 'Mijn eigen voornemen.'
    const renamed = of('gandhi', 'p.gandhi.4'); renamed.customName = 'Ochtendrondje'
    const franklin = d.persons.find(p => p.key === 'franklin')!; const own = d.addHabitForPerson(franklin.id, 'Brieven schrijven', null)!
    d.settings.people1226 = false; d.addMissingDefaults()

    expect(walk.times).toEqual(['16:00']); expect(walk.goal).toBe(STD_HABIT_BY_KEY['p.kant.3'].hint.nl)
    expect(kant.habitIds.some(id => d.habit(id)!.key === 'p.kant.2')).toBe(false)
    expect(lib.name('nl')).toBe(oldBedName); expect(lib.goal).toBe(OLD_GOALS['p.franklin.4'][0]); expect(lib.times).toEqual(['22:00'])
    expect(bed.name('nl')).toBe('Houd een vaste bedtijd aan'); expect(HabitLinks.libraryHabitOf(d, bed.id)!.id).toBe(lib.id)
    expect(ownGoal.goal).toBe('Mijn eigen voornemen.')
    expect(renamed.customName).toBe('Ochtendrondje'); expect(renamed.times).toEqual(['07:00'])   // oude standaardplanning bleef, want eigen naam
    // nieuwe habits erbij, in de volgorde van de brief; eigen habit onderaan
    expect(franklin.habitIds.map(id => d.habit(id)!.key ?? d.habit(id)!.customName)).toEqual(
      ['p.franklin.1', 'p.franklin.5', 'p.franklin.6', 'p.franklin.3', 'p.franklin.2', 'p.franklin.4', own.customName])
    expect(d.persons.find(p => p.key === 'franklin')!.habitIds.map(id => d.habit(id)!.times[0] ?? null)).toEqual(['06:00', '12:00', '12:00', '18:00', '21:00', '22:00', null])
  })
  test('darwin_aangepastePowernap_blijftEnKomtNietDubbel', () => {
    const d = Db.seeded(); toOld(d)
    const darwin = d.persons.find(p => p.key === 'darwin')!; const nap = darwin.habitIds.map(id => d.habit(id)!).find(h => h.key === 's06')!
    nap.times = ['14:00']
    d.addMissingDefaults()
    expect(nap.key).toBe('s06'); expect(nap.times).toEqual(['14:00'])
    expect(darwin.habitIds.map(id => d.habit(id)!.key)).toEqual(['p.darwin.1', 'p.darwin.2', 's06', 'p.darwin.4'])
  })
  test('oudeStandaarddoelen_beideVersies_wordenNieuw_eigenDoelBlijft', () => {
    for (const k of ['w01', 's19', 'p.kafka.2']) {
      const versions = OLD_GOALS[k]
      expect(versions.length, k).toBeGreaterThanOrEqual(10)   // origineel én tussenversie, vijf talen
      for (const old of versions) {
        const d = Db.seeded(); const h = d.habits.find(x => x.key === k && !x.inLibrary === k.startsWith('p.'))!
        h.goal = old; d.addMissingDefaults(); expect(h.goal, old).toBe(STD_HABIT_BY_KEY[k].hint.nl)
      }
    }
    const d = Db.seeded(); const h = d.habits.find(x => x.key === 's19')!; h.goal = 'Meer groente eten, voor mezelf.'
    d.addMissingDefaults(); expect(h.goal).toBe('Meer groente eten, voor mezelf.')
  })
})
