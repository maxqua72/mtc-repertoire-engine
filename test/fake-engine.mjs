// Finto motore UCI: ripete i comandi ricevuti come "info string got ..."
import readline from 'node:readline';
const say = (s) => process.stdout.write(s + '\n');
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (line === 'quit') process.exit(0);
  if (line === 'uci') {
    say('id name Fake 1.0');
    say('option name Threads type spin default 1 min 1 max 8');
    say('option name Debug Log File type string default <empty>');
    // riga spezzata in due scritture
    process.stdout.write('uci');
    setTimeout(() => say('ok'), 30);
    return;
  }
  say('info string got ' + line);
  if (line.startsWith('go')) say('info depth 12 multipv 1 score cp 30 nodes 9000 nps 4100000 pv e2e4');
  if (line === 'stop') say('bestmove e2e4');
}).on('close', () => process.exit(0));
