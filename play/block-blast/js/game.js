'use strict';

class BlockBlast {
  constructor() {
    // ── Constants ───────────────────────────────────────────────────────
    this.ROWS = 8;
    this.COLS = 8;

    // ── State ───────────────────────────────────────────────────────────
    /** 8×8 grid: null or color-string */
    this.board = null;
    this.score = 0;
    this.bestScore = 0;
    /** Array of 3 piece objects (or null for empty slots) */
    this.pieces = [];
    /** Current drag operation state */
    this.drag = null;
    /** Whether a line-clear animation is running */
    this.clearing = false;

    // ── DOM refs ────────────────────────────────────────────────────────
    this.boardEl     = document.getElementById('board');
    this.scoreEl     = document.getElementById('score');
    this.bestEl      = document.getElementById('best');
    this.overlayEl   = document.getElementById('overlay');
    this.overScoreEl = document.getElementById('overlay-score');
    this.ghostEl     = document.getElementById('drag-ghost');
    this.scorePopEl  = document.getElementById('score-pop');
    this.slotEls     = [0, 1, 2].map(i => document.getElementById(`slot-${i}`));

    // ── Pointer event handlers (stored for removal) ──────────────────
    this._onMove = this._onPointerMove.bind(this);
    this._onUp   = this._onPointerUp.bind(this);

    document.getElementById('play-again')
      .addEventListener('click', () => this.init());

    this.init();
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Initialization
  // ════════════════════════════════════════════════════════════════════════
  init() {
    this.board   = Array.from({ length: 8 }, () => Array(8).fill(null));
    this.score   = 0;
    this.clearing = false;
    this.drag    = null;

    this.bestScore = parseInt(localStorage.getItem('bb_best') || '0', 10);

    this.overlayEl.classList.add('hidden');
    this.ghostEl.classList.add('hidden');
    this.scorePopEl.classList.add('hidden');

    this._renderBoard();
    this._updateScoreDisplay();
    this._spawnPieces();
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Board Rendering
  // ════════════════════════════════════════════════════════════════════════
  _renderBoard() {
    this.boardEl.innerHTML = '';
    this.cellEls = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const el = document.createElement('div');
        el.className = 'cell';
        el.dataset.r = r;
        el.dataset.c = c;
        this._applyCell(el, this.board[r][c]);
        this.cellEls.push(el);
        this.boardEl.appendChild(el);
      }
    }
  }

  _cellEl(r, c) {
    return this.cellEls[r * 8 + c];
  }

  /** Apply fill color (or clear) to a board cell element. */
  _applyCell(el, color) {
    if (color) {
      el.classList.add('filled');
      el.style.background  = color;
      el.style.boxShadow   = `inset 0 3px 0 rgba(255,255,255,0.22), inset 0 -3px 0 rgba(0,0,0,0.28)`;
    } else {
      el.classList.remove('filled');
      el.style.background = '';
      el.style.boxShadow  = '';
    }
  }

  _syncCell(r, c) {
    this._applyCell(this._cellEl(r, c), this.board[r][c]);
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Piece Tray
  // ════════════════════════════════════════════════════════════════════════
  _spawnPieces() {
    const usedColors = [];
    this.pieces = [0, 1, 2].map(() => {
      const p = randomPiece(usedColors);
      usedColors.push(p.colorIdx);
      return p;
    });
    this._renderTray();
    this._checkGameOver();
  }

  _renderTray() {
    this.pieces.forEach((piece, i) => {
      const slot = this.slotEls[i];
      slot.innerHTML = '';
      slot.onpointerdown = null;

      if (!piece || piece.placed) {
        slot.classList.add('placed');
        slot.classList.remove('dragging');
        return;
      }

      slot.classList.remove('placed', 'dragging');
      slot.appendChild(this._buildPreview(piece, this._previewCellSize(piece)));
      slot.onpointerdown = (e) => this._onPiecePointerDown(e, i);
    });
  }

  /** Choose a small cell-size so the preview fits within ~90×90 px. */
  _previewCellSize(piece) {
    const rows = Math.max(...piece.shape.cells.map(([r]) => r)) + 1;
    const cols = Math.max(...piece.shape.cells.map(([, c]) => c)) + 1;
    const gap  = 2;
    const maxW = 88, maxH = 88;
    const byW = Math.floor((maxW - (cols - 1) * gap) / cols);
    const byH = Math.floor((maxH - (rows - 1) * gap) / rows);
    return Math.min(22, byW, byH);
  }

  /** Build a DOM grid representing the piece at the given cell size. */
  _buildPreview(piece, cellSz) {
    const { cells } = piece.shape;
    const rows = Math.max(...cells.map(([r]) => r)) + 1;
    const cols = Math.max(...cells.map(([, c]) => c)) + 1;

    const wrap = document.createElement('div');
    wrap.className = 'piece-preview';
    wrap.style.gridTemplateColumns = `repeat(${cols}, ${cellSz}px)`;
    wrap.style.gridTemplateRows    = `repeat(${rows}, ${cellSz}px)`;

    const filled = new Set(cells.map(([r, c]) => r * 10 + c));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const el = document.createElement('div');
        el.className = 'preview-cell';
        el.style.width  = cellSz + 'px';
        el.style.height = cellSz + 'px';
        if (filled.has(r * 10 + c)) {
          el.style.background = piece.color.main;
          el.style.boxShadow  = `inset 0 2px 0 ${piece.color.light}, inset 0 -2px 0 ${piece.color.dark}`;
        } else {
          el.classList.add('empty');
        }
        wrap.appendChild(el);
      }
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Drag & Drop
  // ════════════════════════════════════════════════════════════════════════
  _onPiecePointerDown(e, idx) {
    if (this.drag) return; // already dragging
    e.preventDefault();

    const piece = this.pieces[idx];
    if (!piece || piece.placed) return;

    // Measure board cell size from the actual rendered cell
    const c0   = this.cellEls[0].getBoundingClientRect();
    const c1   = this.cellEls[1].getBoundingClientRect();
    const cSz  = c0.width;
    const cGap = Math.max(0, Math.round(c1.left - c0.right));

    // Build ghost at board cell size
    this._buildGhost(piece, cSz, cGap);

    const { cells } = piece.shape;
    const pRows = Math.max(...cells.map(([r]) => r)) + 1;
    const pCols = Math.max(...cells.map(([, c]) => c)) + 1;
    const ghostW = pCols * cSz + (pCols - 1) * cGap;
    const ghostH = pRows * cSz + (pRows - 1) * cGap;

    this.drag = {
      idx,
      piece,
      cellSz:  cSz,
      cellGap: cGap,
      // center the ghost on the pointer
      offX: ghostW / 2,
      offY: ghostH / 2,
      row: -1,
      col: -1,
      valid: false,
    };

    this.slotEls[idx].classList.add('dragging');
    this.ghostEl.classList.remove('hidden');

    document.addEventListener('pointermove', this._onMove);
    document.addEventListener('pointerup',   this._onUp);

    this._moveGhost(e.clientX, e.clientY);
  }

  _buildGhost(piece, cSz, cGap) {
    const { cells } = piece.shape;
    const rows = Math.max(...cells.map(([r]) => r)) + 1;
    const cols = Math.max(...cells.map(([, c]) => c)) + 1;

    this.ghostEl.innerHTML = '';
    this.ghostEl.style.gridTemplateColumns = `repeat(${cols}, ${cSz}px)`;
    this.ghostEl.style.gridTemplateRows    = `repeat(${rows}, ${cSz}px)`;
    this.ghostEl.style.gap = cGap + 'px';

    const filled = new Set(cells.map(([r, c]) => r * 10 + c));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const el = document.createElement('div');
        el.className = 'ghost-cell';
        el.style.width  = cSz + 'px';
        el.style.height = cSz + 'px';
        if (filled.has(r * 10 + c)) {
          el.style.background = piece.color.main;
          el.style.boxShadow  = `inset 0 3px 0 ${piece.color.light}, inset 0 -3px 0 ${piece.color.dark}`;
        } else {
          el.classList.add('empty');
        }
        this.ghostEl.appendChild(el);
      }
    }
  }

  _onPointerMove(e) {
    if (!this.drag) return;
    this._moveGhost(e.clientX, e.clientY);
  }

  _moveGhost(px, py) {
    const { drag } = this;
    const left = px - drag.offX;
    const top  = py - drag.offY;

    this.ghostEl.style.left = left + 'px';
    this.ghostEl.style.top  = top  + 'px';

    // Determine which board cell the ghost's [0,0] corner maps to
    const bRect    = this.boardEl.getBoundingClientRect();
    const bPadding = parseFloat(getComputedStyle(this.boardEl).paddingLeft) || 8;
    const step     = drag.cellSz + drag.cellGap;

    const relX = left - bRect.left - bPadding;
    const relY = top  - bRect.top  - bPadding;
    const col  = Math.round(relX / step);
    const row  = Math.round(relY / step);

    this._clearPreview();

    const overBoard = (px >= bRect.left && px <= bRect.right &&
                       py >= bRect.top  && py <= bRect.bottom);

    if (overBoard) {
      const valid = this._canPlace(drag.piece.shape.cells, row, col);
      drag.row   = row;
      drag.col   = col;
      drag.valid = valid;
      this._showPreview(drag.piece.shape.cells, row, col, valid, drag.piece.color.main);
    } else {
      drag.row   = -1;
      drag.col   = -1;
      drag.valid = false;
    }
  }

  _showPreview(cells, row, col, valid, color) {
    cells.forEach(([dr, dc]) => {
      const r = row + dr, c = col + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const el = this._cellEl(r, c);
        if (valid) {
          el.classList.add('preview-valid');
          el.style.background = color;
          el.style.boxShadow  = `inset 0 3px 0 rgba(255,255,255,0.22), inset 0 -3px 0 rgba(0,0,0,0.28)`;
        } else {
          el.classList.add('preview-invalid');
        }
      }
    });
  }

  _clearPreview() {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const el = this._cellEl(r, c);
        el.classList.remove('preview-valid', 'preview-invalid');
        el.style.opacity = '';
        this._applyCell(el, this.board[r][c]);
      }
    }
  }

  _onPointerUp(e) {
    document.removeEventListener('pointermove', this._onMove);
    document.removeEventListener('pointerup',   this._onUp);

    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;

    this.ghostEl.classList.add('hidden');
    this._clearPreview();

    const slot = this.slotEls[drag.idx];
    slot.classList.remove('dragging');

    if (drag.valid && drag.row >= 0 && !this.clearing) {
      this._placePiece(drag.idx, drag.row, drag.col);
    } else {
      // Return piece to tray – restore its drag handler
      slot.onpointerdown = (ev) => this._onPiecePointerDown(ev, drag.idx);
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Game Logic
  // ════════════════════════════════════════════════════════════════════════
  _canPlace(cells, row, col) {
    return cells.every(([dr, dc]) => {
      const r = row + dr, c = col + dc;
      return r >= 0 && r < 8 && c >= 0 && c < 8 && this.board[r][c] === null;
    });
  }

  _placePiece(idx, row, col) {
    const piece = this.pieces[idx];
    const color = piece.color.main;

    // Stamp onto board
    piece.shape.cells.forEach(([dr, dc]) => {
      const r = row + dr, c = col + dc;
      this.board[r][c] = color;
      const el = this._cellEl(r, c);
      this._applyCell(el, color);
      // "pop in" animation
      el.classList.remove('just-placed');
      void el.offsetWidth; // force reflow
      el.classList.add('just-placed');
    });

    this._addScore(piece.shape.cells.length); if(typeof SFX!=='undefined')SFX.bump();

    // Mark slot as used
    piece.placed = true;
    const slot = this.slotEls[idx];
    slot.innerHTML = '';
    slot.onpointerdown = null;
    slot.classList.add('placed');

    // Line clearing (updates board state immediately)
    const cleared = this._clearLines();

    // Score pop
    if (cleared > 0) {
      const boardRect = this.boardEl.getBoundingClientRect();
      this._showScorePop(
        boardRect.left + boardRect.width / 2,
        boardRect.top  + boardRect.height / 2,
        cleared * 8 * 10 * cleared
      );
    }

    // Next step: spawn new batch or check game-over
    const delay = cleared > 0 ? 380 : 0;
    if (this.pieces.every(p => p.placed)) {
      setTimeout(() => this._spawnPieces(), delay + 60);
    } else {
      setTimeout(() => this._checkGameOver(), delay + 30);
    }
  }

  _clearLines() {
    const rowsToClear = [];
    const colsToClear = [];

    for (let r = 0; r < 8; r++) {
      if (this.board[r].every(v => v !== null)) rowsToClear.push(r);
    }
    for (let c = 0; c < 8; c++) {
      if (this.board.every(row => row[c] !== null)) colsToClear.push(c);
    }

    const total = rowsToClear.length + colsToClear.length;
    if (total === 0) return 0; if(typeof SFX!=='undefined')SFX.pop();

    // ── Update board state immediately (so game-over check is accurate) ──
    rowsToClear.forEach(r => this.board[r].fill(null));
    colsToClear.forEach(c => {
      for (let r = 0; r < 8; r++) this.board[r][c] = null;
    });

    // ── Scoring ──────────────────────────────────────────────────────────
    // Each cleared line is worth 8 cells × 10 pts, with a combo multiplier
    const lineScore = total * 8 * 10 * total;
    this._addScore(lineScore);

    // ── Animation ────────────────────────────────────────────────────────
    const indices = new Set();
    rowsToClear.forEach(r => { for (let c = 0; c < 8; c++) indices.add(r * 8 + c); });
    colsToClear.forEach(c => { for (let r = 0; r < 8; r++) indices.add(r * 8 + c); });

    this.clearing = true;
    indices.forEach(i => this.cellEls[i].classList.add('clearing'));

    setTimeout(() => {
      indices.forEach(i => {
        const r = Math.floor(i / 8), c = i % 8;
        const el = this.cellEls[i];
        el.classList.remove('clearing', 'just-placed');
        this._applyCell(el, null); // board already cleared
      });
      this.clearing = false;
    }, 350);

    return total;
  }

  _checkGameOver() {
    const remaining = this.pieces.filter(p => p && !p.placed);
    if (remaining.length === 0) return;

    const anyFits = remaining.some(({ shape }) => {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (this._canPlace(shape.cells, r, c)) return true;
        }
      }
      return false;
    });

    if (!anyFits) {
      setTimeout(() => this._showGameOver(), 420);
    }
  }

  _showGameOver() {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('bb_best', String(this.bestScore));
    }
    this.overScoreEl.textContent = this.score.toLocaleString();
    if(typeof SFX!=='undefined')SFX.fail(); this.overlayEl.classList.remove('hidden');
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Scoring & UI
  // ════════════════════════════════════════════════════════════════════════
  _addScore(pts) {
    this.score += pts;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('bb_best', String(this.bestScore));
    }
    this._updateScoreDisplay();
  }

  _updateScoreDisplay() {
    this.scoreEl.textContent = this.score.toLocaleString();
    this.bestEl.textContent  = this.bestScore.toLocaleString();

    // Bump animation
    this.scoreEl.classList.remove('bump');
    void this.scoreEl.offsetWidth;
    this.scoreEl.classList.add('bump');
  }

  _showScorePop(x, y, pts) {
    const el = this.scorePopEl;
    el.classList.add('hidden');
    el.textContent = `+${pts.toLocaleString()}`;
    el.style.left = (x - 40) + 'px';
    el.style.top  = (y - 40) + 'px';

    // Restart animation
    void el.offsetWidth;
    el.classList.remove('hidden');

    clearTimeout(this._popTimer);
    this._popTimer = setTimeout(() => el.classList.add('hidden'), 950);
  }
}

// ── Bootstrap ──────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  window._game = new BlockBlast();
});
