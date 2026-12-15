// Disegna le icone dell'applicazione: ingranaggio (fermo e in rotazione) e
// pallino "collegato". Si esegue con: npx electron scripts/make-icons.cjs
// Scrive assets/icon.ico, assets/icon.png e src/main/icons.js.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const GEAR = '#6c757d'; // grigio dei pulsanti dell'app
const GREEN = '#228B22'; // forestgreen, verde della valutazione
const TEETH = 8;
const FRAMES = 9; // un dente ogni 45 gradi: 9 passi da 5 gradi fanno un giro completo

const draw = String.raw`
(function () {
  function gear(size, angle, color) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const m = size / 2, R = size * 0.48, r = size * 0.37, hole = size * 0.15, n = ${TEETH};
    g.translate(m, m);
    g.rotate(angle);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, p = Math.PI * 2 / n;
      const pts = [[r, a - p * 0.30], [R, a - p * 0.19], [R, a + p * 0.19], [r, a + p * 0.30]];
      for (const [rad, ang] of pts) g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      g.arc(0, 0, r, a + p * 0.30, a + p * 0.70);
    }
    g.closePath();
    g.moveTo(hole, 0);
    g.arc(0, 0, hole, 0, Math.PI * 2, true);
    g.fillStyle = color;
    g.fill('evenodd');
    return c.toDataURL('image/png');
  }
  function dot(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.beginPath();
    g.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.beginPath();
    g.arc(size / 2, size / 2, size * 0.34, 0, Math.PI * 2);
    g.fillStyle = '${GREEN}';
    g.fill();
    return c.toDataURL('image/png');
  }
  const step = (Math.PI * 2 / ${TEETH}) / ${FRAMES};
  return {
    app: [16, 24, 32, 48, 64, 128, 256].map((s) => gear(s, 0, '${GEAR}')),
    frames: Array.from({ length: ${FRAMES} }, (_, i) => [32, 64].map((s) => gear(s, i * step, '${GEAR}'))),
    dot: [16, 32].map(dot),
  };
})()`;

const png = (url) => Buffer.from(url.split(',')[1], 'base64');

/** File .ico con le immagini PNG dentro, come accetta Windows da Vista in poi. */
function ico(images) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const head = Buffer.alloc(6 + images.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach((data, i) => {
    const e = 6 + i * 16, s = sizes[i];
    head[e] = s % 256; head[e + 1] = s % 256;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  const out = await win.webContents.executeJavaScript(draw);
  const root = path.join(__dirname, '..');
  const images = out.app.map(png);
  fs.writeFileSync(path.join(root, 'assets/icon.ico'), ico(images));
  fs.writeFileSync(path.join(root, 'assets/icon.png'), images.at(-1));
  fs.writeFileSync(path.join(root, 'src/main/icons.js'),
    '// File generato da scripts/make-icons.cjs: non modificarlo a mano.\n' +
    `export const GEAR_FRAMES = ${JSON.stringify(out.frames, null, 0)};\n` +
    `export const DOT = ${JSON.stringify(out.dot)};\n`);
  app.quit();
});
