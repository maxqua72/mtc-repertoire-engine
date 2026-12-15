import { findOption, optionValue, parseInfo } from './uci.js';

/**
 * Analisi di una posizione con il motore, dalla finestra dell'applicazione.
 * Stati: off -> booting -> ready <-> searching.
 *
 * @param send      invia un messaggio al server locale
 * @param onChange  riceve { state, info? , error? } a ogni novita'
 */
export class Analysis {
  /** @param bootLimit  millisecondi oltre i quali un motore che non risponde si lascia */
  constructor(send, onChange, bootLimit = 30000) {
    this.bootLimit = bootLimit;
    this.send = send;
    this.onChange = onChange;
    this.state = 'off';
    this.engine = null;
    this.next = null;
    this.sent = new Map(); // opzioni gia' ricevute dal motore avviato
    this.stopping = false;
  }

  uci(command) {
    this.send({ msgtype: 'uci', ucicmd: command + '\n' });
  }

  setState(state, extra) {
    this.state = state;
    this.onChange({ state, ...extra });
  }

  /** Analizza una posizione; quella in corso si interrompe. */
  start(task) {
    this.next = task;
    if (this.state === 'searching') this.halt();
    else if (this.state === 'ready' && this.engine.path === task.engine.path) this.go();
    else if (this.state === 'ready' || this.state === 'off') this.boot();
    // booting: parte quando il motore e' pronto
  }

  stop() {
    this.next = null;
    if (this.state === 'searching') this.halt();
  }

  halt() {
    if (this.stopping) return; // si aspetta sempre "bestmove"
    this.stopping = true;
    this.uci('stop');
  }

  boot() {
    this.engine = this.next.engine;
    this.sent.clear();
    this.stopping = false;
    this.setState('booting');
    clearTimeout(this.bootTimer);
    this.bootTimer = setTimeout(() => {
      this.next = null;
      this.send({ msgtype: 'setup.release-engine' });
      this.reset({ error: 'boot_timeout' });
    }, this.bootLimit);
    this.bootTimer.unref?.(); // nelle prove con Node non tiene vivo il processo
    this.send({ msgtype: 'setup.boot-engine', engine: this.engine });
  }

  /** Lascia il motore: libera memoria e processori. */
  release() {
    this.next = null;
    if (this.state === 'off') return;
    this.send({ msgtype: 'setup.release-engine' });
    this.reset();
  }

  reset(extra) {
    clearTimeout(this.bootTimer);
    this.sent.clear();
    this.stopping = false;
    this.setState('off', extra);
  }

  syncOptions({ engine, lines }) {
    const wanted = new Map((engine.options ?? []).map((o) => [o.name, o.value]));
    if (findOption(engine.default, 'UCI_ShowWDL')) wanted.set('UCI_ShowWDL', true);
    if (findOption(engine.default, 'MultiPV')) wanted.set('MultiPV', lines);
    for (const name of this.sent.keys()) {
      if (!wanted.has(name)) wanted.set(name, optionValue({ default: engine.default }, name));
    }
    for (const [name, value] of wanted) {
      if (this.sent.get(name) === String(value)) continue;
      this.sent.set(name, String(value));
      this.uci(`setoption name ${name} value ${value}`);
    }
  }

  go() {
    const task = this.next;
    this.next = null;
    this.engine = task.engine;
    this.stopping = false;
    this.syncOptions(task);
    this.uci('position fen ' + task.fen);
    this.uci('go depth ' + task.depth);
    this.setState('searching');
  }

  receive({ msgtype, data }) {
    if (msgtype === 'setup.boot-engine-ack') this.uci('uci');
    else if (msgtype === 'setup.boot-engine-error') {
      this.next = null;
      this.reset({ error: 'boot' });
    } else if (msgtype === 'setup.engine-exited') {
      this.next = null;
      this.reset({ error: data === 'taken' ? 'taken' : 'exited' });
    } else if (msgtype === 'uci.ack' && this.state !== 'off') this.receiveLine(data);
  }

  receiveLine(line) {
    if (line === 'uciok') this.uci('isready');
    else if (line === 'readyok' && this.state === 'booting') this.ready();
    else if (line.startsWith('bestmove') && this.state === 'searching') this.ready();
    else if (this.state === 'searching' && !this.stopping) {
      const info = parseInfo(line);
      if (info) this.onChange({ state: this.state, info });
    }
  }

  ready() {
    clearTimeout(this.bootTimer);
    this.stopping = false;
    this.state = 'ready';
    if (!this.next) this.setState('ready');
    else if (this.next.engine.path === this.engine.path) this.go();
    else this.boot();
  }
}
