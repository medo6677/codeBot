/**
 * CodeBot AR — Levels & grid model
 * ------------------------------------------------------------
 * Grid: 5 × 5, rows are Z (north → south), columns are X (west → east).
 * Cell types:
 *   0 = empty safe floor
 *   1 = high wall (impassable, cannot jump over)
 *   2 = low rock (blocks walking, can be cleared with JUMP)
 *   3 = energy battery (collectible)
 *
 * Robot direction:
 *   0 = North (-Z)
 *   1 = East  (+X)
 *   2 = South (+Z)
 *   3 = West  (-X)
 */

export const GRID_SIZE = 5;
export const CELL_SIZE = 1;
export const CENTER = (GRID_SIZE - 1) / 2; // 2

export const CELL = Object.freeze({
  EMPTY: 0,
  WALL: 1,
  ROCK: 2,
  BATTERY: 3,
});

export const DIR = Object.freeze({
  NORTH: 0,
  EAST: 1,
  SOUTH: 2,
  WEST: 3,
});

/** Unit vectors for each direction, in (dx, dz) grid space. */
export const DIR_VECTORS = Object.freeze([
  [0, -1], // North
  [1, 0],  // East
  [0, 1],  // South
  [-1, 0], // West
]);

export const DIR_NAMES_AR = Object.freeze(['الشمال', 'الشرق', 'الجنوب', 'الغرب']);

/** Command metadata shared by the palette, queue and interpreter. */
export const COMMANDS = Object.freeze({
  forward: {
    type: 'forward',
    labelAr: 'تحرك للأمام',
    shortAr: 'للأمام',
    labelEn: 'FORWARD',
    icon: 'arrow-up',
    color: '#3b82f6',
  },
  right: {
    type: 'right',
    labelAr: 'دوران لليمين',
    shortAr: 'يمين',
    labelEn: 'RIGHT',
    icon: 'rotate-cw',
    color: '#8b5cf6',
  },
  left: {
    type: 'left',
    labelAr: 'دوران لليسار',
    shortAr: 'يسار',
    labelEn: 'LEFT',
    icon: 'rotate-ccw',
    color: '#8b5cf6',
  },
  jump: {
    type: 'jump',
    labelAr: 'اقفز',
    shortAr: 'اقفز',
    labelEn: 'JUMP',
    icon: 'chevrons-up',
    color: '#f59e0b',
  },
  repeat: {
    type: 'repeat',
    labelAr: 'كرر',
    shortAr: 'كرر',
    labelEn: 'REPEAT',
    icon: 'repeat',
    color: '#10b981',
  },
});

/**
 * Level definitions.
 * `referenceSolution` is used only for automated logic tests (never shown to the player).
 * `par` equals the number of blocks in the reference solution.
 */
export const LEVELS = [
  {
    id: 1,
    title: 'الخطوات الأولى',
    concept: 'التنفيذ المتسلسل',
    hint: 'أضف أوامر «تحرك للأمام» حتى تصل البطارية!',
    par: 3,
    grid: [
      // z = 0 (north)
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 3, 0], // battery at (x=3, z=2)
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
    start: { x: 0, z: 2, dir: DIR.EAST },
    referenceSolution: {
      program: [
        { type: 'forward' },
        { type: 'forward' },
        { type: 'forward' },
      ],
    },
  },
  {
    id: 2,
    title: 'الانعطاف الذكي',
    concept: 'التوجيه المكاني',
    hint: 'تقدّم ثم انعطف نحو البطارية — تذكّر أن الروبوت يدور في مكانه.',
    par: 5,
    grid: [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 3, 0, 0], // battery at (x=2, z=2)
      [0, 1, 0, 0, 0], // wall at (1,3)
      [0, 1, 0, 0, 0], // wall at (1,4) — start at (0,4)
    ],
    start: { x: 0, z: 4, dir: DIR.NORTH },
    referenceSolution: {
      program: [
        { type: 'forward' },
        { type: 'forward' },
        { type: 'right' },
        { type: 'forward' },
        { type: 'forward' },
      ],
    },
  },
  {
    id: 3,
    title: 'تخطي العقبات',
    concept: 'حل المشكلات',
    hint: 'توجد صخرة منخفضة في الطريق... استخدم «اقفز» لتجاوزها!',
    par: 2,
    grid: [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 2, 0, 3, 0], // rock at (1,2), battery at (3,2)
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
    start: { x: 0, z: 2, dir: DIR.EAST },
    referenceSolution: {
      program: [
        { type: 'jump' },
        { type: 'forward' },
      ],
    },
  },
  {
    id: 4,
    title: 'قوة التكرار',
    concept: 'الحلقات والتكرار',
    hint: 'كرّر خطوتين معاً 4 مرات لتجمع البطاريات الثلاث وتوفّر كتلاً أقل!',
    par: 3,
    grid: [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [3, 3, 1, 0, 0], // batteries at (0,3),(1,3) — wall at (2,3)
      [0, 3, 1, 0, 0], // battery at (1,4) — wall at (2,4); start at (0,4)
    ],
    start: { x: 0, z: 4, dir: DIR.NORTH },
    referenceSolution: {
      program: [
        {
          type: 'repeat',
          count: 4,
          children: [
            { type: 'forward' },
            { type: 'right' },
          ],
        },
      ],
    },
  },
  {
    id: 5,
    title: 'التحدي النهائي',
    concept: 'التكرار والانعطاف والقفز',
    hint: 'اجمع البطاريات الثلاث: اندفع بالتكرار، ثم انعطف واقفز فوق الصخور!',
    par: 8,
    grid: [
      [0, 0, 3, 0, 0], // battery at (2,0)
      [0, 0, 0, 0, 3], // battery at (4,1)
      [0, 0, 0, 0, 2], // rock at (4,2)
      [0, 3, 2, 0, 0], // battery at (1,3), rock at (2,3)
      [1, 1, 0, 1, 1], // decorative high walls
    ],
    start: { x: 0, z: 0, dir: DIR.EAST },
    referenceSolution: {
      program: [
        {
          type: 'repeat',
          count: 4,
          children: [{ type: 'forward' }],
        },
        { type: 'right' },
        { type: 'forward' },
        { type: 'jump' },
        { type: 'right' },
        { type: 'forward' },
        { type: 'jump' },
      ],
    },
  },
];

/** Returns a fresh copy of a level grid. */
export function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

/** Returns the level with the given id (1-based). */
export function getLevelById(id) {
  return LEVELS.find((level) => level.id === Number(id)) || LEVELS[0];
}

/** Returns all battery coordinates in a grid. */
export function getBatteryCells(grid) {
  const cells = [];
  for (let z = 0; z < GRID_SIZE; z += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (grid[z][x] === CELL.BATTERY) cells.push({ x, z });
    }
  }
  return cells;
}

/** Counts batteries remaining in a grid. */
export function countBatteries(grid) {
  return getBatteryCells(grid).length;
}

/** Safe grid lookup. Returns undefined when out of bounds. */
export function cellAt(grid, x, z) {
  if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return undefined;
  return grid[z][x];
}

/** Converts grid X to world X (centered around 0). */
export function worldX(x) {
  return x - CENTER;
}

/** Converts grid Z to world Z (centered around 0, north = -Z). */
export function worldZ(z) {
  return z - CENTER;
}

/** Robot model rotation around Y in radians for a logical direction. */
export function directionToRotationY(dir) {
  return (-dir * Math.PI) / 2;
}

/** Arabic label for collision reason. */
export function collisionReasonAr(reason) {
  switch (reason) {
    case 'wall':
      return 'اصطدم الروبوت بجدار عالٍ!';
    case 'rock':
      return 'توجد صخرة أمام الروبوت! جرّب أمر «اقفز».';
    case 'bounds':
      return 'الروبوت سيخرج خارج الساحة!';
    case 'jump-wall':
      return 'لا يمكن القفز فوق جدار عالٍ!';
    case 'jump-rock':
      return 'لا يمكن الهبوط فوق صخرة!';
    default:
      return 'حدث تصادم! صحّح البرنامج وحاول مرة أخرى.';
  }
}
