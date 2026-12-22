/**
 * CodeBot AR — Command interpreter & execution engine
 * ------------------------------------------------------------
 * Pure logical helpers (countBlocks, validateProgram, flattenProgram,
 * createInitialState, planCommand, computeStars) + an async Interpreter
 * that animates a renderer, traces active blocks and handles abort/stop.
 */

import {
  CELL,
  DIR_VECTORS,
  GRID_SIZE,
  cloneGrid,
  countBatteries,
  collisionReasonAr,
} from './levels.js';

export const MAX_STEPS = 400;
export const MAX_BLOCKS = 60;
export const MAX_REPEAT_DEPTH = 4;

const ATOMIC_COMMANDS = new Set(['forward', 'right', 'left', 'jump']);

/* -------------------------------------------------------------------------- */
/* Pure helpers                                                               */
/* -------------------------------------------------------------------------- */

/** Counts blocks in a program (a REPEAT container counts once + its children). */
export function countBlocks(program = []) {
  let total = 0;
  for (const node of program) {
    if (!node || typeof node !== 'object') continue;
    total += 1;
    if (node.type === 'repeat') total += countBlocks(node.children || []);
  }
  return total;
}

/**
 * Expands REPEAT loops into a flat list of atomic steps.
 * Returns null when the expanded length exceeds maxSteps.
 */
export function flattenProgram(program = [], maxSteps = MAX_STEPS) {
  const steps = [];
  let overflow = false;

  const walk = (nodes, ancestors, depth) => {
    if (overflow) return;
    for (const node of nodes || []) {
      if (overflow) return;
      if (!node || typeof node !== 'object') continue;

      if (node.type === 'repeat') {
        const count = Number(node.count);
        if (!Number.isInteger(count) || count < 2 || count > 5 || depth >= MAX_REPEAT_DEPTH) {
          overflow = true;
          return;
        }
        const nextAncestors = node.id != null ? [...ancestors, node.id] : ancestors;
        for (let i = 0; i < count; i += 1) {
          walk(node.children || [], nextAncestors, depth + 1);
          if (overflow) return;
        }
      } else if (ATOMIC_COMMANDS.has(node.type)) {
        steps.push({
          type: node.type,
          nodeId: node.id != null ? node.id : null,
          ancestors: ancestors.filter((id) => id != null),
        });
        if (steps.length > maxSteps) overflow = true;
      } else {
        overflow = true;
      }
    }
  };

  walk(program, [], 0);
  return overflow ? null : steps;
}

/**
 * Validates a program before running.
 * Returns { valid, error } where error is an Arabic user-facing message.
 */
export function validateProgram(program, maxSteps = MAX_STEPS) {
  if (!Array.isArray(program) || program.length === 0) {
    return { valid: false, error: 'أضف بعض الأوامر أولاً لتشغيل البرنامج!' };
  }

  let problem = null;

  const checkNodes = (nodes, depth) => {
    for (const node of nodes || []) {
      if (problem) return;
      if (!node || typeof node !== 'object') {
        problem = 'يوجد أمر غير صالح في البرنامج.';
        return;
      }
      if (node.type === 'repeat') {
        if (depth >= MAX_REPEAT_DEPTH) {
          problem = 'لا يمكن تكرار التكرار أكثر من 4 مستويات!';
          return;
        }
        const count = Number(node.count);
        if (!Number.isInteger(count) || count < 2 || count > 5) {
          problem = 'عدد التكرارات يجب أن يكون من 2 إلى 5 مرات.';
          return;
        }
        if (!Array.isArray(node.children) || node.children.length === 0) {
          problem = 'كتلة التكرار فارغة — أضف أمراً واحداً على الأقل بداخلها.';
          return;
        }
        checkNodes(node.children, depth + 1);
      } else if (!ATOMIC_COMMANDS.has(node.type)) {
        problem = 'يوجد أمر غير معروف في البرنامج.';
        return;
      }
    }
  };

  checkNodes(program, 0);
  if (problem) return { valid: false, error: problem };

  if (countBlocks(program) > MAX_BLOCKS) {
    return { valid: false, error: `البرنامج طويل جداً! الحد الأقصى ${MAX_BLOCKS} كتلة.` };
  }

  const flat = flattenProgram(program, maxSteps);
  if (!flat || flat.length === 0) {
    return { valid: false, error: 'عدد الخطوات كبير جداً بعد فك التكرار! قلّل التكرارات أو الأوامر بداخلها.' };
  }

  return { valid: true, error: null };
}

/** Creates a fresh simulation state from a level. */
export function createInitialState(level) {
  const grid = cloneGrid(level.grid);
  const total = countBatteries(level.grid);
  let collected = 0;
  const startX = level.start.x;
  const startZ = level.start.z;

  if (grid[startZ][startX] === CELL.BATTERY) {
    grid[startZ][startX] = CELL.EMPTY;
    collected += 1;
  }

  return {
    x: startX,
    z: startZ,
    dir: level.start.dir,
    grid,
    collected,
    total,
    moves: 0,
  };
}

/** Creates a snapshot of state for UI callbacks. */
export function snapshotState(state) {
  return {
    x: state.x,
    z: state.z,
    dir: state.dir,
    grid: cloneGrid(state.grid),
    collected: state.collected,
    total: state.total,
    moves: state.moves,
  };
}

function inBounds(x, z) {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

/**
 * Plans a single atomic command against the current state without mutating it.
 * Returns either { ok:false, reason, from } or
 * { ok:true, type, from, to, collected, mid? }.
 */
export function planCommand(state, cmd) {
  const from = { x: state.x, z: state.z, dir: state.dir };

  if (cmd === 'right' || cmd === 'left') {
    const dir = (state.dir + (cmd === 'right' ? 1 : 3)) % 4;
    return {
      ok: true,
      type: cmd,
      from,
      to: { x: state.x, z: state.z, dir },
      collected: null,
    };
  }

  const [dx, dz] = DIR_VECTORS[state.dir];

  if (cmd === 'forward') {
    const nx = state.x + dx;
    const nz = state.z + dz;
    if (!inBounds(nx, nz)) return { ok: false, reason: 'bounds', from };
    const cell = state.grid[nz][nx];
    if (cell === CELL.WALL) return { ok: false, reason: 'wall', from };
    if (cell === CELL.ROCK) return { ok: false, reason: 'rock', from };
    return {
      ok: true,
      type: 'forward',
      from,
      to: { x: nx, z: nz, dir: state.dir },
      collected: cell === CELL.BATTERY ? { x: nx, z: nz } : null,
    };
  }

  if (cmd === 'jump') {
    const mx = state.x + dx;
    const mz = state.z + dz;
    const nx = state.x + 2 * dx;
    const nz = state.z + 2 * dz;

    if (!inBounds(nx, nz)) return { ok: false, reason: 'bounds', from };

    const midCell = state.grid[mz][mx];
    if (midCell === CELL.WALL) return { ok: false, reason: 'jump-wall', from };

    const destCell = state.grid[nz][nx];
    if (destCell === CELL.WALL) return { ok: false, reason: 'jump-wall', from };
    if (destCell === CELL.ROCK) return { ok: false, reason: 'jump-rock', from };

    return {
      ok: true,
      type: 'jump',
      from,
      to: { x: nx, z: nz, dir: state.dir },
      mid: { x: mx, z: mz },
      collected: destCell === CELL.BATTERY ? { x: nx, z: nz } : null,
    };
  }

  return { ok: false, reason: 'unknown', from };
}

/**
 * Applies a command to state (used by tests and by the interpreter after planning).
 * Returns { status: 'ok' | 'collision' | 'win', reason?, plan? }.
 */
export function applyCommand(state, cmd) {
  const plan = planCommand(state, cmd);
  if (!plan.ok) return { status: 'collision', reason: plan.reason, plan };

  state.x = plan.to.x;
  state.z = plan.to.z;
  state.dir = plan.to.dir;
  state.moves += 1;

  if (plan.collected) {
    state.grid[plan.collected.z][plan.collected.x] = CELL.EMPTY;
    state.collected += 1;
  }

  const win = state.collected >= state.total;
  return { status: win ? 'win' : 'ok', reason: null, plan };
}

/** Star rating from used blocks vs par. */
export function computeStars(blocks, par) {
  if (blocks <= par) return 3;
  if (blocks <= par + 2) return 2;
  return 1;
}

/* -------------------------------------------------------------------------- */
/* Async interpreter                                                          */
/* -------------------------------------------------------------------------- */

export class Interpreter {
  constructor({ stepMs = 600, maxSteps = MAX_STEPS } = {}) {
    this.stepMs = stepMs;
    this.maxSteps = maxSteps;
    this.running = false;
    this._runId = 0;
    this._activeRenderer = null;
    this._pendingTimer = null;
    this._resolveTimer = null;
  }

  /**
   * Runs a program.
   * @param {object} params
   * @param {Array} params.program
   * @param {object} params.level
   * @param {object} params.renderer  ArenaRenderer-like object
   * @param {object} [params.sound]   SoundEngine-like object
   * @param {object} [params.callbacks]
   *   onStart, onHighlight, onState, onCollect, onCollision, onIncomplete, onWin, onInvalid
   * @returns {Promise<object>} result summary
   */
  async run({ program, level, renderer, sound = null, callbacks = {} }) {
    if (this.running) this.abort();

    const validation = validateProgram(program, this.maxSteps);
    if (!validation.valid) {
      callbacks.onInvalid?.(validation.error);
      return { status: 'invalid', error: validation.error };
    }

    const flat = flattenProgram(program, this.maxSteps);
    if (!flat) {
      const error = 'عدد الخطوات كبير جداً بعد فك التكرار!';
      callbacks.onInvalid?.(error);
      return { status: 'invalid', error };
    }

    const runId = ++this._runId;
    this.running = true;
    this._activeRenderer = renderer;

    const blocks = countBlocks(program);
    const state = createInitialState(level);

    renderer.reset(level);
    callbacks.onStart?.({ blocks, par: level.par, state: snapshotState(state) });

    const isStale = () => this._runId !== runId;

    for (let i = 0; i < flat.length; i += 1) {
      if (isStale()) return { status: 'cancelled' };

      const step = flat[i];
      callbacks.onHighlight?.(step.nodeId, step.ancestors);

      const plan = planCommand(state, step.type);

      if (!plan.ok) {
        callbacks.onCollision?.({
          reason: plan.reason,
          message: collisionReasonAr(plan.reason),
          nodeId: step.nodeId,
          stepIndex: i,
        });
        sound?.collision?.();
        try {
          await renderer.bumpRobot?.(state.dir, 340);
        } catch (error) {
          console.warn('bump animation failed', error);
        }
        if (isStale()) return { status: 'cancelled' };
        this._finish(runId);
        return { status: 'collision', reason: plan.reason };
      }

      // Apply logical state immediately so renders are consistent.
      state.x = plan.to.x;
      state.z = plan.to.z;
      state.dir = plan.to.dir;
      state.moves += 1;

      if (plan.collected) {
        state.grid[plan.collected.z][plan.collected.x] = CELL.EMPTY;
        state.collected += 1;
      }

      let animMs = 320;
      let soundLead = null;
      let animation;

      if (plan.type === 'forward') {
        animMs = 420;
        animation = renderer.moveRobot(plan.from, plan.to, animMs);
        soundLead = sound?.step;
      } else if (plan.type === 'jump') {
        animMs = 560;
        animation = renderer.jumpRobot(plan.from, plan.to, animMs);
        soundLead = sound?.jump;
      } else {
        animMs = 320;
        animation = renderer.rotateRobot(plan.from.dir, plan.to.dir, animMs);
        soundLead = sound?.turn;
      }

      try {
        soundLead?.();
      } catch (error) {
        console.warn('sound failed', error);
      }

      try {
        await animation;
      } catch (error) {
        console.warn('animation failed', error);
      }
      if (isStale()) return { status: 'cancelled' };

      let collectMs = 0;
      if (plan.collected) {
        collectMs = 240;
        try {
          await renderer.collectBattery(plan.collected.x, plan.collected.z, collectMs);
        } catch (error) {
          console.warn('collect animation failed', error);
        }
        if (isStale()) return { status: 'cancelled' };
        sound?.battery?.();
        callbacks.onCollect?.({
          x: plan.collected.x,
          z: plan.collected.z,
          collected: state.collected,
          total: state.total,
        });
      }

      callbacks.onState?.(snapshotState(state));

      if (state.collected >= state.total) {
        callbacks.onHighlight?.(null, []);
        this._finish(runId);
        const result = {
          status: 'win',
          stars: computeStars(blocks, level.par),
          blocks,
          par: level.par,
          collected: state.collected,
          total: state.total,
          state: snapshotState(state),
        };
        callbacks.onWin?.(result);
        return result;
      }

      // Pad the atomic step to roughly stepMs.
      const pad = Math.max(70, this.stepMs - animMs - collectMs);
      await this._wait(pad);
      if (isStale()) return { status: 'cancelled' };
    }

    if (isStale()) return { status: 'cancelled' };

    callbacks.onHighlight?.(null, []);
    this._finish(runId);
    const result = {
      status: 'incomplete',
      collected: state.collected,
      total: state.total,
      state: snapshotState(state),
    };
    callbacks.onIncomplete?.(result);
    return result;
  }

  /** Stops a running program immediately and resolves any pending animation/timer. */
  abort() {
    this._runId += 1;
    this.running = false;

    if (this._pendingTimer) {
      clearTimeout(this._pendingTimer);
      this._pendingTimer = null;
    }
    if (this._resolveTimer) {
      const resolve = this._resolveTimer;
      this._resolveTimer = null;
      resolve();
    }

    const renderer = this._activeRenderer;
    this._activeRenderer = null;
    try {
      renderer?.stopAnimations?.();
    } catch (error) {
      console.warn('stopAnimations failed', error);
    }
  }

  _finish(runId) {
    if (this._runId !== runId) return;
    this.running = false;
    this._activeRenderer = null;
  }

  _wait(ms) {
    return new Promise((resolve) => {
      this._resolveTimer = resolve;
      this._pendingTimer = setTimeout(() => {
        this._pendingTimer = null;
        this._resolveTimer = null;
        resolve();
      }, Math.max(0, ms));
    });
  }
}
