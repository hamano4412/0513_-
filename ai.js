// ai.js — 4段階の難易度の AI（純粋関数）
// 小学生  : 完全ランダム
// 中学生  : 1手読みの貪欲法（最も多く取れる手）。ただし角があれば必ず取る、X打ちは避ける。
// 高校生  : ミニマックス + αβ枝刈り 深さ4、位置重み付けによる評価。
// 博士    : αβ枝刈り 深さ6（終盤は完全読み）、位置重み+モビリティ+確定石+角周りペナルティ。

import {
  BLACK, WHITE, EMPTY, SIZE,
  applyMove, getLegalMoves, countStones, isGameOver, opponent,
} from './game.js';

export const DIFFICULTY = {
  ELEMENTARY: 'elementary', // 小学生
  MIDDLE:     'middle',     // 中学生
  HIGH:       'high',       // 高校生
  DOCTOR:     'doctor',     // 博士
};

// 位置の重み付けテーブル。角=最大、角周り(X打ち/C打ち)=ペナルティ。
const POSITION_WEIGHTS = [
  [120, -20,  20,   5,   5,  20, -20, 120],
  [-20, -40,  -5,  -5,  -5,  -5, -40, -20],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [-20, -40,  -5,  -5,  -5,  -5, -40, -20],
  [120, -20,  20,   5,   5,  20, -20, 120],
];

const CORNERS = [[0, 0], [0, 7], [7, 0], [7, 7]];

function chooseRandom(moves) {
  return moves[Math.floor(Math.random() * moves.length)];
}

// ---- 小学生: 完全ランダム ----
function pickElementary(board, color) {
  const moves = getLegalMoves(board, color);
  return chooseRandom(moves);
}

// ---- 中学生: 1手読み貪欲法 + 角優先 ----
function pickMiddle(board, color) {
  const moves = getLegalMoves(board, color);
  // 角があれば必ず取る
  const cornerMove = moves.find(([x, y]) => CORNERS.some(([cx, cy]) => cx === x && cy === y));
  if (cornerMove) return cornerMove;

  // X打ち（角の斜め内側）は避ける。ただし他に選択肢が無ければ仕方なく打つ。
  const xSquares = [[1, 1], [1, 6], [6, 1], [6, 6]];
  const safeMoves = moves.filter(([x, y]) => !xSquares.some(([sx, sy]) => sx === x && sy === y));
  const candidates = safeMoves.length > 0 ? safeMoves : moves;

  // 取れる枚数が最大の手を選ぶ。同点ならランダム。
  let best = -Infinity;
  let bests = [];
  for (const [x, y] of candidates) {
    const next = applyMove(board, x, y, color);
    const { black, white } = countStones(next);
    const myStones = color === BLACK ? black : white;
    if (myStones > best) {
      best = myStones;
      bests = [[x, y]];
    } else if (myStones === best) {
      bests.push([x, y]);
    }
  }
  return chooseRandom(bests);
}

// ---- 高校生 / 博士共通: 評価関数 ----
function evaluatePositional(board, color) {
  let score = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (board[y][x] === color) score += POSITION_WEIGHTS[y][x];
      else if (board[y][x] === opponent(color)) score -= POSITION_WEIGHTS[y][x];
    }
  }
  return score;
}

function evaluateMobility(board, color) {
  const my = getLegalMoves(board, color).length;
  const opp = getLegalMoves(board, opponent(color)).length;
  if (my + opp === 0) return 0;
  return (100 * (my - opp)) / (my + opp);
}

function evaluateCornerStability(board, color) {
  let score = 0;
  for (const [cx, cy] of CORNERS) {
    if (board[cy][cx] === color) score += 25;
    else if (board[cy][cx] === opponent(color)) score -= 25;
  }
  return score;
}

function evaluateFinal(board, color) {
  const { black, white } = countStones(board);
  const my = color === BLACK ? black : white;
  const opp = color === BLACK ? white : black;
  if (my > opp) return 100000 + (my - opp);
  if (my < opp) return -100000 - (opp - my);
  return 0;
}

// 高校生用: 位置重みのみ
function evaluateHigh(board, color) {
  if (isGameOver(board)) return evaluateFinal(board, color);
  return evaluatePositional(board, color);
}

// 博士用: 位置重み + モビリティ + 角の固定化
function evaluateDoctor(board, color) {
  if (isGameOver(board)) return evaluateFinal(board, color);
  const empty = countEmpty(board);
  // 終盤に近づくにつれて石数の重みを上げ、序中盤はモビリティと位置を重視。
  const positional = evaluatePositional(board, color);
  const mobility = evaluateMobility(board, color);
  const corner = evaluateCornerStability(board, color) * 10;
  if (empty <= 16) {
    const { black, white } = countStones(board);
    const my = color === BLACK ? black : white;
    const opp = color === BLACK ? white : black;
    const discDiff = (my - opp) * 4;
    return positional + corner + mobility * 2 + discDiff;
  }
  return positional + corner + mobility * 5;
}

function countEmpty(board) {
  let n = 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (board[y][x] === EMPTY) n++;
  return n;
}

// ---- αβ ミニマックス ----
// rootColor の視点で最大化する。
function alphabeta(board, depth, alpha, beta, turn, rootColor, evalFn) {
  if (depth === 0 || isGameOver(board)) {
    return { score: evalFn(board, rootColor), move: null };
  }
  const moves = getLegalMoves(board, turn);
  if (moves.length === 0) {
    // パス。相手番に渡す。
    const result = alphabeta(board, depth - 1, alpha, beta, opponent(turn), rootColor, evalFn);
    return { score: result.score, move: null };
  }

  // 着手順序: 角を最優先、その後は位置重みで降順ソート。αβの枝刈り効率を上げる。
  moves.sort((a, b) => {
    const aw = POSITION_WEIGHTS[a[1]][a[0]];
    const bw = POSITION_WEIGHTS[b[1]][b[0]];
    return bw - aw;
  });

  let bestMove = moves[0];
  if (turn === rootColor) {
    let value = -Infinity;
    for (const [x, y] of moves) {
      const next = applyMove(board, x, y, turn);
      const result = alphabeta(next, depth - 1, alpha, beta, opponent(turn), rootColor, evalFn);
      if (result.score > value) {
        value = result.score;
        bestMove = [x, y];
      }
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return { score: value, move: bestMove };
  } else {
    let value = Infinity;
    for (const [x, y] of moves) {
      const next = applyMove(board, x, y, turn);
      const result = alphabeta(next, depth - 1, alpha, beta, opponent(turn), rootColor, evalFn);
      if (result.score < value) {
        value = result.score;
        bestMove = [x, y];
      }
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return { score: value, move: bestMove };
  }
}

function pickHigh(board, color) {
  const result = alphabeta(board, 4, -Infinity, Infinity, color, color, evaluateHigh);
  return result.move ?? chooseRandom(getLegalMoves(board, color));
}

function pickDoctor(board, color) {
  const empty = countEmpty(board);
  // 残り11マス以下は完全読み（勝敗評価）。それ以外は深さ6で評価関数を使う。
  if (empty <= 11) {
    const result = alphabeta(board, empty, -Infinity, Infinity, color, color, evaluateFinal);
    return result.move ?? chooseRandom(getLegalMoves(board, color));
  }
  const result = alphabeta(board, 6, -Infinity, Infinity, color, color, evaluateDoctor);
  return result.move ?? chooseRandom(getLegalMoves(board, color));
}

// ---- エントリポイント ----
export function chooseMove(board, color, difficulty) {
  const moves = getLegalMoves(board, color);
  if (moves.length === 0) return null;
  switch (difficulty) {
    case DIFFICULTY.ELEMENTARY: return pickElementary(board, color);
    case DIFFICULTY.MIDDLE:     return pickMiddle(board, color);
    case DIFFICULTY.HIGH:       return pickHigh(board, color);
    case DIFFICULTY.DOCTOR:     return pickDoctor(board, color);
    default:                    return pickElementary(board, color);
  }
}
