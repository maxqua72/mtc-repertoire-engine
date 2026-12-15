import { reactive } from 'vue';

const MESSAGES = {
  it: {
    remove_named: 'Rimuovi {engine}',
    in_use: 'in uso',
    threads_short: 'su {n}',
    memory_short: 'MB, consigliati {n}',
    white: 'Bianco',
    black: 'Nero',
    gauge: 'Barra della valutazione',
    error_boot_timeout: 'Il motore non risponde. Prova a ridurre la memoria o scegli un altro motore.',
    engines: 'Motori',
    add_engine: 'Aggiungi motore',
    adding: 'Controllo il motore…',
    tab_web: 'Con MindTheCheck',
    tab_local: 'Analisi locale',
    version: 'Versione {version}',
    language: 'Lingua',
    close: 'Chiudi',

    none_title: 'Aggiungi il tuo primo motore',
    none_text: 'Scegli il file di un motore di scacchi presente su questo computer, per esempio Stockfish.',

    waiting_title: 'In attesa di MindTheCheck',
    waiting_text: 'In Openings Repertoire apri il menu Altro e accendi "Motore esterno".',
    connected: 'Collegato a {host}',
    idle: 'Pronto: aspetta una posizione da analizzare.',
    analyzing: 'Analisi in corso: {details}',
    starting: 'Analisi in corso',
    depth_n: 'profondità {depth}',
    speed: '{speed} posizioni al secondo',
    millions: '{n} milioni di',
    thousands: '{n} mila',
    other_engine: 'MindTheCheck usa ancora {engine}. Per passare a {chosen}, spegni e riaccendi "Motore esterno".',

    threads: 'Processori',
    threads_hint: 'Su {n} disponibili',
    memory: 'Memoria',
    memory_hint: 'In MB, consigliati {n}',
    applied_live: 'Le modifiche valgono dalla prossima posizione analizzata.',
    applied_later: 'Le modifiche valgono dal prossimo collegamento di MindTheCheck.',
    all_settings: 'Tutte le impostazioni',
    remove_engine: 'Rimuovi motore',

    settings_of: 'Impostazioni di {engine}',
    default_value: 'Predefinito: {value}',
    no_value: 'nessuno',
    restore_defaults: 'Ripristina i valori predefiniti',
    cancel: 'Annulla',
    save: 'Salva',

    remove_title: 'Rimuovere {engine}?',
    remove_text: 'Si perdono anche le sue impostazioni. Il file del motore resta sul computer.',
    remove: 'Rimuovi',

    fen: 'Posizione (FEN)',
    fen_invalid: 'La posizione non è valida.',
    analyze: 'Analizza',
    stop: 'Ferma',
    preparing: 'Avvio il motore…',
    depth: 'Profondità',
    lines: 'Linee',
    back: 'Mossa precedente',
    start_position: 'Posizione iniziale',
    flip: 'Ruota la scacchiera',
    positions: '{n} posizioni',
    wdl: 'Vittoria del Bianco {w}%, patta {d}%, vittoria del Nero {b}%',
    takes_engine: 'MindTheCheck sta usando il motore: analizzando qui si scollega.',
    checkmate: 'Scacco matto',
    draw: 'Patta',
    expand: 'Mostra tutta la linea',
    collapse: 'Mostra meno',

    error_not_uci: 'Il file scelto non è un motore UCI.',
    error_test: 'Non riesco ad avviare il file scelto.',
    error_boot: 'Non riesco ad avviare il motore. Controlla che il file ci sia ancora.',
    error_exited: 'Il motore si è chiuso da solo. Prova a ridurre la memoria o i processori.',
    error_taken: 'MindTheCheck ha ripreso il motore.',
    error_server: 'Il servizio locale si è interrotto. Chiudi e riapri l\'applicazione.',
  },
  en: {
    remove_named: 'Remove {engine}',
    in_use: 'in use',
    threads_short: 'of {n}',
    memory_short: 'MB, {n} recommended',
    white: 'White',
    black: 'Black',
    gauge: 'Evaluation bar',
    error_boot_timeout: 'The engine does not answer. Try less memory or choose another engine.',
    engines: 'Engines',
    add_engine: 'Add engine',
    adding: 'Checking the engine…',
    tab_web: 'With MindTheCheck',
    tab_local: 'Local analysis',
    version: 'Version {version}',
    language: 'Language',
    close: 'Close',

    none_title: 'Add your first engine',
    none_text: 'Choose the file of a chess engine on this computer, for example Stockfish.',

    waiting_title: 'Waiting for MindTheCheck',
    waiting_text: 'In Openings Repertoire open the Other menu and turn on "External Engine".',
    connected: 'Connected to {host}',
    idle: 'Ready: waiting for a position to analyse.',
    analyzing: 'Analysing: {details}',
    starting: 'Analysing',
    depth_n: 'depth {depth}',
    speed: '{speed} positions per second',
    millions: '{n} million',
    thousands: '{n} thousand',
    other_engine: 'MindTheCheck is still using {engine}. To switch to {chosen}, turn "External Engine" off and on again.',

    threads: 'Processors',
    threads_hint: '{n} available',
    memory: 'Memory',
    memory_hint: 'In MB, {n} recommended',
    applied_live: 'Changes apply from the next position analysed.',
    applied_later: 'Changes apply the next time MindTheCheck connects.',
    all_settings: 'All settings',
    remove_engine: 'Remove engine',

    settings_of: '{engine} settings',
    default_value: 'Default: {value}',
    no_value: 'none',
    restore_defaults: 'Restore defaults',
    cancel: 'Cancel',
    save: 'Save',

    remove_title: 'Remove {engine}?',
    remove_text: 'Its settings are lost too. The engine file stays on the computer.',
    remove: 'Remove',

    fen: 'Position (FEN)',
    fen_invalid: 'The position is not valid.',
    analyze: 'Analyse',
    stop: 'Stop',
    preparing: 'Starting the engine…',
    depth: 'Depth',
    lines: 'Lines',
    back: 'Previous move',
    start_position: 'Starting position',
    flip: 'Flip the board',
    positions: '{n} positions',
    wdl: 'White wins {w}%, draw {d}%, Black wins {b}%',
    takes_engine: 'MindTheCheck is using the engine: analysing here disconnects it.',
    checkmate: 'Checkmate',
    draw: 'Draw',
    expand: 'Show the whole line',
    collapse: 'Show less',

    error_not_uci: 'The chosen file is not a UCI engine.',
    error_test: 'The chosen file does not start.',
    error_boot: 'The engine does not start. Check that its file is still there.',
    error_exited: 'The engine closed by itself. Try less memory or fewer processors.',
    error_taken: 'MindTheCheck took the engine back.',
    error_server: 'The local service stopped. Close and open the application again.',
  },
};

export const LANGUAGES = Object.keys(MESSAGES);
export const locale = reactive({ language: 'it' });

export function t(key, params = {}) {
  const message = MESSAGES[locale.language][key] ?? key;
  return message.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
}

export const formatNumber = (n, digits = 0) =>
  new Intl.NumberFormat(locale.language, { maximumFractionDigits: digits }).format(n);

export function formatSpeed(nps) {
  return nps >= 1e6
    ? t('millions', { n: formatNumber(nps / 1e6, 1) })
    : t('thousands', { n: formatNumber(nps / 1e3) });
}
