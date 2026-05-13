// main.js — UI 層。ルール判定や評価関数はここに書かない。

import {
  BLACK, WHITE, EMPTY, SIZE,
  createInitialBoard, applyMove, getLegalMoves,
  countStones, isGameOver, getWinner, opponent,
} from './game.js';
import { chooseMove, DIFFICULTY } from './ai.js';

const boardEl = document.getElementById('board');
const scoreBlackEl = document.getElementById('score-black');
const scoreWhiteEl = document.getElementById('score-white');
const turnIndicatorEl = document.getElementById('turn-indicator');
const messageEl = document.getElementById('message');
const resetButton = document.getElementById('reset-button');
const cpuOptionsFieldset = document.getElementById('cpu-options');
const colorOptionsFieldset = document.getElementById('color-options');

const state = {
  board: createInitialBoard(),
  turn: BLACK,
  mode: 'cpu',            // 'cpu' | 'human'
  difficulty: DIFFICULTY.MIDDLE,
  playerColor: BLACK,     // CPU 戦時、人間の色
  aiThinking: false,
  gameOver: false,
};

// ---- 初期化 ----
function buildBoardCells() {
  boardEl.innerHTML = '';
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.setAttribute('role', 'gridcell');
      cell.addEventListener('click', onCellClick);
      boardEl.appendChild(cell);
    }
  }
}

function render() {
  const legalMoves = state.gameOver ? [] : getLegalMoves(state.board, state.turn);
  const legalSet = new Set(legalMoves.map(([x, y]) => `${x},${y}`));
  const humanCanClick = !state.aiThinking && !state.gameOver && isHumanTurn();

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = boardEl.children[y * SIZE + x];
      cell.innerHTML = '';
      cell.classList.remove('legal');
      const v = state.board[y][x];
      if (v === BLACK || v === WHITE) {
        const disc = document.createElement('div');
        disc.className = 'disc ' + (v === BLACK ? 'disc-black' : 'disc-white');
        cell.appendChild(disc);
      } else if (humanCanClick && legalSet.has(`${x},${y}`)) {
        cell.classList.add('legal');
      }
    }
  }

  const { black, white } = countStones(state.board);
  scoreBlackEl.textContent = String(black);
  scoreWhiteEl.textContent = String(white);

  if (state.gameOver) {
    turnIndicatorEl.textContent = '対局終了';
  } else {
    turnIndicatorEl.textContent = (state.turn === BLACK ? '黒' : '白') + 'の番';
  }
}

function isHumanTurn() {
  if (state.mode === 'human') return true;
  return state.turn === state.playerColor;
}

// ---- ユーザー操作 ----
function onCellClick(e) {
  if (state.aiThinking || state.gameOver) return;
  if (!isHumanTurn()) return;
  const x = Number(e.currentTarget.dataset.x);
  const y = Number(e.currentTarget.dataset.y);
  const next = applyMove(state.board, x, y, state.turn);
  if (!next) return; // 非合法手
  commitMove(next);
}

function commitMove(nextBoard) {
  state.board = nextBoard;
  state.turn = opponent(state.turn);
  setMessage('');
  advanceTurn();
}

// 現在の手番に合法手が無ければパス、両者無ければ終了。
function advanceTurn() {
  if (isGameOver(state.board)) {
    finishGame();
    return;
  }
  const moves = getLegalMoves(state.board, state.turn);
  if (moves.length === 0) {
    const passingColor = state.turn === BLACK ? '黒' : '白';
    setMessage(`${passingColor}は打てる場所がないためパス`);
    state.turn = opponent(state.turn);
    render();
    // 連続でパスする可能性は isGameOver で既に弾いているので、ここで AI 起動判定だけする。
    scheduleAITurn();
    return;
  }
  render();
  scheduleAITurn();
}

function scheduleAITurn() {
  if (state.gameOver) return;
  if (state.mode !== 'cpu') return;
  if (state.turn === state.playerColor) return;
  state.aiThinking = true;
  render();
  // setTimeout で UI を更新させてから計算。博士は重いので少し待たせる。
  const delay = state.difficulty === DIFFICULTY.DOCTOR ? 60 : 250;
  setTimeout(() => {
    const move = chooseMove(state.board, state.turn, state.difficulty);
    state.aiThinking = false;
    if (!move) {
      // 念のため。advanceTurn が処理する。
      advanceTurn();
      return;
    }
    const [x, y] = move;
    const next = applyMove(state.board, x, y, state.turn);
    if (!next) {
      advanceTurn();
      return;
    }
    commitMove(next);
  }, delay);
}

function finishGame() {
  state.gameOver = true;
  const winner = getWinner(state.board);
  const { black, white } = countStones(state.board);
  let text;
  if (winner === EMPTY) text = `引き分け (黒${black} 対 白${white})`;
  else if (winner === BLACK) text = `黒の勝ち (${black} 対 ${white})`;
  else text = `白の勝ち (${white} 対 ${black})`;
  setMessage(text, true);
  render();
}

function setMessage(text, isResult = false) {
  messageEl.textContent = text;
  messageEl.classList.toggle('result', isResult);
}

// ---- 設定UI ----
function readControls() {
  const mode = document.querySelector('input[name="mode"]:checked').value;
  const difficulty = document.querySelector('input[name="difficulty"]:checked').value;
  const playerColor = document.querySelector('input[name="player-color"]:checked').value;
  state.mode = mode;
  state.difficulty = difficulty;
  state.playerColor = playerColor === 'black' ? BLACK : WHITE;
  updateControlAvailability();
}

function updateControlAvailability() {
  const cpu = state.mode === 'cpu';
  cpuOptionsFieldset.classList.toggle('disabled', !cpu);
  colorOptionsFieldset.classList.toggle('disabled', !cpu);
}

function startNewGame() {
  readControls();
  state.board = createInitialBoard();
  state.turn = BLACK;
  state.aiThinking = false;
  state.gameOver = false;
  setMessage('');
  render();
  scheduleAITurn(); // 人間が白を選んだ場合、最初のターンはAI(黒)
}

// ---- 配線 ----
function bindControls() {
  resetButton.addEventListener('click', startNewGame);
  for (const input of document.querySelectorAll('input[name="mode"]')) {
    input.addEventListener('change', () => {
      readControls();
    });
  }
  // 難易度・色変更は次の対局から反映されるため、即時にゲーム再開はしない。
  for (const input of document.querySelectorAll('input[name="difficulty"], input[name="player-color"]')) {
    input.addEventListener('change', readControls);
  }
}

buildBoardCells();
bindControls();
readControls();
render();
