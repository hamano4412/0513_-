// game.js — オセロのルール（純粋関数のみ）
// DOM には触れない。盤面はその場で書き換えず、新しい配列を返す。

export const BLACK = 1;
export const WHITE = -1;
export const EMPTY = 0;
export const SIZE = 8;

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

export function createInitialBoard() {
  const board = Array.from({ length: SIZE }, () => new Array(SIZE).fill(EMPTY));
  const m = SIZE / 2;
  board[m - 1][m - 1] = WHITE;
  board[m][m] = WHITE;
  board[m - 1][m] = BLACK;
  board[m][m - 1] = BLACK;
  return board;
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function opponent(color) {
  return -color;
}

function inBounds(x, y) {
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE;
}

// (x, y) に color を置いたとき反転する石のリストを返す。置けない場合は空配列。
export function getFlips(board, x, y, color) {
  if (!inBounds(x, y) || board[y][x] !== EMPTY) return [];
  const flips = [];
  const opp = opponent(color);
  for (const [dx, dy] of DIRECTIONS) {
    const line = [];
    let nx = x + dx;
    let ny = y + dy;
    while (inBounds(nx, ny) && board[ny][nx] === opp) {
      line.push([nx, ny]);
      nx += dx;
      ny += dy;
    }
    if (line.length > 0 && inBounds(nx, ny) && board[ny][nx] === color) {
      flips.push(...line);
    }
  }
  return flips;
}

export function isLegalMove(board, x, y, color) {
  return getFlips(board, x, y, color).length > 0;
}

export function getLegalMoves(board, color) {
  const moves = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (board[y][x] !== EMPTY) continue;
      if (getFlips(board, x, y, color).length > 0) {
        moves.push([x, y]);
      }
    }
  }
  return moves;
}

// 着手を適用した新しい盤面を返す。合法でなければ null。
export function applyMove(board, x, y, color) {
  const flips = getFlips(board, x, y, color);
  if (flips.length === 0) return null;
  const next = cloneBoard(board);
  next[y][x] = color;
  for (const [fx, fy] of flips) next[fy][fx] = color;
  return next;
}

export function countStones(board) {
  let black = 0;
  let white = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (board[y][x] === BLACK) black++;
      else if (board[y][x] === WHITE) white++;
    }
  }
  return { black, white };
}

// 両者とも合法手が無ければゲーム終了。
export function isGameOver(board) {
  return getLegalMoves(board, BLACK).length === 0 && getLegalMoves(board, WHITE).length === 0;
}

export function getWinner(board) {
  const { black, white } = countStones(board);
  if (black > white) return BLACK;
  if (white > black) return WHITE;
  return EMPTY; // 引き分け
}
