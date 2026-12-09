import { currentLang } from '../core/i18n'

/*
 * Teksten die alleen de webapp nodig heeft en (nog) niet in de gedeelde catalogi staan.
 * TODO: als sleutels "share" en "follows_system_dark_mode" toevoegen aan src/i18n/*.json.
 */
const WEB_TEXT: Record<string, Record<string, string>> = {
  share: { nl: 'Delen', en: 'Share', de: 'Teilen', fr: 'Partager', es: 'Compartir' },
  share_failed: {
    nl: 'Delen lukt niet in deze browser. Gebruik Exporteren.', en: "Sharing doesn't work in this browser. Use Export.",
    de: 'Teilen klappt in diesem Browser nicht. Nutze Exportieren.', fr: 'Le partage ne fonctionne pas dans ce navigateur. Utilise Exporter.',
    es: 'Compartir no funciona en este navegador. Usa Exportar.',
  },
  hours: { nl: 'Uren', en: 'Hours', de: 'Stunden', fr: 'Heures', es: 'Horas' },
  minutes: { nl: 'Minuten', en: 'Minutes', de: 'Minuten', fr: 'Minutes', es: 'Minutos' },
  cal_title: { nl: 'Herinneringen in je agenda', en: 'Reminders in your calendar', de: 'Erinnerungen im Kalender', fr: 'Rappels dans ton agenda', es: 'Recordatorios en tu calendario' },
  cal_intro: {
    nl: 'Een website kan geen meldingen sturen als hij dicht is. Zet je herinneringen daarom in je agenda: elke habit in Dag met een tijd wordt een terugkerende afspraak met een melding.',
    en: "A website can't send notifications while it's closed. So put your reminders in your calendar: every habit in Day with a time becomes a repeating event with an alert.",
    de: 'Eine Website kann keine Benachrichtigungen senden, wenn sie geschlossen ist. Leg deine Erinnerungen deshalb in deinen Kalender: Jedes Habit in Tag mit Uhrzeit wird ein wiederkehrender Termin mit Hinweis.',
    fr: "Un site web ne peut pas envoyer de notifications quand il est fermé. Mets donc tes rappels dans ton agenda : chaque habitude dans Jour avec une heure devient un événement récurrent avec une alerte.",
    es: 'Una web no puede enviar notificaciones cuando está cerrada. Por eso, pon tus recordatorios en tu calendario: cada hábito en Día con hora se convierte en un evento periódico con aviso.',
  },
  cal_count_one: { nl: '1 herinnering', en: '1 reminder', de: '1 Erinnerung', fr: '1 rappel', es: '1 recordatorio' },
  cal_count: { nl: '{0} herinneringen', en: '{0} reminders', de: '{0} Erinnerungen', fr: '{0} rappels', es: '{0} recordatorios' },
  cal_none: {
    nl: 'Nog geen habits met een tijd in Dag.', en: 'No habits with a time in Day yet.', de: 'Noch keine Habits mit Uhrzeit in Tag.',
    fr: "Pas encore d'habitudes avec une heure dans Jour.", es: 'Todavía no hay hábitos con hora en Día.',
  },
  cal_make: { nl: 'Agendabestand maken', en: 'Create calendar file', de: 'Kalenderdatei erstellen', fr: 'Créer le fichier agenda', es: 'Crear archivo de calendario' },
  cal_saved: { nl: 'Agendabestand gemaakt', en: 'Calendar file created', de: 'Kalenderdatei erstellt', fr: 'Fichier agenda créé', es: 'Archivo de calendario creado' },
  cal_last: { nl: 'Laatste agendabestand: {0}', en: 'Last calendar file: {0}', de: 'Letzte Kalenderdatei: {0}', fr: 'Dernier fichier agenda : {0}', es: 'Último archivo de calendario: {0}' },
  cal_changed: {
    nl: 'Je planning is gewijzigd sinds je laatste agendabestand. Maak een nieuw bestand en vervang de oude afspraken.',
    en: 'Your plan has changed since your last calendar file. Create a new file and replace the old events.',
    de: 'Deine Planung hat sich seit der letzten Kalenderdatei geändert. Erstelle eine neue Datei und ersetze die alten Termine.',
    fr: 'Ton planning a changé depuis ton dernier fichier agenda. Crée un nouveau fichier et remplace les anciens événements.',
    es: 'Tu planificación ha cambiado desde tu último archivo de calendario. Crea un archivo nuevo y sustituye los eventos antiguos.',
  },
  cal_removed: {
    nl: "Er staan geen herinneringen meer in je planning. Verwijder de agenda 'CrossHabit' om de oude afspraken weg te halen.",
    en: "There are no reminders in your plan anymore. Delete the calendar 'CrossHabit' to remove the old events.",
    de: "In deiner Planung gibt es keine Erinnerungen mehr. Lösche den Kalender 'CrossHabit', um die alten Termine zu entfernen.",
    fr: "Ton planning ne contient plus de rappels. Supprime l'agenda « CrossHabit » pour retirer les anciens événements.",
    es: "Ya no hay recordatorios en tu planificación. Elimina el calendario 'CrossHabit' para quitar los eventos antiguos.",
  },
  cal_how: { nl: 'Wijzigen of verwijderen', en: 'Changing or removing', de: 'Ändern oder entfernen', fr: 'Modifier ou supprimer', es: 'Cambiar o eliminar' },
  cal_how_text: {
    nl: "Een agenda kan afspraken uit een bestand niet zelf bijwerken of weghalen. Zo houd je het netjes:\n\n1. Maak in je agenda een aparte agenda 'CrossHabit' en zet de afspraken bij het toevoegen daarin.\n2. Iets gewijzigd? Verwijder de agenda 'CrossHabit' (dan zijn alle oude afspraken weg), maak hem opnieuw aan en voeg het nieuwe bestand toe.\n3. Geen herinneringen meer? Verwijder alleen de agenda 'CrossHabit'.\n\niPhone: open het bestand en kies bij toevoegen de agenda 'CrossHabit'. Agenda's maak en verwijder je in de Agenda-app onder 'Agenda's'.\nGoogle Agenda: importeren gaat via calendar.google.com › Instellingen › Importeren en exporteren; kies daar de agenda 'CrossHabit'.",
    en: "A calendar can't update or remove events from a file by itself. Keep it tidy like this:\n\n1. Create a separate calendar 'CrossHabit' and put the events in it when adding them.\n2. Something changed? Delete the calendar 'CrossHabit' (all old events go with it), create it again and add the new file.\n3. No more reminders? Just delete the calendar 'CrossHabit'.\n\niPhone: open the file and choose the calendar 'CrossHabit' when adding. You create and delete calendars in the Calendar app under 'Calendars'.\nGoogle Calendar: import via calendar.google.com › Settings › Import & export and choose the calendar 'CrossHabit'.",
    de: "Ein Kalender kann Termine aus einer Datei nicht selbst ändern oder entfernen. So bleibt es ordentlich:\n\n1. Lege einen eigenen Kalender 'CrossHabit' an und füge die Termine dort hinzu.\n2. Etwas geändert? Lösche den Kalender 'CrossHabit' (alle alten Termine verschwinden), lege ihn neu an und füge die neue Datei hinzu.\n3. Keine Erinnerungen mehr? Lösche einfach den Kalender 'CrossHabit'.\n\niPhone: Öffne die Datei und wähle beim Hinzufügen den Kalender 'CrossHabit'. Kalender legst du in der Kalender-App unter 'Kalender' an oder löschst sie dort.\nGoogle Kalender: Importieren über calendar.google.com › Einstellungen › Importieren & exportieren; wähle dort den Kalender 'CrossHabit'.",
    fr: "Un agenda ne peut pas modifier ni supprimer lui-même les événements d'un fichier. Pour rester organisé :\n\n1. Crée un agenda séparé « CrossHabit » et ajoute-y les événements.\n2. Quelque chose a changé ? Supprime l'agenda « CrossHabit » (tous les anciens événements disparaissent), recrée-le et ajoute le nouveau fichier.\n3. Plus de rappels ? Supprime simplement l'agenda « CrossHabit ».\n\niPhone : ouvre le fichier et choisis l'agenda « CrossHabit » lors de l'ajout. Les agendas se créent et se suppriment dans l'app Calendrier, sous « Calendriers ».\nGoogle Agenda : importe via calendar.google.com › Paramètres › Importer et exporter, puis choisis l'agenda « CrossHabit ».",
    es: "Un calendario no puede actualizar ni eliminar por sí solo los eventos de un archivo. Para mantenerlo ordenado:\n\n1. Crea un calendario aparte 'CrossHabit' y añade ahí los eventos.\n2. ¿Algo ha cambiado? Elimina el calendario 'CrossHabit' (se van todos los eventos antiguos), créalo de nuevo y añade el archivo nuevo.\n3. ¿Ya no quieres recordatorios? Elimina solo el calendario 'CrossHabit'.\n\niPhone: abre el archivo y elige el calendario 'CrossHabit' al añadirlo. Los calendarios se crean y eliminan en la app Calendario, en 'Calendarios'.\nGoogle Calendar: importa desde calendar.google.com › Configuración › Importar y exportar y elige el calendario 'CrossHabit'.",
  },
  added_to_habits: { nl: 'Toegevoegd aan Habits', en: 'Added to Habits', de: 'Zu Habits hinzugefügt', fr: 'Ajoutée à Habitudes', es: 'Añadido a Hábitos' },
  add_new_habit_to_habits: { nl: 'Nieuwe habit toevoegen aan Habits', en: 'Add new habit to Habits', de: 'Neues Habit zu Habits hinzufügen', fr: 'Ajouter une nouvelle habitude à Habitudes', es: 'Añadir un hábito nuevo a Hábitos' },
  add_habit_to_person: { nl: 'Nieuwe habit toevoegen aan {0}', en: 'Add new habit to {0}', de: 'Neues Habit zu {0} hinzufügen', fr: 'Ajouter une nouvelle habitude à {0}', es: 'Añadir un hábito nuevo a {0}' },
  added_to_person: { nl: 'Toegevoegd aan {0}', en: 'Added to {0}', de: 'Zu {0} hinzugefügt', fr: 'Ajoutée à {0}', es: 'Añadido a {0}' },
  put_on_daylist: { nl: 'Op daglijst zetten', en: 'Put on day list', de: 'Auf die Tagesliste', fr: 'Mettre dans la liste du jour', es: 'Poner en la lista del día' },
  take_off_daylist: { nl: 'Van daglijst halen', en: 'Take off day list', de: 'Von der Tagesliste nehmen', fr: 'Retirer de la liste du jour', es: 'Quitar de la lista del día' },
  taken_off_daylist: { nl: 'Van je daglijst gehaald', en: 'Taken off your day list', de: 'Von deiner Tagesliste genommen', fr: 'Retirée de ta liste du jour', es: 'Quitado de tu lista del día' },
  put_on_daylist_done: { nl: 'Op je daglijst gezet', en: 'Put on your day list', de: 'Auf deine Tagesliste gesetzt', fr: 'Ajoutée à ta liste du jour', es: 'Puesto en tu lista del día' },
  choose_days_first: { nl: 'Kies eerst op welke dagen je deze habit wilt doen.', en: 'First choose the days for this habit.', de: 'Wähle zuerst die Tage für dieses Habit.', fr: "Choisis d'abord les jours pour cette habitude.", es: 'Elige primero los días para este hábito.' },
  sort: { nl: 'Sorteren', en: 'Sort', de: 'Sortieren', fr: 'Trier', es: 'Ordenar' },
  new_folder_short: { nl: 'Nieuwe map', en: 'New folder', de: 'Neuer Ordner', fr: 'Nouveau dossier', es: 'Carpeta nueva' },
  add_person: { nl: 'Persoon toevoegen', en: 'Add person', de: 'Person hinzufügen', fr: 'Ajouter une personne', es: 'Añadir persona' },
  person_name: { nl: 'Naam', en: 'Name', de: 'Name', fr: 'Nom', es: 'Nombre' },
  person_role: { nl: 'Rol (optioneel)', en: 'Role (optional)', de: 'Rolle (optional)', fr: 'Rôle (facultatif)', es: 'Rol (opcional)' },
  person_added: { nl: '{0} toegevoegd', en: '{0} added', de: '{0} hinzugefügt', fr: '{0} ajouté·e', es: '{0} añadido' },
  mic_unsupported: {
    nl: 'Dicteren met deze knop werkt niet in deze browser. Gebruik de microfoon op je toetsenbord.',
    en: "Dictation with this button doesn't work in this browser. Use the microphone on your keyboard.",
    de: 'Diktieren mit dieser Taste funktioniert in diesem Browser nicht. Nutze das Mikrofon deiner Tastatur.',
    fr: 'La dictée avec ce bouton ne fonctionne pas dans ce navigateur. Utilise le micro de ton clavier.',
    es: 'Dictar con este botón no funciona en este navegador. Usa el micrófono del teclado.',
  },
  mic_denied: {
    nl: 'Geen toegang tot de microfoon. Sta die toe in de instellingen van je browser, of gebruik de microfoon op je toetsenbord.',
    en: 'No access to the microphone. Allow it in your browser settings, or use the microphone on your keyboard.',
    de: 'Kein Zugriff aufs Mikrofon. Erlaube ihn in den Browser-Einstellungen oder nutze das Mikrofon deiner Tastatur.',
    fr: "Pas d'accès au micro. Autorise-le dans les réglages du navigateur, ou utilise le micro de ton clavier.",
    es: 'Sin acceso al micrófono. Permítelo en los ajustes del navegador o usa el micrófono del teclado.',
  },
  mic_nothing: { nl: 'Niets verstaan. Probeer het nog eens.', en: "Didn't catch that. Try again.", de: 'Nichts verstanden. Versuch es noch einmal.', fr: "Je n'ai rien compris. Réessaie.", es: 'No te he entendido. Inténtalo de nuevo.' },
  goal_placeholder: { nl: 'Waarom wil je dit volhouden?', en: 'Why do you want to keep this up?', de: 'Warum willst du das durchhalten?', fr: 'Pourquoi veux-tu tenir cette habitude ?', es: '¿Por qué quieres mantenerlo?' },
  goal_suggestions: { nl: 'Suggesties', en: 'Suggestions', de: 'Vorschläge', fr: 'Suggestions', es: 'Sugerencias' },
  goal_s1: { nl: 'Meer energie voor de rest van de dag.', en: 'More energy for the rest of the day.', de: 'Mehr Energie für den restlichen Tag.', fr: "Plus d'énergie pour le reste de la journée.", es: 'Más energía para el resto del día.' },
  goal_s2: { nl: 'Rust in mijn hoofd.', en: 'A calm mind.', de: 'Ruhe im Kopf.', fr: "L'esprit au calme.", es: 'Calma en la cabeza.' },
  goal_s3: { nl: 'Fitter en sterker worden.', en: 'Getting fitter and stronger.', de: 'Fitter und stärker werden.', fr: 'Devenir plus en forme et plus fort·e.', es: 'Estar más en forma y más fuerte.' },
  goal_s4: { nl: 'Beter slapen en uitgerust wakker worden.', en: 'Sleep better and wake up rested.', de: 'Besser schlafen und ausgeruht aufwachen.', fr: 'Mieux dormir et me réveiller reposé·e.', es: 'Dormir mejor y despertar descansado.' },
  goal_s5: { nl: 'Tijd voor mezelf.', en: 'Time for myself.', de: 'Zeit für mich.', fr: 'Du temps pour moi.', es: 'Tiempo para mí.' },
  goal_s6: { nl: 'Dichter bij de mensen om wie ik geef.', en: 'Closer to the people I care about.', de: 'Näher an den Menschen, die mir wichtig sind.', fr: "Plus proche des gens qui comptent pour moi.", es: 'Más cerca de la gente que me importa.' },
  follows_system: {
    nl: 'Volgt je apparaat: donker als de donkere modus aan staat, anders beige.',
    en: 'Follows your device: dark when dark mode is on, otherwise beige.',
    de: 'Folgt deinem Gerät: dunkel, wenn der Dunkelmodus an ist, sonst beige.',
    fr: 'Suit ton appareil : sombre quand le mode sombre est activé, sinon beige.',
    es: 'Sigue a tu dispositivo: oscuro si el modo oscuro está activado; si no, beige.',
  },
}
export function webText(key: string, ...args: (string | number)[]): string {
  const m = WEB_TEXT[key]; let t = m[currentLang()] ?? m.en
  args.forEach((a, i) => { t = t.replace(`{${i}}`, String(a)) })
  return t
}
