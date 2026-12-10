'use strict';

/**
 * All block piece shapes.
 * cells: array of [row, col] offsets from the top-left anchor [0,0].
 * Pieces do NOT rotate (classic block-puzzle behavior).
 */
const BLOCK_SHAPES = [
  // ── Singles & Doubles ──────────────────────────────────────────────────
  { name: '1x1',  cells: [[0,0]] },

  { name: '1x2H', cells: [[0,0],[0,1]] },
  { name: '1x2V', cells: [[0,0],[1,0]] },

  // ── Triples ────────────────────────────────────────────────────────────
  { name: '1x3H', cells: [[0,0],[0,1],[0,2]] },
  { name: '1x3V', cells: [[0,0],[1,0],[2,0]] },

  // Three-cell L-corners (2×2 missing one cell)
  { name: 'c-TL', cells: [[0,0],[0,1],[1,0]] },
  { name: 'c-TR', cells: [[0,0],[0,1],[1,1]] },
  { name: 'c-BL', cells: [[0,0],[1,0],[1,1]] },
  { name: 'c-BR', cells: [[0,1],[1,0],[1,1]] },

  // ── 4-cell pieces ──────────────────────────────────────────────────────
  { name: '1x4H', cells: [[0,0],[0,1],[0,2],[0,3]] },
  { name: '1x4V', cells: [[0,0],[1,0],[2,0],[3,0]] },

  // 2×2 square
  { name: '2x2',  cells: [[0,0],[0,1],[1,0],[1,1]] },

  // L-shapes (4 cells)
  { name: 'L1',   cells: [[0,0],[1,0],[2,0],[2,1]] },  // └─
  { name: 'L2',   cells: [[0,1],[1,1],[2,0],[2,1]] },  // ─┘
  { name: 'L3',   cells: [[0,0],[0,1],[1,0],[2,0]] },  // ┌─ rotated
  { name: 'L4',   cells: [[0,0],[0,1],[1,1],[2,1]] },  // ─┐ rotated

  // T-shapes (4 cells)
  { name: 'T1',   cells: [[0,0],[0,1],[0,2],[1,1]] },  // T down
  { name: 'T2',   cells: [[0,0],[1,0],[1,1],[2,0]] },  // T right
  { name: 'T3',   cells: [[0,1],[1,0],[1,1],[1,2]] },  // T up
  { name: 'T4',   cells: [[0,1],[1,0],[1,1],[2,1]] },  // T left

  // S/Z shapes (4 cells)
  { name: 'S1',   cells: [[0,1],[0,2],[1,0],[1,1]] },
  { name: 'Z1',   cells: [[0,0],[0,1],[1,1],[1,2]] },
  { name: 'S2',   cells: [[0,0],[1,0],[1,1],[2,1]] },
  { name: 'Z2',   cells: [[0,1],[1,0],[1,1],[2,0]] },

  // ── 5-cell pieces ──────────────────────────────────────────────────────
  { name: '1x5H', cells: [[0,0],[0,1],[0,2],[0,3],[0,4]] },
  { name: '1x5V', cells: [[0,0],[1,0],[2,0],[3,0],[4,0]] },

  // 2×3 and 3×2 rectangles
  { name: '2x3',  cells: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]] },
  { name: '3x2',  cells: [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]] },

  // Big-L (5 cells, 3×3 corner)
  { name: 'BL1',  cells: [[0,0],[1,0],[2,0],[2,1],[2,2]] },
  { name: 'BL2',  cells: [[0,2],[1,2],[2,0],[2,1],[2,2]] },
  { name: 'BL3',  cells: [[0,0],[0,1],[0,2],[1,0],[2,0]] },
  { name: 'BL4',  cells: [[0,0],[0,1],[0,2],[1,2],[2,2]] },

  // 3×3 full square
  { name: '3x3',  cells: [
    [0,0],[0,1],[0,2],
    [1,0],[1,1],[1,2],
    [2,0],[2,1],[2,2]
  ] },

  // Plus / cross
  { name: 'plus', cells: [[0,1],[1,0],[1,1],[1,2],[2,1]] },

  // U-shape
  { name: 'U1',   cells: [[0,0],[0,2],[1,0],[1,1],[1,2]] },
  { name: 'U2',   cells: [[0,0],[0,1],[1,0],[2,0],[2,1]] },
];

/**
 * Color palette for pieces.
 * Each entry: { main, light, dark }
 * main  = fill color
 * light = top highlight (inner bevel)
 * dark  = bottom shadow (inner bevel)
 */
const PIECE_COLORS = [
  { main: '#FF6B6B', light: 'rgba(255,255,255,0.30)', dark: 'rgba(0,0,0,0.28)' }, // coral red
  { main: '#FF9F43', light: 'rgba(255,255,255,0.30)', dark: 'rgba(0,0,0,0.28)' }, // orange
  { main: '#FECA57', light: 'rgba(255,255,255,0.32)', dark: 'rgba(0,0,0,0.22)' }, // yellow
  { main: '#26DE81', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.28)' }, // green
  { main: '#4ECDC4', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.28)' }, // teal
  { main: '#45AAF2', light: 'rgba(255,255,255,0.30)', dark: 'rgba(0,0,0,0.28)' }, // sky blue
  { main: '#A29BFE', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.28)' }, // lavender
  { main: '#FD79A8', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.25)' }, // pink
  { main: '#6C5CE7', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.32)' }, // violet
  { main: '#00CEC9', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.28)' }, // cyan
  { main: '#E17055', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.28)' }, // terracotta
  { main: '#BADC58', light: 'rgba(255,255,255,0.28)', dark: 'rgba(0,0,0,0.25)' }, // lime
];

/** Return a random piece shape + color (distinct colors each batch of 3). */
function randomPiece(excludeColors = []) {
  const shape = BLOCK_SHAPES[Math.floor(Math.random() * BLOCK_SHAPES.length)];
  const available = PIECE_COLORS.filter((_, i) => !excludeColors.includes(i));
  const pool = available.length > 0 ? available : PIECE_COLORS;
  const colorIdx = PIECE_COLORS.indexOf(pool[Math.floor(Math.random() * pool.length)]);
  return { shape, colorIdx, color: PIECE_COLORS[colorIdx], placed: false };
}
