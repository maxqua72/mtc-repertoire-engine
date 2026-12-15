/** Testi del processo principale (finestre di sistema), in italiano e inglese. */
const TEXTS = {
  it: {
    port_busy: 'La porta 28080 è già usata da un altro programma. Chiudilo e riapri l\'applicazione.',
    choose_engine: 'Scegli il file del motore',
    programs: 'Programmi',
    all_files: 'Tutti i file',
    update_title: 'Aggiornamento disponibile',
    update_message: 'È disponibile una nuova versione: viene scaricata mentre continui a lavorare.',
    downloaded_title: 'Aggiornamento scaricato',
    downloaded_message: 'La nuova versione è pronta.',
    downloaded_detail: 'Riavvia l\'applicazione per installarla.',
    restart: 'Riavvia e installa',
    later: 'Più tardi',
    title_connected: 'collegato a MindTheCheck',
    title_working: 'il motore sta calcolando',
  },
  en: {
    port_busy: 'Port 28080 is already in use by another program. Close it and open the application again.',
    choose_engine: 'Choose the engine file',
    programs: 'Programs',
    all_files: 'All files',
    update_title: 'Update available',
    update_message: 'A new version is available: it downloads while you keep working.',
    downloaded_title: 'Update downloaded',
    downloaded_message: 'The new version is ready.',
    downloaded_detail: 'Restart the application to install it.',
    restart: 'Restart and install',
    later: 'Later',
    title_connected: 'connected to MindTheCheck',
    title_working: 'the engine is thinking',
  },
};

export const text = (language, key) => (TEXTS[language] ?? TEXTS.en)[key];
