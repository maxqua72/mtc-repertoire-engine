import { Chess } from 'chess.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function isValidFen(fen) {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

export const turnOf = (fen) => (fen.split(' ')[1] === 'b' ? 'black' : 'white');

// Alcuni motori scrivono l'arrocco come "il re prende la torre"
const CASTLING = { e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' };

export function playUci(chess, uci) {
  const move = (u) => chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  try {
    return move(uci);
  } catch {
    if (!CASTLING[uci]) throw new Error('Illegal move ' + uci);
    return move(CASTLING[uci]);
  }
}

/** Mosse di una variante: numero da mostrare, notazione, posizione raggiunta. */
export function describeLine(fen, moves) {
  const list = [];
  let chess;
  try {
    chess = new Chess(fen);
    for (const uci of moves) {
      const [, turn, , , , number] = chess.fen().split(' ');
      const move = playUci(chess, uci);
      const label = turn === 'w' ? `${number}.` : list.length ? '' : `${number}...`;
      list.push({ label, san: move.san, fen: chess.fen(), from: move.from, to: move.to });
    }
  } catch {
    // una mossa non valida chiude la variante
  }
  return list;
}

/** Valutazione dal punto di vista del Bianco, come nell'app web. */
export function formatScore({ cp, mate }, turn) {
  const sign = turn === 'white' ? 1 : -1;
  if (mate !== undefined) return '#' + mate * sign;
  const pawns = Math.max(Math.min(Math.round((cp * sign) / 10) / 10, 99), -99) || 0;
  return (pawns > 0 ? '+' : '') + pawns.toFixed(1);
}

// Formula di Lichess: https://github.com/lichess-org/lila/pull/11148
export function winningChances({ cp, mate }) {
  const value = mate === undefined
    ? Math.min(Math.max(-1000, cp), 1000)
    : (21 - Math.min(10, Math.abs(mate))) * 100 * Math.sign(mate);
  return 2 / (1 + Math.exp(-0.00368208 * value)) - 1;
}

/** Vantaggio del Bianco tra -1 e 1, per la barra accanto alla scacchiera. */
export const whiteChances = (line, turn) => winningChances(line) * (turn === 'white' ? 1 : -1);

/** Frecce delle mosse quasi equivalenti alla migliore: piu' sottili se peggiori. */
export function arrowsFor(lines) {
  const best = lines[0];
  if (!best) return [];
  return lines.flatMap((line) => {
    const loss = (winningChances(best) - winningChances(line)) / 2;
    if (loss < 0 || loss >= 0.2) return [];
    return [{
      orig: line.moves[0].slice(0, 2),
      dest: line.moves[0].slice(2, 4),
      brush: line === best ? 'paleGreen' : 'paleGrey',
      modifiers: { lineWidth: Math.round(12 - loss * 50) },
    }];
  });
}

export function legalDests(fen) {
  const dests = new Map();
  for (const move of new Chess(fen).moves({ verbose: true })) {
    dests.set(move.from, [...(dests.get(move.from) ?? []), move.to]);
  }
  return dests;
}

/** Posizione finita: 'checkmate', 'draw' oppure null. */
export function ending(fen) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return 'checkmate';
  return chess.isStalemate() || chess.isInsufficientMaterial() ? 'draw' : null;
}
