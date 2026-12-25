/**
 * Collegamento tra la finestra e il server locale. Se cade (per esempio quando il computer si sospende)
 * si ristabilisce da solo: il server continua a lavorare per MindTheCheck, e la finestra deve saperlo.
 */
const DELAYS = [0, 250, 500, 1000, 2000]; // attese prima di riprovare; poi sempre l'ultima
export const PATIENCE = 4000; // solo dopo questo tempo senza risposta si avvisa l'utente

const OPEN = 1;
const CONNECTING = 0;

export class Link {
  /**
   * @param url  indirizzo del server
   * @param onMessage  messaggio ricevuto
   * @param onDown  collegamento caduto
   * @param onSilent  il server non risponde da PATIENCE millisecondi
   * @param onUp  collegamento stabilito, la prima volta o di nuovo
   */
  constructor(url, { onMessage, onDown, onSilent, onUp }, Socket = WebSocket) {
    Object.assign(this, { url, onMessage, onDown, onSilent, onUp, Socket });
    this.tries = 0;
    this.connect();
  }

  connect() {
    clearTimeout(this.retry);
    this.silence ??= setTimeout(() => this.onSilent(), PATIENCE);
    const socket = this.socket = new this.Socket(this.url);
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket) return;
      if (!this.up) this.established();
      this.onMessage(JSON.parse(data));
    };
    socket.onclose = () => {
      if (socket !== this.socket) return;
      if (this.up) {
        this.up = false;
        this.onDown();
      }
      this.silence ??= setTimeout(() => this.onSilent(), PATIENCE);
      this.retry = setTimeout(() => this.connect(), DELAYS[Math.min(this.tries++, DELAYS.length - 1)]);
    };
  }

  // Il server saluta appena accetta: aperto non basta, potrebbe chiudere subito e si riproverebbe senza pause
  established() {
    clearTimeout(this.silence);
    this.silence = undefined;
    this.tries = 0;
    this.up = true;
    this.onUp();
  }

  /** La finestra torna in primo piano: se il collegamento manca si riprova subito */
  check() {
    if (this.socket.readyState !== OPEN && this.socket.readyState !== CONNECTING) this.connect();
  }

  send(message) {
    if (this.socket.readyState === OPEN) this.socket.send(JSON.stringify(message));
  }
}
