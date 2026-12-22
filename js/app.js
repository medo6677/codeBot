/**
 * CodeBot AR — Main application
 * ------------------------------------------------------------
 * UI state, Arabic RTL HUD, procedural A-Frame arenas (3D simulator + AR),
 * command queue building, async execution wiring, persistence, audio and
 * dual-mode (3D / MindAR) orchestration.
 */

import {
  LEVELS,
  GRID_SIZE,
  CELL,
  DIR_VECTORS,
  cloneGrid,
  countBatteries,
  getLevelById,
  worldX,
  worldZ,
  directionToRotationY,
} from './levels.js';
import {
  Interpreter,
  countBlocks,
  validateProgram,
  MAX_REPEAT_DEPTH,
} from './interpreter.js';
import { SoundEngine } from './audio.js';

/* ========================================================================== */
/* Constants & tiny helpers                                                   */
/* ========================================================================== */

const STORAGE_KEY = 'codebot_ar_progress';
const STEP_MS = 600;
const AR_START_TIMEOUT_MS = 15000;

const $ = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function starIconsHtml(count, total = 3) {
  let html = '';
  for (let i = 0; i < total; i += 1) {
    html += `<i data-lucide="star" class="${i < count ? 'filled' : ''}"></i>`;
  }
  return html;
}

const EMPTY_QUEUE_HTML = `
  <div class="queue-empty" id="queue-empty">
    <span class="empty-icon"><i data-lucide="mouse-pointer-click"></i></span>
    <p>اضغط على أوامر الحركة لبناء برنامجك هنا</p>
  </div>
`;

/* ========================================================================== */
/* Progress persistence                                                       */
/* ========================================================================== */

function defaultProgress() {
  return { version: 1, maxUnlockedLevel: 1, stars: {}, soundMuted: false };
}

function loadProgress() {
  const fallback = defaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const maxUnlocked = Number(parsed.maxUnlockedLevel);
    const stars = {};
    if (parsed.stars && typeof parsed.stars === 'object') {
      for (const level of LEVELS) {
        const value = Number(parsed.stars[level.id]);
        if (Number.isFinite(value) && value >= 1) {
          stars[level.id] = Math.min(3, Math.floor(value));
        }
      }
    }

    return {
      version: 1,
      maxUnlockedLevel: Number.isFinite(maxUnlocked)
        ? Math.min(LEVELS.length, Math.max(1, Math.floor(maxUnlocked)))
        : 1,
      stars,
      soundMuted: Boolean(parsed.soundMuted),
    };
  } catch (error) {
    console.warn('Could not read progress', error);
    return fallback;
  }
}

/* ========================================================================== */
/* A-Frame custom component: orbit camera for the 3D simulator                */
/* ========================================================================== */

if (window.AFRAME) {
  AFRAME.registerComponent('orbit-camera', {
    schema: {
      targetX: { type: 'number', default: 0 },
      targetY: { type: 'number', default: 0.25 },
      targetZ: { type: 'number', default: 0 },
      radius: { type: 'number', default: 11.4 },
      azimuth: { type: 'number', default: 0 },
      polar: { type: 'number', default: 0.8 },
    },

    init() {
      const THREE = AFRAME.THREE;
      this.targetVec = new THREE.Vector3(this.data.targetX, this.data.targetY, this.data.targetZ);
      this.theta = this.data.azimuth;
      this.phi = this.data.polar;
      this.radius = this.data.radius;
      this.pointers = new Map();
      this.lastPinch = null;
      this.boundCanvas = null;

      this.onPointerDown = this.onPointerDown.bind(this);
      this.onPointerMove = this.onPointerMove.bind(this);
      this.onPointerUp = this.onPointerUp.bind(this);
      this.onWheel = this.onWheel.bind(this);

      const bindCanvas = () => {
        const canvas = this.el.sceneEl && this.el.sceneEl.canvas;
        if (!canvas || this.boundCanvas === canvas) return;
        this.boundCanvas = canvas;
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointerdown', this.onPointerDown);
        canvas.addEventListener('wheel', this.onWheel, { passive: false });
        window.addEventListener('pointermove', this.onPointerMove);
        window.addEventListener('pointerup', this.onPointerUp);
        window.addEventListener('pointercancel', this.onPointerUp);
      };

      this.bindCanvas = bindCanvas;
      if (this.el.sceneEl) {
        this.el.sceneEl.addEventListener('renderstart', bindCanvas);
        bindCanvas();
      }
    },

    onPointerDown(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        this.boundCanvas.setPointerCapture(event.pointerId);
      } catch (error) { /* ignore */ }
      if (this.pointers.size === 2) {
        this.lastPinch = this.getPinchDistance();
      }
    },

    onPointerMove(event) {
      if (!this.pointers.has(event.pointerId)) return;
      const prev = this.pointers.get(event.pointerId);
      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (this.pointers.size === 1) {
        this.theta -= dx * 0.0065;
        this.phi = this.clamp(this.phi - dy * 0.005, 0.3, 1.28);
      } else if (this.pointers.size >= 2) {
        const distance = this.getPinchDistance();
        if (this.lastPinch && distance > 0) {
          this.radius = this.clamp(this.radius * (this.lastPinch / distance), 6.4, 17);
        }
        this.lastPinch = distance;
      }
    },

    onPointerUp(event) {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.lastPinch = null;
    },

    onWheel(event) {
      event.preventDefault();
      const factor = Math.exp(event.deltaY * 0.0012);
      this.radius = this.clamp(this.radius * factor, 6.4, 17);
    },

    getPinchDistance() {
      const pts = Array.from(this.pointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    },

    clamp(value, min, max) {
      return Math.min(max, Math.max(min, value));
    },

    tick() {
      const r = this.radius;
      const sinPhi = Math.sin(this.phi);
      const obj = this.el.object3D;
      if (!obj) return;
      obj.position.set(
        this.targetVec.x + r * sinPhi * Math.sin(this.theta),
        this.targetVec.y + r * Math.cos(this.phi),
        this.targetVec.z + r * sinPhi * Math.cos(this.theta),
      );
      // The rig is a regular Object3D (not a camera), so its own lookAt() would
      // point +Z at the target. Use a camera-style matrix (-Z towards target).
      if (!this.lookMatrix) this.lookMatrix = new THREE.Matrix4();
      this.lookMatrix.lookAt(obj.position, this.targetVec, obj.up);
      obj.quaternion.setFromRotationMatrix(this.lookMatrix);
    },

    remove() {
      if (this.boundCanvas) {
        this.boundCanvas.removeEventListener('pointerdown', this.onPointerDown);
        this.boundCanvas.removeEventListener('wheel', this.onWheel);
      }
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);
    },
  });

  // Transparent shadow-receiving plane so 3D objects cast shadows onto a real table.
  AFRAME.registerComponent('shadow-catcher', {
    schema: {
      width: { type: 'number', default: 6.4 },
      height: { type: 'number', default: 6.4 },
      opacity: { type: 'number', default: 0.36 },
    },
    init() {
      const THREE = AFRAME.THREE;
      const geo = new THREE.PlaneGeometry(this.data.width, this.data.height);
      const mat = new THREE.ShadowMaterial({ opacity: this.data.opacity });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.receiveShadow = true;
      this.el.setObject3D('mesh', mesh);
    },
    remove() {
      this.el.removeObject3D('mesh');
    },
  });

  // Enables shadow casting on all child meshes inside an entity.
  AFRAME.registerComponent('cast-shadow-tree', {
    init() {
      this.apply = () => {
        const obj = this.el.object3D;
        if (!obj) return;
        obj.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
      };
      this.el.addEventListener('object3dset', this.apply);
      this.el.addEventListener('child-attached', () => setTimeout(this.apply, 0));
      setTimeout(this.apply, 0);
    },
  });

  // WebXR hit-test controller for placing the arena onto real-world surfaces.
  AFRAME.registerComponent('xr-tabletop', {
    init() {
      this.hitTestSource = null;
      this.viewerSpace = null;
      this.localSpace = null;
      this.hasHit = false;
      this.placed = false;
      this.lastHitPos = new AFRAME.THREE.Vector3();
      this.lastHitQuat = new AFRAME.THREE.Quaternion();
      this.reticleEl = null;

      this.onEnterVR = async () => {
        const scene = this.el;
        const session = scene.renderer?.xr?.getSession?.();
        if (!session) return;
        this.reticleEl = document.getElementById('xr-reticle');
        try {
          this.viewerSpace = await session.requestReferenceSpace('viewer');
          this.localSpace = scene.renderer.xr.getReferenceSpace();
          if (typeof session.requestHitTestSource === 'function') {
            this.hitTestSource = await session.requestHitTestSource({ space: this.viewerSpace });
          }
        } catch (error) {
          console.warn('WebXR hit-test setup warning', error);
        }
      };

      this.onExitVR = () => {
        if (this.hitTestSource) {
          try { this.hitTestSource.cancel(); } catch (error) { /* ignore */ }
        }
        this.hitTestSource = null;
        this.viewerSpace = null;
        this.localSpace = null;
        this.hasHit = false;
        if (this.reticleEl?.object3D) this.reticleEl.object3D.visible = false;
      };

      this.el.addEventListener('enter-vr', this.onEnterVR);
      this.el.addEventListener('exit-vr', this.onExitVR);
    },

    tick() {
      if (this.placed || !this.hitTestSource) return;
      const frame = this.el.frame;
      const refSpace = this.el.renderer?.xr?.getReferenceSpace?.() || this.localSpace;
      if (!frame || !refSpace) return;

      const results = frame.getHitTestResults(this.hitTestSource);
      const reticle = this.reticleEl || document.getElementById('xr-reticle');
      if (results && results.length > 0) {
        const pose = results[0].getPose(refSpace);
        if (pose) {
          this.hasHit = true;
          this.lastHitPos.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
          this.lastHitQuat.set(
            pose.transform.orientation.x,
            pose.transform.orientation.y,
            pose.transform.orientation.z,
            pose.transform.orientation.w,
          );
          if (reticle?.object3D) {
            reticle.object3D.visible = true;
            reticle.object3D.position.copy(this.lastHitPos);
            reticle.object3D.quaternion.copy(this.lastHitQuat);
          }
          return;
        }
      }
      this.hasHit = false;
      if (reticle?.object3D) reticle.object3D.visible = false;
    },

    remove() {
      this.onExitVR();
      this.el.removeEventListener('enter-vr', this.onEnterVR);
      this.el.removeEventListener('exit-vr', this.onExitVR);
    },
  });
}

/* ========================================================================== */
/* Procedural arena renderer (shared by 3D simulator + MindAR)                */
/* ========================================================================== */

function createEntity(tag, attrs = {}) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) continue;
    el.setAttribute(key, String(value));
  }
  return el;
}

function prim(geometryName, geometryParams = '', material = '', extra = {}) {
  const geometry = geometryParams
    ? `primitive: ${geometryName}; ${geometryParams}`
    : `primitive: ${geometryName}`;
  return createEntity('a-entity', { geometry, material, ...(extra || {}) });
}

function createArenaRenderer({ sceneEl, rootEl, surfaceMode = 'board' }) {
  const THREE = AFRAME.THREE;

  let level = null;
  let robotRoot = null;
  let robotModel = null;
  let robotRing = null;
  let gridGroup = null;
  let gridVisible = true;
  let robotAngle = 0;
  let batteryEls = new Map();
  const activeTweens = new Set();

  const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
  const easeOutCubic = (t) => 1 - (1 - t) ** 3;
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

  function tween(duration, onUpdate, easing = easeInOutQuad) {
    return new Promise((resolve) => {
      if (!Number.isFinite(duration) || duration <= 0) {
        onUpdate(1, 1);
        resolve(true);
        return;
      }
      const start = performance.now();
      const entry = {
        cancelled: false,
        rafId: 0,
        resolve,
      };
      activeTweens.add(entry);

      const step = (now) => {
        if (entry.cancelled) return;
        const raw = Math.min(1, (now - start) / duration);
        const eased = easing(raw);
        onUpdate(eased, raw);
        if (raw < 1) {
          entry.rafId = requestAnimationFrame(step);
        } else {
          activeTweens.delete(entry);
          resolve(true);
        }
      };
      entry.rafId = requestAnimationFrame(step);
    });
  }

  function stopAnimations() {
    for (const entry of Array.from(activeTweens)) {
      entry.cancelled = true;
      cancelAnimationFrame(entry.rafId);
      activeTweens.delete(entry);
      entry.resolve(false);
    }
  }

  function buildWall(x, z) {
    const group = createEntity('a-entity', { position: `${worldX(x)} 0 ${worldZ(z)}` });
    group.appendChild(prim(
      'box',
      'width: 0.84; height: 0.92; depth: 0.84',
      'color: #475569; metalness: 0.45; roughness: 0.6; emissive: #1e293b; emissiveIntensity: 0.35',
      { position: '0 0.46 0' },
    ));
    group.appendChild(prim(
      'box',
      'width: 0.9; height: 0.1; depth: 0.9',
      'color: #94a3b8; metalness: 0.5; roughness: 0.4; emissive: #64748b; emissiveIntensity: 0.3',
      { position: '0 0.95 0' },
    ));
    group.appendChild(prim(
      'box',
      'width: 0.5; height: 0.09; depth: 0.04',
      'color: #f59e0b; emissive: #f59e0b; emissiveIntensity: 1.15',
      { position: '0 0.6 -0.43' },
    ));
    group.appendChild(prim(
      'box',
      'width: 0.09; height: 0.4; depth: 0.04',
      'color: #f59e0b; emissive: #f59e0b; emissiveIntensity: 1.15',
      { position: '0 0.6 -0.43' },
    ));
    group.appendChild(prim(
      'box',
      'width: 0.4; height: 0.06; depth: 0.04',
      'color: #f59e0b; emissive: #f59e0b; emissiveIntensity: 1.15',
      { position: '0 0.6 0.43' },
    ));
    return group;
  }

  function buildRock(x, z) {
    const group = createEntity('a-entity', { position: `${worldX(x)} 0 ${worldZ(z)}` });
    group.appendChild(prim(
      'dodecahedron',
      'radius: 0.34',
      'color: #b45309; metalness: 0.08; roughness: 0.9; flatShading: true; emissive: #78350f; emissiveIntensity: 0.25',
      { position: '0 0.24 0', rotation: '12 28 6', scale: '1.05 0.72 1.02' },
    ));
    group.appendChild(prim(
      'dodecahedron',
      'radius: 0.16',
      'color: #92400e; metalness: 0.05; roughness: 0.95; flatShading: true',
      { position: '0.22 0.12 0.14', rotation: '30 10 20', scale: '1 0.8 1' },
    ));
    group.appendChild(prim(
      'dodecahedron',
      'radius: 0.11',
      'color: #d97706; metalness: 0.08; roughness: 0.9; flatShading: true; emissive: #b45309; emissiveIntensity: 0.2',
      { position: '-0.2 0.08 -0.14', rotation: '0 40 15' },
    ));
    return group;
  }

  function buildBattery(x, z) {
    const outer = createEntity('a-entity', {
      class: 'battery-outer',
      position: `${worldX(x)} 0.66 ${worldZ(z)}`,
    });

    const inner = createEntity('a-entity', {
      'animation__spin': 'property: rotation; from: 0 0 0; to: 0 360 0; loop: true; dur: 2600; easing: linear',
      'animation__float': 'property: position; from: 0 -0.05 0; to: 0 0.05 0; dir: alternate; loop: true; dur: 1300; easing: easeInOutSine',
    });

    inner.appendChild(prim(
      'cylinder',
      'radius: 0.1; height: 0.28; segmentsRadial: 16',
      'color: #34d399; metalness: 0.4; roughness: 0.3; emissive: #10b981; emissiveIntensity: 1.15',
      { position: '0 0 0' },
    ));
    inner.appendChild(prim(
      'cylinder',
      'radius: 0.05; height: 0.06; segmentsRadial: 12',
      'color: #d1fae5; metalness: 0.5; roughness: 0.25; emissive: #a7f3d0; emissiveIntensity: 1.25',
      { position: '0 0.17 0' },
    ));
    inner.appendChild(prim(
      'cylinder',
      'radius: 0.105; height: 0.04; segmentsRadial: 16',
      'color: #065f46; metalness: 0.6; roughness: 0.4',
      { position: '0 -0.16 0' },
    ));
    inner.appendChild(prim(
      'torus',
      'radius: 0.2; radiusTubular: 0.018; segmentsTubular: 30; segmentsRadial: 10',
      'color: #6ee7b7; emissive: #34d399; emissiveIntensity: 1.4; opacity: 0.85; transparent: true',
      { rotation: '90 0 0' },
    ));
    inner.appendChild(prim(
      'torus',
      'radius: 0.26; radiusTubular: 0.012; segmentsTubular: 30; segmentsRadial: 8',
      'color: #a7f3d0; emissive: #34d399; emissiveIntensity: 1.1; opacity: 0.55; transparent: true',
      { rotation: '90 0 0', position: '0 -0.05 0' },
    ));
    inner.appendChild(prim(
      'sphere',
      'radius: 0.055',
      'color: #bbf7d0; shader: flat',
      { position: '0 0.21 0' },
    ));

    outer.appendChild(inner);
    return { outer, inner };
  }

  function buildRobot() {
    const root = createEntity('a-entity', { class: 'robot-root' });

    const ring = prim(
      'ring',
      'radiusInner: 0.36; radiusOuter: 0.43; segmentsTheta: 40',
      'color: #38bdf8; emissive: #38bdf8; emissiveIntensity: 1.1; opacity: 0.85; transparent: true',
      { rotation: '-90 0 0', position: '0 0.045 0' },
    );
    root.appendChild(ring);

    const shadow = prim(
      'circle',
      'radius: 0.34',
      'color: #020617; opacity: 0.45; transparent: true',
      { rotation: '-90 0 0', position: '0 0.03 0' },
    );
    root.appendChild(shadow);

    const model = createEntity('a-entity', { class: 'robot-model' });

    // Feet
    model.appendChild(prim(
      'box', 'width: 0.24; height: 0.14; depth: 0.34',
      'color: #1e293b; metalness: 0.55; roughness: 0.4',
      { position: '-0.17 0.08 -0.02' },
    ));
    model.appendChild(prim(
      'box', 'width: 0.24; height: 0.14; depth: 0.34',
      'color: #1e293b; metalness: 0.55; roughness: 0.4',
      { position: '0.17 0.08 -0.02' },
    ));
    // Glowing toe strips (front = -Z)
    model.appendChild(prim(
      'box', 'width: 0.16; height: 0.035; depth: 0.03',
      'color: #67e8f9; emissive: #22d3ee; emissiveIntensity: 1.2',
      { position: '-0.17 0.06 -0.195' },
    ));
    model.appendChild(prim(
      'box', 'width: 0.16; height: 0.035; depth: 0.03',
      'color: #67e8f9; emissive: #22d3ee; emissiveIntensity: 1.2',
      { position: '0.17 0.06 -0.195' },
    ));

    // Body
    model.appendChild(prim(
      'box', 'width: 0.62; height: 0.46; depth: 0.5',
      'color: #2563eb; metalness: 0.55; roughness: 0.3; emissive: #1d4ed8; emissiveIntensity: 0.28',
      { position: '0 0.52 0' },
    ));
    // Chest panel
    model.appendChild(prim(
      'box', 'width: 0.38; height: 0.22; depth: 0.04',
      'color: #0ea5e9; metalness: 0.35; roughness: 0.35; emissive: #0ea5e9; emissiveIntensity: 0.75',
      { position: '0 0.52 -0.26' },
    ));
    // Chest core light
    model.appendChild(prim(
      'sphere', 'radius: 0.055',
      'color: #e0f2fe; shader: flat',
      { position: '0 0.52 -0.29' },
    ));
    // Backpack (rear = +Z)
    model.appendChild(prim(
      'box', 'width: 0.4; height: 0.3; depth: 0.18',
      'color: #334155; metalness: 0.55; roughness: 0.45',
      { position: '0 0.54 0.32' },
    ));
    model.appendChild(prim(
      'sphere', 'radius: 0.04',
      'color: #fdba74; shader: flat',
      { position: '0 0.6 0.42' },
    ));
    // Arms
    model.appendChild(prim(
      'box', 'width: 0.15; height: 0.3; depth: 0.17',
      'color: #1d4ed8; metalness: 0.5; roughness: 0.35',
      { position: '-0.39 0.54 0' },
    ));
    model.appendChild(prim(
      'box', 'width: 0.15; height: 0.3; depth: 0.17',
      'color: #1d4ed8; metalness: 0.5; roughness: 0.35',
      { position: '0.39 0.54 0' },
    ));
    // Hands (amber accents)
    model.appendChild(prim(
      'sphere', 'radius: 0.085',
      'color: #fbbf24; metalness: 0.4; roughness: 0.3; emissive: #f59e0b; emissiveIntensity: 0.6',
      { position: '-0.39 0.36 0' },
    ));
    model.appendChild(prim(
      'sphere', 'radius: 0.085',
      'color: #fbbf24; metalness: 0.4; roughness: 0.3; emissive: #f59e0b; emissiveIntensity: 0.6',
      { position: '0.39 0.36 0' },
    ));

    // Head
    model.appendChild(prim(
      'box', 'width: 0.52; height: 0.32; depth: 0.44',
      'color: #cbd5e1; metalness: 0.65; roughness: 0.28; emissive: #64748b; emissiveIntensity: 0.12',
      { position: '0 0.92 0' },
    ));
    // Visor (front = -Z)
    model.appendChild(prim(
      'box', 'width: 0.42; height: 0.17; depth: 0.05',
      'color: #0b1226; metalness: 0.3; roughness: 0.25; emissive: #0f172a; emissiveIntensity: 0.4',
      { position: '0 0.92 -0.215' },
    ));
    // Eyes
    model.appendChild(prim(
      'box', 'width: 0.075; height: 0.075; depth: 0.03',
      'color: #ecfeff; shader: flat',
      { position: '-0.1 0.925 -0.248' },
    ));
    model.appendChild(prim(
      'box', 'width: 0.075; height: 0.075; depth: 0.03',
      'color: #ecfeff; shader: flat',
      { position: '0.1 0.925 -0.248' },
    ));
    // Ears
    model.appendChild(prim(
      'cylinder', 'radius: 0.085; height: 0.07; segmentsRadial: 16',
      'color: #f59e0b; metalness: 0.5; roughness: 0.3; emissive: #d97706; emissiveIntensity: 0.4',
      { position: '-0.3 0.92 0', rotation: '0 0 90' },
    ));
    model.appendChild(prim(
      'cylinder', 'radius: 0.085; height: 0.07; segmentsRadial: 16',
      'color: #f59e0b; metalness: 0.5; roughness: 0.3; emissive: #d97706; emissiveIntensity: 0.4',
      { position: '0.3 0.92 0', rotation: '0 0 90' },
    ));
    // Antenna
    model.appendChild(prim(
      'cylinder', 'radius: 0.025; height: 0.2; segmentsRadial: 8',
      'color: #94a3b8; metalness: 0.7; roughness: 0.3',
      { position: '0 1.18 0.04' },
    ));
    model.appendChild(prim(
      'sphere', 'radius: 0.075',
      'color: #fde68a; shader: flat',
      { position: '0 1.31 0.04' },
    ));

    // Forward arrow on the floor (front = -Z)
    model.appendChild(prim(
      'cone', 'radiusBottom: 0.11; radiusTop: 0; height: 0.24; segmentsRadial: 12',
      'color: #fbbf24; shader: flat',
      { position: '0 0.14 -0.66', rotation: '-90 0 0' },
    ));
    model.appendChild(prim(
      'box', 'width: 0.12; height: 0.035; depth: 0.16',
      'color: #fbbf24; emissive: #f59e0b; emissiveIntensity: 1.2',
      { position: '0 0.14 -0.5' },
    ));

    root.appendChild(model);
    return { root, model, ring };
  }

  function resetRobotToStart() {
    if (!robotRoot || !robotModel || !level) return;
    const pos = robotRoot.object3D.position;
    pos.set(worldX(level.start.x), 0, worldZ(level.start.z));
    robotAngle = directionToRotationY(level.start.dir);
    robotModel.object3D.rotation.set(0, robotAngle, 0);
    robotModel.object3D.position.set(0, 0, 0);
    if (robotRing) {
      robotRing.setAttribute('material', 'color', '#38bdf8');
      robotRing.setAttribute('material', 'emissive', '#38bdf8');
    }
  }

  function buildArena(newLevel) {
    stopAnimations();
    level = newLevel;
    batteryEls = new Map();
    rootEl.innerHTML = '';

    const arena = createEntity('a-entity', { class: 'arena-group' });
    const isTabletop = surfaceMode === 'tabletop';

    if (isTabletop) {
      // Real-world tabletop: transparent floor that only catches soft shadows.
      arena.appendChild(createEntity('a-entity', {
        'shadow-catcher': `width: ${GRID_SIZE + 1.4}; height: ${GRID_SIZE + 1.4}; opacity: 0.36`,
        position: '0 0.002 0',
      }));
    } else {
      // Simulator cyber base plate
      arena.appendChild(prim(
        'box',
        `width: ${GRID_SIZE + 0.56}; height: 0.16; depth: ${GRID_SIZE + 0.56}`,
        'color: #0b1226; metalness: 0.45; roughness: 0.5; emissive: #0b1226; emissiveIntensity: 0.25',
        { position: '0 -0.11 0' },
      ));

      // Neon border strips
      const stripMat = 'color: #22d3ee; emissive: #22d3ee; emissiveIntensity: 0.9; opacity: 0.7; transparent: true';
      arena.appendChild(prim('box', 'width: 5.62; height: 0.035; depth: 0.045', stripMat, { position: '0 -0.015 -2.79' }));
      arena.appendChild(prim('box', 'width: 5.62; height: 0.035; depth: 0.045', stripMat, { position: '0 -0.015 2.79' }));
      arena.appendChild(prim('box', 'width: 0.045; height: 0.035; depth: 5.62', stripMat, { position: '-2.79 -0.015 0' }));
      arena.appendChild(prim('box', 'width: 0.045; height: 0.035; depth: 5.62', stripMat, { position: '2.79 -0.015 0' }));
    }

    gridGroup = createEntity('a-entity', { class: 'tabletop-grid', visible: String(gridVisible) });
    if (isTabletop) {
      // Subtle outer boundary frame + thin cell rings so the real table shines through.
      const edgeMat = 'color: #22d3ee; shader: flat; opacity: 0.42; transparent: true';
      gridGroup.appendChild(prim('box', 'width: 5.08; height: 0.008; depth: 0.025', edgeMat, { position: '0 0.006 -2.53' }));
      gridGroup.appendChild(prim('box', 'width: 5.08; height: 0.008; depth: 0.025', edgeMat, { position: '0 0.006 2.53' }));
      gridGroup.appendChild(prim('box', 'width: 0.025; height: 0.008; depth: 5.08', edgeMat, { position: '-2.53 0.006 0' }));
      gridGroup.appendChild(prim('box', 'width: 0.025; height: 0.008; depth: 5.08', edgeMat, { position: '2.53 0.006 0' }));
    }

    // Tiles + objects
    for (let z = 0; z < GRID_SIZE; z += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const cell = level.grid[z][x];
        if (isTabletop) {
          // Subtle cell outline ring on the physical table
          gridGroup.appendChild(prim(
            'ring',
            'radiusInner: 0.41; radiusOuter: 0.445; segmentsTheta: 4',
            'color: #38bdf8; shader: flat; opacity: 0.24; transparent: true',
            { position: `${worldX(x)} 0.005 ${worldZ(z)}`, rotation: '-90 45 0' },
          ));
          // Invisible raycast plane for Free-Build Sandbox tapping
          arena.appendChild(prim(
            'plane',
            'width: 0.96; height: 0.96',
            'opacity: 0; transparent: true; depthWrite: false',
            {
              class: 'cell-hit',
              'data-cell-x': String(x),
              'data-cell-z': String(z),
              position: `${worldX(x)} 0.015 ${worldZ(z)}`,
              rotation: '-90 0 0',
            },
          ));
        } else {
          const shade = (x + z) % 2 === 0 ? '#13203d' : '#0e172d';
          arena.appendChild(prim(
            'box',
            'width: 0.93; height: 0.1; depth: 0.93',
            `color: ${shade}; metalness: 0.35; roughness: 0.55; emissive: #0b1226; emissiveIntensity: 0.2`,
            { position: `${worldX(x)} -0.045 ${worldZ(z)}` },
          ));
        }

        if (cell === CELL.WALL) {
          const wall = buildWall(x, z);
          if (isTabletop) {
            wall.setAttribute('cast-shadow-tree', '');
            wall.appendChild(prim('circle', 'radius: 0.48', 'color: #020617; opacity: 0.28; transparent: true', { rotation: '-90 0 0', position: '0 0.004 0' }));
          }
          arena.appendChild(wall);
        } else if (cell === CELL.ROCK) {
          const rock = buildRock(x, z);
          if (isTabletop) {
            rock.setAttribute('cast-shadow-tree', '');
            rock.appendChild(prim('circle', 'radius: 0.38', 'color: #020617; opacity: 0.3; transparent: true', { rotation: '-90 0 0', position: '0 0.004 0' }));
          }
          arena.appendChild(rock);
        } else if (cell === CELL.BATTERY) {
          const { outer, inner } = buildBattery(x, z);
          if (isTabletop) outer.setAttribute('cast-shadow-tree', '');
          arena.appendChild(outer);
          batteryEls.set(`${x},${z}`, { outer, inner });
        }
      }
    }

    if (isTabletop) arena.appendChild(gridGroup);

    const robot = buildRobot();
    robotRoot = robot.root;
    robotModel = robot.model;
    robotRing = robot.ring;
    if (isTabletop) robotRoot.setAttribute('cast-shadow-tree', '');
    arena.appendChild(robotRoot);

    rootEl.appendChild(arena);
    resetRobotToStart();
  }

  function setGridVisible(visible) {
    gridVisible = Boolean(visible);
    if (gridGroup) gridGroup.setAttribute('visible', String(gridVisible));
  }

  function reset(newLevel) {
    buildArena(newLevel);
  }

  function moveRobot(from, to, duration = 420) {
    if (!robotRoot) return Promise.resolve(false);
    const startPos = new THREE.Vector3(worldX(from.x), 0, worldZ(from.z));
    const endPos = new THREE.Vector3(worldX(to.x), 0, worldZ(to.z));
    const pos = robotRoot.object3D.position;
    return tween(duration, (p) => {
      pos.lerpVectors(startPos, endPos, p);
    }, easeInOutQuad);
  }

  function jumpRobot(from, to, duration = 560) {
    if (!robotRoot) return Promise.resolve(false);
    const startPos = new THREE.Vector3(worldX(from.x), 0, worldZ(from.z));
    const endPos = new THREE.Vector3(worldX(to.x), 0, worldZ(to.z));
    const pos = robotRoot.object3D.position;
    return tween(duration, (p) => {
      pos.lerpVectors(startPos, endPos, p);
      pos.y = Math.sin(Math.PI * p) * 0.95;
    }, easeInOutQuad).then((completed) => {
      pos.y = 0;
      return completed;
    });
  }

  function rotateRobot(fromDir, toDir, duration = 320) {
    if (!robotModel) return Promise.resolve(false);
    const delta = (toDir - fromDir + 4) % 4;
    const startAngle = robotAngle;
    const targetAngle = startAngle + (delta === 1 ? -Math.PI / 2 : Math.PI / 2);
    return tween(duration, (p) => {
      robotModel.object3D.rotation.y = startAngle + (targetAngle - startAngle) * p;
    }, easeInOutCubic).then((completed) => {
      robotAngle = targetAngle;
      return completed;
    });
  }

  function bumpRobot(dir, duration = 340) {
    if (!robotRoot) return Promise.resolve(false);
    const [dx, dz] = DIR_VECTORS[dir];
    const base = robotRoot.object3D.position.clone();
    base.y = 0;
    const offset = new THREE.Vector3(dx, 0, dz);
    if (robotRing) {
      robotRing.setAttribute('material', 'color', '#ef4444');
      robotRing.setAttribute('material', 'emissive', '#ef4444');
    }
    return tween(duration, (p) => {
      const k = Math.sin(Math.PI * p) * 0.16;
      robotRoot.object3D.position.copy(base).addScaledVector(offset, k);
    }, easeOutCubic).then((completed) => {
      robotRoot.object3D.position.copy(base);
      if (robotRing) {
        robotRing.setAttribute('material', 'color', '#38bdf8');
        robotRing.setAttribute('material', 'emissive', '#38bdf8');
      }
      return completed;
    });
  }

  function collectBattery(x, z, duration = 240) {
    const entry = batteryEls.get(`${x},${z}`);
    if (!entry || !entry.outer || !entry.outer.object3D) return Promise.resolve(false);
    const outer = entry.outer;
    const basePos = outer.object3D.position.clone();
    const particles = [];
    const colors = ['#6ee7b7', '#fde68a', '#67e8f9', '#bbf7d0'];

    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      const color = colors[i % colors.length];
      const particle = prim(
        'sphere',
        'radius: 0.04',
        `color: ${color}; shader: flat`,
        { position: '0 0 0' },
      );
      outer.appendChild(particle);
      particles.push({
        el: particle,
        dir: new THREE.Vector3(
          Math.cos(angle) * (0.55 + Math.random() * 0.35),
          0.35 + Math.random() * 0.6,
          Math.sin(angle) * (0.55 + Math.random() * 0.35),
        ),
      });
    }

    return tween(duration, (p) => {
      const rise = Math.sin(p * Math.PI);
      const shrink = p > 0.5 ? Math.max(0.001, 1 - (p - 0.5) / 0.5) : 1;
      const s = (1 + 0.55 * rise) * shrink;
      outer.object3D.scale.setScalar(Math.max(0.001, s));
      outer.object3D.position.y = basePos.y + 0.55 * p;

      const spread = easeOutCubic(p);
      for (const particle of particles) {
        const child = particle.el.object3D;
        if (!child) continue;
        child.position.copy(particle.dir).multiplyScalar(spread * 0.7);
        child.scale.setScalar(Math.max(0.001, 1 - p));
      }
    }, easeOutCubic).then((completed) => {
      outer.object3D.visible = false;
      return completed;
    });
  }

  return {
    sceneEl,
    rootEl,
    reset,
    stopAnimations,
    moveRobot,
    jumpRobot,
    rotateRobot,
    bumpRobot,
    collectBattery,
    setGridVisible,
    getLevel: () => level,
    getRobotWorldPosition: () => (robotRoot ? robotRoot.object3D.position.clone() : null),
  };
}

/* ========================================================================== */
/* DOM references & app state                                                 */
/* ========================================================================== */

const els = {
  appShell: $('app'),
  bootScreen: $('boot-screen'),
  simScene: $('sim-scene'),
  arScene: $('ar-scene'),
  xrScene: $('xr-scene'),
  simPane: $('sim-pane'),
  arPane: $('ar-pane'),
  xrPane: $('xr-pane'),
  camFallbackVideo: $('cam-fallback-video'),
  simRoot: $('sim-root'),
  arRoot: $('ar-root'),
  xrRoot: $('xr-root'),
  xrAnchor: $('xr-anchor'),
  xrReticle: $('xr-reticle'),
  arTarget: $('ar-target'),
  arOverlay: $('ar-overlay'),
  arStatusText: $('ar-status-text'),
  arIntro: $('ar-intro'),
  introStartBtn: $('intro-start-btn'),
  introCardBtn: $('intro-card-btn'),
  introSimBtn: $('intro-sim-btn'),
  introHttpsNote: $('intro-https-note'),
  tabletopControls: $('tabletop-controls'),
  xrPlaceBtn: $('xr-place-btn'),
  xrPlaceLabel: $('xr-place-label'),
  arScaleDown: $('ar-scale-down'),
  arScaleUp: $('ar-scale-up'),
  arRotateBtn: $('ar-rotate-btn'),
  arGridBtn: $('ar-grid-btn'),
  sandboxToggleBtn: $('sandbox-toggle-btn'),
  arCardModeBtn: $('ar-card-mode-btn'),
  sandboxBar: $('sandbox-bar'),
  workspace: $('workspace'),
  workspaceToggleBtn: $('workspace-toggle-btn'),
  workspaceToggleLabel: $('workspace-toggle-label'),
  workspaceMiniRun: $('workspace-mini-run'),
  simHint: $('sim-hint'),
  levelBtn: $('level-btn'),
  levelNumber: $('level-number'),
  levelTitle: $('level-title'),
  levelStarsMini: $('level-stars-mini'),
  batteryCounter: $('battery-counter'),
  batteryCollected: $('battery-collected'),
  batteryTotal: $('battery-total'),
  modeSimBtn: $('mode-sim'),
  modeArBtn: $('mode-ar'),
  muteBtn: $('mute-btn'),
  downloadMarker: $('download-marker'),
  missionLevelNumber: $('mission-level-number'),
  missionTitle: $('mission-title'),
  levelHint: $('level-hint'),
  levelPar: $('level-par'),
  workspacePar: $('workspace-par'),
  conceptChip: $('concept-chip'),
  palette: $('palette'),
  repeatModeChip: $('repeat-mode-chip'),
  repeatModeLabel: $('repeat-mode-label'),
  closeRepeatBtn: $('close-repeat-btn'),
  programQueue: $('program-queue'),
  blockCount: $('block-count'),
  clearBtn: $('clear-btn'),
  runBtn: $('run-btn'),
  resetBtn: $('reset-btn'),
  levelModal: $('level-modal'),
  levelList: $('level-list'),
  winModal: $('win-modal'),
  winTitle: $('win-title'),
  winMessage: $('win-message'),
  winStars: $('win-stars'),
  winBlocks: $('win-blocks'),
  winPar: $('win-par'),
  winBatteries: $('win-batteries'),
  winNextBtn: $('win-next-btn'),
  winRetryBtn: $('win-retry-btn'),
  confettiLayer: $('confetti-layer'),
  toastContainer: $('toast-container'),
};

const state = {
  level: getLevelById(1),
  mode: 'sim',
  arBackend: 'xr', // 'xr' | 'cam' | 'card'
  xrSupported: false,
  xrPlaced: false,
  tabletopScale: 0.12,
  tabletopRotationY: 0,
  gridVisible: true,
  sandboxActive: false,
  sandboxTool: 'battery',
  workspaceCollapsed: false,
  running: false,
  program: [],
  nextId: 1,
  openRepeatIds: [],
  progress: loadProgress(),
  arStarted: false,
  arReady: false,
  arTracking: false,
  arFoundOnce: false,
  introOpen: false,
  failedNodeId: null,
  lastState: null,
};

const sound = new SoundEngine({ muted: state.progress.soundMuted });
const interpreter = new Interpreter({ stepMs: STEP_MS });
let simRenderer = null;
let arRenderer = null;
let xrRenderer = null;
let camFallbackStream = null;
let winModalTimer = null;
let pendingNextLevelId = null;
let arStartTimer = null;

function activeArRenderer() {
  return state.arBackend === 'card' ? arRenderer : xrRenderer;
}

function saveProgress() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  } catch (error) {
    console.warn('Could not save progress', error);
  }
}

/* ========================================================================== */
/* Toasts                                                                     */
/* ========================================================================== */

function showToast(message, type = 'info', icon = 'info', duration = 3400) {
  if (!els.toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(message)}</span>`;
  els.toastContainer.appendChild(toast);
  refreshIcons();

  while (els.toastContainer.children.length > 3) {
    els.toastContainer.firstElementChild.remove();
  }

  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 280);
  };
  const timer = setTimeout(remove, duration);
  toast.addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  }, { once: true });
}

/* ========================================================================== */
/* Level header / select modal                                                */
/* ========================================================================== */

function updateBatteryUI(collected, total = countBatteries(state.level.grid)) {
  els.batteryCollected.textContent = String(Math.max(0, Math.min(collected, total)));
  els.batteryTotal.textContent = String(total);
  els.batteryCounter.classList.remove('bump');
  if (collected > 0) {
    // Restart the bump animation.
    void els.batteryCounter.offsetWidth;
    els.batteryCounter.classList.add('bump');
  }
}

function resetBatteryUI() {
  els.batteryCollected.textContent = '0';
  els.batteryTotal.textContent = String(countBatteries(state.level.grid));
  els.batteryCounter.classList.remove('bump');
}

function updateLevelStarsMini() {
  const stars = state.progress.stars[state.level.id] || 0;
  els.levelStarsMini.innerHTML = starIconsHtml(stars);
  refreshIcons();
}

function renderLevelHeader() {
  const lvl = state.level;
  els.levelNumber.textContent = String(lvl.id);
  els.levelTitle.textContent = lvl.title;
  els.missionLevelNumber.textContent = String(lvl.id);
  els.missionTitle.textContent = lvl.title;
  els.levelHint.textContent = lvl.hint;
  els.levelPar.textContent = String(lvl.par);
  els.workspacePar.textContent = String(lvl.par);
  els.conceptChip.textContent = lvl.concept;
  els.batteryTotal.textContent = String(countBatteries(lvl.grid));
  updateLevelStarsMini();
  document.title = `كود بوت AR — المستوى ${lvl.id}: ${lvl.title}`;
}

function renderLevelList() {
  const unlocked = state.progress.maxUnlockedLevel;
  els.levelList.innerHTML = LEVELS.map((lvl) => {
    const stars = state.progress.stars[lvl.id] || 0;
    const locked = lvl.id > unlocked;
    const current = lvl.id === state.level.id;
    const subtitle = locked
      ? 'أكمل المستوى السابق لفتحه'
      : `${lvl.concept} • الحد الأمثل: ${lvl.par} كتل`;
    const side = locked
      ? '<span class="level-lock"><i data-lucide="lock"></i></span>'
      : `<span class="level-stars">${starIconsHtml(stars)}</span>
         <span class="level-par-badge">${current ? 'الحالي' : stars ? 'مكتمل' : 'متاح'}</span>`;
    return `
      <button class="level-card ${locked ? 'is-locked' : ''} ${current ? 'is-current' : ''}"
        type="button" data-level-id="${lvl.id}" ${locked ? 'aria-disabled="true"' : ''}>
        <span class="level-num">${lvl.id}</span>
        <span class="level-info">
          <strong>${escapeHtml(lvl.title)}</strong>
          <small>${escapeHtml(subtitle)}</small>
        </span>
        <span class="level-side">${side}</span>
      </button>`;
  }).join('');
  refreshIcons();
}

function openLevelModal() {
  renderLevelList();
  els.levelModal.classList.remove('hidden');
}

function closeModal(modalEl) {
  if (modalEl) modalEl.classList.add('hidden');
}

/* ========================================================================== */
/* Program queue rendering                                                    */
/* ========================================================================== */

const COMMAND_LABELS = {
  forward: { label: 'تحرك للأمام', icon: 'arrow-up' },
  right: { label: 'دوران لليمين', icon: 'rotate-cw' },
  left: { label: 'دوران لليسار', icon: 'rotate-ccw' },
  jump: { label: 'اقفز', icon: 'chevrons-up' },
};

function generateId() {
  const id = state.nextId;
  state.nextId += 1;
  return id;
}

function sanitizeOpenStack() {
  let nodes = state.program;
  const cleaned = [];
  for (const id of state.openRepeatIds) {
    const node = nodes.find((n) => n.id === id && n.type === 'repeat');
    if (!node) break;
    cleaned.push(id);
    nodes = node.children;
  }
  state.openRepeatIds = cleaned;
}

function getOpenParentList() {
  sanitizeOpenStack();
  let nodes = state.program;
  for (const id of state.openRepeatIds) {
    const node = nodes.find((n) => n.id === id && n.type === 'repeat');
    if (!node) break;
    nodes = node.children;
  }
  return nodes;
}

function pruneEmptyRepeats(nodes) {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.type === 'repeat') {
      node.children = pruneEmptyRepeats(node.children || []);
      if (node.children.length === 0) nodes.splice(i, 1);
    }
  }
  return nodes;
}

function finalizeOpenRepeats() {
  state.openRepeatIds = [];
  state.program = pruneEmptyRepeats(state.program);
}

function renderProgramNodes(nodes) {
  return nodes.map((node, index) => {
    if (node.type === 'repeat') {
      const isOpen = state.openRepeatIds.includes(node.id);
      return `
        <div class="prog-item prog-repeat ${isOpen ? 'is-open-group' : ''}" data-block-id="${node.id}" data-repeat="true" role="group" aria-label="كرر ${node.count} مرات">
          <div class="repeat-head" role="button" tabindex="0" title="انقر لحذف كتلة التكرار كاملة">
            <span class="block-index">${index + 1}</span>
            <span class="block-icon"><i data-lucide="repeat"></i></span>
            <span class="repeat-label">كرر</span>
            <button class="repeat-count" type="button" data-action="cycle-count" title="اضغط لتغيير عدد التكرار (2-5)">×${node.count}</button>
            <span class="repeat-label">مرات</span>
            ${isOpen ? '<span class="repeat-open-badge">مفتوح</span>' : ''}
            <button class="block-remove" type="button" data-action="remove-node" aria-label="حذف كتلة التكرار"><i data-lucide="x"></i></button>
          </div>
          <div class="repeat-children">${node.children.length ? renderProgramNodes(node.children) : ''}</div>
        </div>`;
    }
    const info = COMMAND_LABELS[node.type] || { label: node.type, icon: 'help-circle' };
    return `
      <div class="prog-item prog-atomic prog-${node.type}" data-block-id="${node.id}" role="button" tabindex="0" title="انقر لحذف هذا الأمر" aria-label="${info.label}">
        <span class="block-index">${index + 1}</span>
        <span class="block-icon"><i data-lucide="${info.icon}"></i></span>
        <span class="block-label">${info.label}</span>
        <button class="block-remove" type="button" data-action="remove-node" aria-label="حذف الأمر"><i data-lucide="x"></i></button>
      </div>`;
  }).join('');
}

function updateRepeatChip() {
  sanitizeOpenStack();
  if (!state.openRepeatIds.length) {
    els.repeatModeChip.classList.add('hidden');
    return;
  }
  let nodes = state.program;
  let deepest = null;
  for (const id of state.openRepeatIds) {
    const node = nodes.find((n) => n.id === id && n.type === 'repeat');
    if (!node) break;
    deepest = node;
    nodes = node.children;
  }
  const depth = state.openRepeatIds.length;
  const countText = deepest ? ` ×${deepest.count}` : '';
  const depthText = depth > 1 ? ` (مستوى ${depth})` : '';
  els.repeatModeLabel.textContent = `داخل التكرار${countText}${depthText}`;
  els.repeatModeChip.classList.remove('hidden');
}

function updateEditingLock() {
  const locked = state.running;
  els.palette.querySelectorAll('.cmd-btn').forEach((btn) => {
    btn.disabled = locked;
  });
  els.clearBtn.disabled = locked || state.program.length === 0;
  els.closeRepeatBtn.disabled = locked;
  els.programQueue.classList.toggle('is-locked', locked);
}

function updateRunButton() {
  if (state.running) {
    els.runBtn.classList.add('is-stop');
    els.runBtn.innerHTML = '<i data-lucide="square"></i><span id="run-label">إيقاف وإعادة الضبط</span>';
    els.runBtn.setAttribute('aria-label', 'إيقاف تشغيل البرنامج وإعادة الضبط');
    els.runBtn.title = 'إيقاف التنفيذ وإعادة الروبوت إلى البداية';
    if (els.workspaceMiniRun) {
      els.workspaceMiniRun.classList.add('is-stop');
      els.workspaceMiniRun.innerHTML = '<i data-lucide="square"></i><span>إيقاف</span>';
    }
  } else {
    els.runBtn.classList.remove('is-stop');
    els.runBtn.innerHTML = '<i data-lucide="play"></i><span id="run-label">تشغيل البرنامج</span>';
    els.runBtn.setAttribute('aria-label', 'تشغيل البرنامج');
    els.runBtn.title = 'تشغيل البرنامج';
    if (els.workspaceMiniRun) {
      els.workspaceMiniRun.classList.remove('is-stop');
      els.workspaceMiniRun.innerHTML = '<i data-lucide="play"></i><span>تشغيل</span>';
    }
  }
  refreshIcons();
}

function renderQueue({ scrollToEnd = false } = {}) {
  sanitizeOpenStack();
  if (!state.program.length) {
    els.programQueue.innerHTML = EMPTY_QUEUE_HTML;
  } else {
    els.programQueue.innerHTML = renderProgramNodes(state.program);
  }
  refreshIcons();
  els.blockCount.textContent = String(countBlocks(state.program));
  updateRepeatChip();
  updateEditingLock();
  if (scrollToEnd) els.programQueue.scrollTop = els.programQueue.scrollHeight;
}

function clearHighlight() {
  els.programQueue.querySelectorAll('.prog-item.is-active').forEach((el) => el.classList.remove('is-active'));
}

function applyHighlight(nodeId, ancestors = []) {
  clearHighlight();
  if (nodeId == null) return;
  const ids = new Set([nodeId, ...ancestors.filter((id) => id != null)]);
  for (const id of ids) {
    const el = els.programQueue.querySelector(`[data-block-id="${id}"]`);
    if (el) el.classList.add('is-active');
  }
}

function clearFailedBlock() {
  state.failedNodeId = null;
  els.programQueue.querySelectorAll('.prog-item.is-failed').forEach((el) => el.classList.remove('is-failed'));
}

function markFailedBlock(nodeId) {
  clearFailedBlock();
  const target = nodeId != null
    ? els.programQueue.querySelector(`[data-block-id="${nodeId}"]`)
    : els.programQueue.querySelector('.prog-item.is-active');
  if (target) {
    target.classList.add('is-failed');
    state.failedNodeId = nodeId != null ? nodeId : null;
  }
}

/* ========================================================================== */
/* Program editing                                                            */
/* ========================================================================== */

function addAtomicCommand(type) {
  if (state.running) return;
  if (!COMMAND_LABELS[type]) return;
  clearFailedBlock();
  const list = getOpenParentList();
  list.push({ id: generateId(), type });
  renderQueue({ scrollToEnd: true });
  sound.click();
}

function addRepeatGroup() {
  if (state.running) return;
  if (state.openRepeatIds.length >= MAX_REPEAT_DEPTH) {
    showToast('لا يمكن تكرار التكرار أكثر من 4 مستويات!', 'warning', 'triangle-alert');
    sound.error();
    return;
  }
  clearFailedBlock();
  const list = getOpenParentList();
  const node = { id: generateId(), type: 'repeat', count: 2, children: [] };
  list.push(node);
  state.openRepeatIds.push(node.id);
  renderQueue({ scrollToEnd: true });
  sound.click();
}

function closeInnermostRepeat() {
  if (state.running || !state.openRepeatIds.length) return;
  state.openRepeatIds.pop();
  state.program = pruneEmptyRepeats(state.program);
  sanitizeOpenStack();
  renderQueue();
  sound.click();
}

function findNodeById(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.type === 'repeat') {
      const found = findNodeById(node.children || [], id);
      if (found) return found;
    }
  }
  return null;
}

function removeNodeById(nodes, id) {
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.id === id) {
      nodes.splice(i, 1);
      return true;
    }
    if (node.type === 'repeat' && removeNodeById(node.children || [], id)) {
      return true;
    }
  }
  return false;
}

function removeNodeByIdAndClean(id) {
  if (state.running) return;
  clearFailedBlock();
  removeNodeById(state.program, id);
  state.openRepeatIds = state.openRepeatIds.filter((openId) => openId !== id);
  state.program = pruneEmptyRepeats(state.program);
  sanitizeOpenStack();
  renderQueue();
  sound.click();
}

function cycleRepeatCount(id) {
  if (state.running) return;
  const node = findNodeById(state.program, id);
  if (!node || node.type !== 'repeat') return;
  node.count = node.count >= 5 ? 2 : node.count + 1;
  renderQueue();
  sound.click();
}

function clearProgram() {
  if (state.running) return;
  if (!state.program.length) return;
  state.program = [];
  state.openRepeatIds = [];
  clearTimeout(winModalTimer);
  clearFailedBlock();
  clearHighlight();
  renderQueue();
  restoreStartVisuals();
  sound.click();
}

/* ========================================================================== */
/* Icons / mute / modal UI                                                    */
/* ========================================================================== */

function updateMuteButton() {
  const muted = state.progress.soundMuted;
  els.muteBtn.innerHTML = `<i data-lucide="${muted ? 'volume-x' : 'volume-2'}"></i>`;
  els.muteBtn.classList.toggle('is-muted', muted);
  els.muteBtn.title = muted ? 'تشغيل الصوت' : 'كتم الصوت';
  els.muteBtn.setAttribute('aria-label', muted ? 'تشغيل الصوت' : 'كتم الصوت');
  refreshIcons();
}

function toggleMute() {
  state.progress.soundMuted = !state.progress.soundMuted;
  sound.setMuted(state.progress.soundMuted);
  saveProgress();
  updateMuteButton();
  if (!state.progress.soundMuted) {
    sound.unlock();
    sound.click();
  }
}

/* ========================================================================== */
/* Simulation reset & level loading                                           */
/* ========================================================================== */

function cancelPendingWinModal() {
  if (winModalTimer) {
    clearTimeout(winModalTimer);
    winModalTimer = null;
  }
}

function resetArenaVisuals() {
  simRenderer.reset(state.level);
  arRenderer.reset(state.level);
  xrRenderer?.reset(state.level);
  resetBatteryUI();
  state.lastState = null;
  clearHighlight();
  clearFailedBlock();
}

function restoreStartVisuals() {
  simRenderer.reset(state.level);
  arRenderer.reset(state.level);
  xrRenderer?.reset(state.level);
  resetBatteryUI();
  state.lastState = null;
  clearHighlight();
  clearFailedBlock();
}

function abortCurrentRun() {
  cancelPendingWinModal();
  if (state.running) {
    interpreter.abort();
    state.running = false;
  }
  updateRunButton();
  updateEditingLock();
  clearHighlight();
  clearFailedBlock();
}

function resetSimulation({ notify = false } = {}) {
  abortCurrentRun();
  restoreStartVisuals();
  if (notify) {
    showToast('تمت إعادة الضبط! الروبوت جاهز من جديد.', 'info', 'rotate-ccw', 2400);
  }
}

function loadLevel(levelId, { announce = true } = {}) {
  abortCurrentRun();
  state.level = getLevelById(levelId);
  state.program = [];
  state.openRepeatIds = [];
  state.nextId = 1;
  closeModal(els.levelModal);
  closeModal(els.winModal);
  renderLevelHeader();
  renderQueue();
  resetArenaVisuals();
  updateRunButton();
  updateEditingLock();
  if (announce) {
    showToast(`المستوى ${state.level.id}: ${state.level.title}`, 'info', 'flag', 2600);
  }
  sound.click();
}

/* ========================================================================== */
/* Program execution                                                          */
/* ========================================================================== */

async function handleRunClick() {
  sound.unlock();

  if (state.running) {
    interpreter.abort();
    state.running = false;
    cancelPendingWinModal();
    updateRunButton();
    updateEditingLock();
    clearHighlight();
    clearFailedBlock();
    restoreStartVisuals();
    showToast('تم إيقاف التشغيل وإعادة الروبوت إلى نقطة البداية.', 'info', 'square', 2500);
    return;
  }

  cancelPendingWinModal();
  finalizeOpenRepeats();
  renderQueue();

  const validation = validateProgram(state.program);
  if (!validation.valid) {
    showToast(validation.error, 'warning', 'triangle-alert');
    sound.error();
    return;
  }

  state.running = true;
  state.failedNodeId = null;
  clearFailedBlock();
  clearHighlight();
  updateRunButton();
  updateEditingLock();

  const renderer = state.mode === 'ar' ? activeArRenderer() : simRenderer;
  const levelAtRun = state.level;

  const callbacks = {
    onStart({ state: snapshot }) {
      updateBatteryUI(0, snapshot.total);
      state.lastState = snapshot;
    },

    onHighlight(nodeId, ancestors) {
      applyHighlight(nodeId, ancestors);
    },

    onState(snapshot) {
      state.lastState = snapshot;
    },

    onCollect({ collected, total }) {
      updateBatteryUI(collected, total);
    },

    onCollision({ reason, message, nodeId }) {
      state.running = false;
      markFailedBlock(nodeId);
      updateRunButton();
      updateEditingLock();
      showToast(message || 'حدث تصادم! صحّح البرنامج وحاول مرة أخرى.', 'error', 'circle-alert', 4400);
    },

    onIncomplete(result) {
      state.running = false;
      updateRunButton();
      updateEditingLock();
      clearHighlight();
      if (result.collected < result.total) {
        showToast('انتهت الأوامر قبل جمع كل البطاريات! عدّل البرنامج وحاول مجدداً.', 'warning', 'battery-warning', 4400);
      } else {
        showToast('انتهت الأوامر. حاول مرة أخرى!', 'warning', 'battery-warning', 3600);
      }
      sound.error();
    },

    onWin(result) {
      state.running = false;
      state.lastState = result.state;
      updateRunButton();
      updateEditingLock();

      const levelId = levelAtRun.id;
      const previousStars = state.progress.stars[levelId] || 0;
      if (result.stars > previousStars) {
        state.progress.stars[levelId] = result.stars;
      }
      if (levelId < LEVELS.length) {
        state.progress.maxUnlockedLevel = Math.max(
          state.progress.maxUnlockedLevel,
          Math.min(LEVELS.length, levelId + 1),
        );
      }
      saveProgress();
      updateLevelStarsMini();
      sound.victory();

      cancelPendingWinModal();
      winModalTimer = setTimeout(() => {
        winModalTimer = null;
        if (state.level.id !== levelId) return;
        showWinModal({ ...result, levelId });
      }, 500);
    },

    onInvalid(error) {
      state.running = false;
      updateRunButton();
      updateEditingLock();
      showToast(error || 'البرنامج غير صالح.', 'warning', 'triangle-alert');
      sound.error();
    },
  };

  try {
    await interpreter.run({
      program: state.program,
      level: levelAtRun,
      renderer,
      sound,
      callbacks,
    });
  } catch (error) {
    console.error('Interpreter crashed', error);
    if (state.running) {
      state.running = false;
      updateRunButton();
      updateEditingLock();
    }
    showToast('حدث خطأ غير متوقع أثناء تنفيذ البرنامج. حاول مرة أخرى.', 'error', 'circle-alert');
  }
}

/* ========================================================================== */
/* Win modal                                                                  */
/* ========================================================================== */

const WIN_MESSAGES = {
  3: 'أداء مثالي! استخدمت أقل عدد ممكن من الكتل وبرمجت الروبوت بذكاء.',
  2: 'أحسنت! يمكنك الحصول على 3 نجوم باستخدام كتل أقل (الحد الأمثل: PAR كتل).',
  1: 'مهمة ناجحة! جرّب تحسين برنامجك وتقليل عدد الكتل لتحصل على نجوم أكثر.',
};

function spawnConfetti(stars = 3) {
  const layer = els.confettiLayer;
  if (!layer) return;
  layer.innerHTML = '';
  const count = stars === 3 ? 38 : stars === 2 ? 26 : 16;
  const colors = ['#22c55e', '#22d3ee', '#f59e0b', '#a855f7', '#3b82f6', '#f472b6', '#fde047'];
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.setProperty('--x', `${5 + Math.random() * 90}%`);
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 190}px`);
    piece.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty('--dur', `${1.5 + Math.random() * 1.3}s`);
    piece.style.setProperty('--delay', `${Math.random() * 0.35}s`);
    piece.style.setProperty('--c', colors[i % colors.length]);
    layer.appendChild(piece);
    setTimeout(() => piece.remove(), 3300);
  }
}

function showWinModal(result) {
  pendingNextLevelId = result.levelId < LEVELS.length ? result.levelId + 1 : null;

  els.winTitle.textContent = result.stars === 3
    ? 'أداء مثالي! 🌟'
    : result.stars === 2
      ? 'أحسنت! مهمة ناجحة'
      : 'رائع! أكملت المستوى';
  els.winMessage.textContent = WIN_MESSAGES[result.stars].replace('PAR', String(result.par));
  els.winBlocks.textContent = String(result.blocks);
  els.winPar.textContent = String(result.par);
  els.winBatteries.textContent = `${result.collected}/${result.total}`;

  const starEls = els.winStars.querySelectorAll('.win-star');
  starEls.forEach((star) => star.classList.remove('filled'));
  void els.winStars.offsetWidth;
  starEls.forEach((star, index) => {
    if (index < result.stars) star.classList.add('filled');
  });

  if (pendingNextLevelId) {
    els.winNextBtn.innerHTML = '<i data-lucide="arrow-left"></i><span>المرحلة التالية</span>';
    els.winNextBtn.disabled = false;
  } else {
    els.winNextBtn.innerHTML = '<i data-lucide="map"></i><span>العودة إلى المراحل</span>';
    els.winNextBtn.disabled = false;
  }

  spawnConfetti(result.stars);
  els.winModal.classList.remove('hidden');
  refreshIcons();
}

/* ========================================================================== */
/* AR / Simulator dual-mode orchestration                                     */
/* ========================================================================== */

function setModeButtons(mode) {
  els.modeSimBtn.classList.toggle('is-active', mode === 'sim');
  els.modeArBtn.classList.toggle('is-active', mode === 'ar');
  els.appShell?.classList.toggle('is-ar-mode', mode === 'ar');
  els.simHint?.classList.toggle('is-hidden', mode === 'ar');
}

/* -------------------------------------------------------------------------- */
/* Mobile-first AR onboarding                                                  */
/* -------------------------------------------------------------------------- */

/** True on phones/tablets (touch devices with a mobile UA or coarse pointer). */
function isHandheldDevice() {
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|Opera Mini/i.test(ua)) return true;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse && (navigator.maxTouchPoints || 0) > 0 && window.innerWidth <= 900;
}

/** Camera access requires a secure context (HTTPS or localhost) + getUserMedia. */
function canUseCameraHere() {
  return Boolean(
    window.isSecureContext
    && navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === 'function',
  );
}

function openArIntro() {
  if (!els.arIntro) return;
  state.introOpen = true;
  els.introHttpsNote?.classList.toggle('hidden', canUseCameraHere());
  els.arIntro.classList.remove('hidden', 'is-shake');
  refreshIcons();
}

function closeArIntro() {
  if (!els.arIntro || !state.introOpen) return;
  state.introOpen = false;
  els.arIntro.classList.add('hidden');
  els.arIntro.classList.remove('is-shake');
  window.dispatchEvent(new Event('resize'));
}

function maybeShowArIntro() {
  // ?sim=1 lets a phone skip the AR gate and jump straight to the 3D simulator.
  let forceSim = false;
  try {
    forceSim = new URLSearchParams(window.location.search).get('sim') === '1';
  } catch (error) { /* ignore */ }
  if (!forceSim && isHandheldDevice()) openArIntro();
}

function setArOverlay(visible, tracking = false, text = null) {
  els.arOverlay.classList.toggle('hidden', !visible);
  els.arOverlay.classList.toggle('is-tracking', Boolean(tracking));
  if (text != null) els.arStatusText.textContent = text;
}

function clearArStartTimer() {
  if (arStartTimer) {
    clearTimeout(arStartTimer);
    arStartTimer = null;
  }
}

function stopCamFallback() {
  if (camFallbackStream) {
    try { camFallbackStream.getTracks().forEach((t) => t.stop()); } catch (error) { /* ignore */ }
    camFallbackStream = null;
  }
  if (els.camFallbackVideo) {
    els.camFallbackVideo.srcObject = null;
    els.camFallbackVideo.classList.add('hidden');
  }
}

function stopXrSession() {
  try {
    if (els.xrScene?.is?.('ar-mode')) els.xrScene.exitVR();
  } catch (error) { /* ignore */ }
  const comp = els.xrScene?.components?.['xr-tabletop'];
  if (comp) {
    comp.placed = false;
    comp.hasHit = false;
  }
  state.xrPlaced = false;
  document.documentElement.classList.remove('is-xr-session');
  document.body.classList.remove('is-xr-session');
  els.appShell?.classList.remove('is-xr-session');
  if (els.xrReticle?.object3D) els.xrReticle.object3D.visible = false;
}

function stopArCamera() {
  clearArStartTimer();
  stopXrSession();
  stopCamFallback();
  const system = els.arScene?.systems?.['mindar-image-system'];
  if (system) {
    try {
      if (system.video || state.arStarted) system.stop();
    } catch (error) {
      console.warn('MindAR stop warning', error);
    }
  }
  state.arStarted = false;
  state.arReady = false;
  state.arTracking = false;

  els.arPane.querySelectorAll('video').forEach((video) => {
    try {
      video.srcObject?.getTracks?.().forEach((track) => track.stop());
    } catch (error) { /* ignore */ }
    try { video.remove(); } catch (error) { /* ignore */ }
  });

  try {
    if (els.arTarget?.object3D) els.arTarget.object3D.visible = false;
  } catch (error) { /* ignore */ }
}

function updateTabletopUI() {
  const showControls = state.mode === 'ar' && state.arBackend !== 'card';
  els.tabletopControls?.classList.toggle('hidden', !showControls);
  if (els.xrPlaceBtn) {
    const isXr = state.arBackend === 'xr';
    els.xrPlaceBtn.classList.toggle('hidden', !isXr);
    if (els.xrPlaceLabel) {
      els.xrPlaceLabel.textContent = state.xrPlaced ? 'نقل المكان' : 'ثبّت هنا';
    }
  }
  els.arGridBtn?.classList.toggle('is-on', state.gridVisible);
  els.sandboxToggleBtn?.classList.toggle('is-on', state.sandboxActive);
  els.sandboxBar?.classList.toggle('hidden', !(showControls && state.sandboxActive));
  if (els.xrRoot?.object3D) {
    els.xrRoot.object3D.scale.setScalar(state.tabletopScale);
    els.xrRoot.object3D.rotation.y = state.tabletopRotationY;
  }
}

function setWorkspaceCollapsed(collapsed) {
  state.workspaceCollapsed = Boolean(collapsed);
  els.workspace?.classList.toggle('is-collapsed', state.workspaceCollapsed);
  els.appShell?.classList.toggle('is-ws-collapsed', state.workspaceCollapsed);
  if (els.workspaceToggleBtn) {
    els.workspaceToggleBtn.setAttribute('aria-expanded', String(!state.workspaceCollapsed));
  }
  if (els.workspaceToggleLabel) {
    els.workspaceToggleLabel.textContent = state.workspaceCollapsed
      ? 'إظهار لوحة البرمجة'
      : 'إخفاء اللوحة لرؤية الكاميرا';
  }
}

function placeXrArena() {
  const comp = els.xrScene?.components?.['xr-tabletop'];
  if (!comp || !els.xrAnchor?.object3D) return false;
  if (!comp.hasHit) {
    showToast('وجّه الكاميرا نحو أي سطح حولك أولاً حتى تظهر حلقة التثبيت الزرقاء.', 'info', 'crosshair', 2600);
    return false;
  }
  comp.placed = true;
  state.xrPlaced = true;
  els.xrAnchor.object3D.visible = true;
  els.xrAnchor.object3D.position.copy(comp.lastHitPos);
  if (els.xrReticle?.object3D) els.xrReticle.object3D.visible = false;
  setArOverlay(false, true);
  updateTabletopUI();
  sound.battery();
  showToast('تم التثبيت في مكانك! تقدر تلفّ حول الروبوت أو تبدأ البرمجة.', 'success', 'sparkles', 3600);
  return true;
}

function resetXrPlacement() {
  const comp = els.xrScene?.components?.['xr-tabletop'];
  if (comp) comp.placed = false;
  state.xrPlaced = false;
  if (els.xrAnchor?.object3D) els.xrAnchor.object3D.visible = false;
  updateTabletopUI();
  showToast('وجّه الكاميرا لمكان جديد ثم اضغط «ثبّت هنا».', 'info', 'pin', 2600);
}

function prepareForModeSwitch() {
  abortCurrentRun();
}

function fallbackToSim(message, icon = 'camera-off') {
  if (state.mode !== 'ar') {
    if (message) showToast(message, 'warning', icon, 5000);
    return;
  }
  abortCurrentRun();
  stopArCamera();
  state.mode = 'sim';
  state.sandboxActive = false;
  setModeButtons('sim');
  els.arPane.classList.remove('is-active');
  els.xrPane?.classList.remove('is-active');
  els.simPane.classList.add('is-active');
  try { els.arScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.xrScene?.pause?.(); } catch (error) { /* ignore */ }
  try { els.simScene.play?.(); } catch (error) { /* ignore */ }
  setArOverlay(false, false);
  updateTabletopUI();
  resetArenaVisuals();
  window.dispatchEvent(new Event('resize'));
  if (message) showToast(message, 'warning', icon, 5600);
}

function enterSimMode() {
  if (state.mode === 'sim') return;
  prepareForModeSwitch();
  stopArCamera();
  state.mode = 'sim';
  state.sandboxActive = false;
  setModeButtons('sim');
  els.arPane.classList.remove('is-active');
  els.xrPane?.classList.remove('is-active');
  els.simPane.classList.add('is-active');
  try { els.arScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.xrScene?.pause?.(); } catch (error) { /* ignore */ }
  try { els.simScene.play?.(); } catch (error) { /* ignore */ }
  setArOverlay(false, false);
  updateTabletopUI();
  resetArenaVisuals();
  window.dispatchEvent(new Event('resize'));
}

function startArCamera() {
  if (state.mode !== 'ar' || state.arBackend !== 'card') return;
  const system = els.arScene?.systems?.['mindar-image-system'];
  if (!system) {
    fallbackToSim('تعذّر تحميل محرك الواقع المعزز. تم الرجوع تلقائياً إلى وضع المحاكاة 3D.', 'camera-off');
    return;
  }
  clearArStartTimer();
  try {
    state.arStarted = true;
    system.start();
    arStartTimer = setTimeout(() => {
      arStartTimer = null;
      if (state.mode === 'ar' && state.arBackend === 'card' && !state.arReady) {
        fallbackToSim('تأخر تشغيل الكاميرا أو تعذّر قراءة بيانات البطاقة. تم الرجوع تلقائياً إلى وضع المحاكاة 3D.', 'camera-off');
      }
    }, AR_START_TIMEOUT_MS);
  } catch (error) {
    console.warn('AR start failed', error);
    state.arStarted = false;
    fallbackToSim('تعذّر تشغيل الكاميرا. تم الرجوع تلقائياً إلى وضع المحاكاة 3D.', 'camera-off');
  }
}

async function startCamFallbackMode() {
  state.arBackend = 'cam';
  state.xrPlaced = true;
  els.appShell?.classList.remove('is-xr-session');
  els.arPane.classList.remove('is-active');
  els.simPane.classList.remove('is-active');
  els.xrPane?.classList.add('is-active');
  try { els.simScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.arScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.xrScene?.play?.(); } catch (error) { /* ignore */ }

  if (els.xrAnchor?.object3D) {
    els.xrAnchor.object3D.visible = true;
    els.xrAnchor.object3D.position.set(0, 0, 0);
  }
  if (els.xrReticle?.object3D) els.xrReticle.object3D.visible = false;
  setArOverlay(false, true);
  updateTabletopUI();

  try {
    camFallbackStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    if (state.mode !== 'ar' || state.arBackend !== 'cam') {
      stopCamFallback();
      return;
    }
    if (els.camFallbackVideo) {
      els.camFallbackVideo.srcObject = camFallbackStream;
      els.camFallbackVideo.classList.remove('hidden');
      await els.camFallbackVideo.play().catch(() => {});
    }
    state.arReady = true;
    state.arTracking = true;
    showToast('اسحب بإصبع واحد لتحريك العناصر في المشهد أو بإصبعين لتغيير الحجم.', 'info', 'hand', 4200);
  } catch (error) {
    console.warn('Camera fallback failed', error);
    fallbackToSim('تعذّر فتح الكاميرا. تم الرجوع تلقائياً إلى وضع المحاكاة 3D.', 'camera-off');
  }
}

function enterCardArMode() {
  if (!canUseCameraHere()) {
    showToast('وضع الكاميرا يحتاج اتصالاً آمناً (HTTPS أو localhost).', 'warning', 'shield-alert', 5000);
    sound.error();
    return false;
  }
  prepareForModeSwitch();
  stopArCamera();
  state.mode = 'ar';
  state.arBackend = 'card';
  state.arReady = false;
  state.arTracking = false;
  state.sandboxActive = false;

  setModeButtons('ar');
  els.simPane.classList.remove('is-active');
  els.xrPane?.classList.remove('is-active');
  els.arPane.classList.add('is-active');
  try { els.simScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.xrScene?.pause?.(); } catch (error) { /* ignore */ }
  try { els.arScene.play?.(); } catch (error) { /* ignore */ }

  resetArenaVisuals();
  updateTabletopUI();
  setArOverlay(true, false, 'جاري تشغيل الكاميرا...');

  requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
    startArCamera();
  });
  return true;
}

function enterArMode({ preferredBackend = null } = {}) {
  if (preferredBackend === 'card') {
    return enterCardArMode();
  }

  if (!window.isSecureContext) {
    showToast('وضع الكاميرا يحتاج اتصالاً آمناً (HTTPS أو localhost). استمر في وضع المحاكاة 3D.', 'warning', 'shield-alert', 5000);
    sound.error();
    return false;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    showToast('المتصفح لا يدعم الوصول إلى الكاميرا. استمر في وضع المحاكاة 3D.', 'warning', 'camera-off', 5000);
    sound.error();
    return false;
  }

  prepareForModeSwitch();
  stopArCamera();
  state.mode = 'ar';
  state.arReady = false;
  state.arTracking = false;
  state.xrPlaced = false;

  setModeButtons('ar');
  els.simPane.classList.remove('is-active');
  els.arPane.classList.remove('is-active');
  els.xrPane?.classList.add('is-active');
  try { els.simScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.arScene.pause?.(); } catch (error) { /* ignore */ }
  try { els.xrScene?.play?.(); } catch (error) { /* ignore */ }

  resetArenaVisuals();

  // Prefer native WebXR tabletop hit-test when supported (Android Chrome/Edge)
  if (state.xrSupported && els.xrScene && typeof els.xrScene.enterAR === 'function') {
    state.arBackend = 'xr';
    document.documentElement.classList.add('is-xr-session');
    document.body.classList.add('is-xr-session');
    els.appShell?.classList.add('is-xr-session');
    if (els.xrAnchor?.object3D) els.xrAnchor.object3D.visible = false;
    setArOverlay(false, false);
    updateTabletopUI();

    els.xrScene.enterAR().then(() => {
      state.arReady = true;
      showToast('وجّه الكاميرا ببطء لأي سطح حولك ثم اضغط «ثبّت هنا».', 'info', 'crosshair', 4200);
    }).catch((error) => {
      console.warn('WebXR enterAR failed, switching to camera tabletop fallback', error);
      if (state.mode === 'ar') {
        startCamFallbackMode();
      }
    });
    return true;
  }

  // Fallback for browsers without WebXR (e.g. iOS Safari or desktop)
  startCamFallbackMode();
  return true;
}

/* ========================================================================== */
/* Event bindings                                                             */
/* ========================================================================== */

function bindEvents() {
  // Palette
  els.palette.addEventListener('click', (event) => {
    const btn = event.target.closest('.cmd-btn');
    if (!btn || btn.disabled) return;
    sound.unlock();
    btn.classList.remove('is-pulsing');
    void btn.offsetWidth;
    btn.classList.add('is-pulsing');
    const { cmd } = btn.dataset;
    if (cmd === 'repeat') addRepeatGroup();
    else addAtomicCommand(cmd);
  });

  els.closeRepeatBtn.addEventListener('click', () => {
    sound.unlock();
    closeInnermostRepeat();
  });
  els.clearBtn.addEventListener('click', () => {
    sound.unlock();
    clearProgram();
  });
  els.runBtn.addEventListener('click', () => {
    handleRunClick();
  });
  els.resetBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    resetSimulation({ notify: true });
  });

  // Program queue interactions (delete block, cycle repeat count)
  els.programQueue.addEventListener('click', (event) => {
    if (state.running) return;
    sound.unlock();

    const countBtn = event.target.closest('.repeat-count');
    if (countBtn) {
      event.stopPropagation();
      const group = countBtn.closest('.prog-repeat');
      if (group) cycleRepeatCount(Number(group.dataset.blockId));
      return;
    }

    const removeBtn = event.target.closest('[data-action="remove-node"]');
    if (removeBtn) {
      const item = removeBtn.closest('.prog-item');
      if (item) removeNodeByIdAndClean(Number(item.dataset.blockId));
      return;
    }

    const atomic = event.target.closest('.prog-atomic');
    if (atomic) {
      removeNodeByIdAndClean(Number(atomic.dataset.blockId));
      return;
    }

    const head = event.target.closest('.repeat-head');
    if (head) {
      const group = head.closest('.prog-repeat');
      if (group) removeNodeByIdAndClean(Number(group.dataset.blockId));
    }
  });

  els.programQueue.addEventListener('keydown', (event) => {
    if (state.running) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (target.closest('button')) return; // native buttons handle themselves
    const atomic = target.closest('.prog-atomic');
    if (atomic) {
      event.preventDefault();
      removeNodeByIdAndClean(Number(atomic.dataset.blockId));
      return;
    }
    const head = target.closest('.repeat-head');
    if (head) {
      event.preventDefault();
      const group = head.closest('.prog-repeat');
      if (group) removeNodeByIdAndClean(Number(group.dataset.blockId));
    }
  });

  // Header: level select, mode toggle, mute
  els.levelBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    openLevelModal();
  });

  els.levelList.addEventListener('click', (event) => {
    const card = event.target.closest('.level-card');
    if (!card) return;
    sound.unlock();
    const id = Number(card.dataset.levelId);
    if (id > state.progress.maxUnlockedLevel) {
      showToast('أكمل المستوى السابق أولاً لفتح هذا المستوى!', 'warning', 'lock', 2800);
      sound.error();
      return;
    }
    if (id === state.level.id) {
      closeModal(els.levelModal);
      sound.click();
      return;
    }
    loadLevel(id, { announce: true });
  });

  els.modeSimBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    enterSimMode();
  });
  els.modeArBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    enterArMode();
  });

  els.muteBtn.addEventListener('click', () => {
    sound.unlock();
    toggleMute();
  });

  // Modals close
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeModal(document.getElementById(btn.dataset.closeModal));
    });
  });
  [els.levelModal, els.winModal].forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeModal(overlay);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.winModal.classList.contains('hidden')) closeModal(els.winModal);
    else if (!els.levelModal.classList.contains('hidden')) closeModal(els.levelModal);
  });

  // Win modal actions
  els.winNextBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    const nextId = pendingNextLevelId;
    cancelPendingWinModal();
    closeModal(els.winModal);
    if (nextId) loadLevel(nextId, { announce: true });
    else openLevelModal();
  });
  els.winRetryBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    cancelPendingWinModal();
    closeModal(els.winModal);
    resetSimulation({ notify: false });
    showToast('جرّب تحسين برنامجك للحصول على نجوم أكثر!', 'info', 'lightbulb', 2800);
  });

  // AR events
  els.arScene.addEventListener('arReady', () => {
    clearArStartTimer();
    state.arReady = true;
    if (state.mode === 'ar') {
      setArOverlay(true, state.arTracking, 'وجّه الكاميرا نحو البطاقة المطبوعة');
    }
  });

  els.arScene.addEventListener('arError', (event) => {
    console.warn('MindAR arError', event.detail);
    clearArStartTimer();
    if (state.mode === 'ar') {
      fallbackToSim('تعذّر الوصول إلى الكاميرا أو تشغيل التتبع. تم الرجوع تلقائياً إلى وضع المحاكاة 3D.', 'camera-off');
    }
  });

  els.arTarget.addEventListener('targetFound', () => {
    if (state.mode !== 'ar') return;
    const firstFind = !state.arFoundOnce;
    state.arTracking = true;
    state.arFoundOnce = true;
    setArOverlay(true, true, 'تم اكتشاف البطاقة! الروبوت قدامك على أرض الواقع');
    if (firstFind) {
      sound.battery();
      showToast('ظهرت البطاقة! الروبوت والساحة الآن فوق بطاقتك — تحرّك حول البطاقة وشاهدها من كل زاوية.', 'success', 'sparkles', 4600);
    }
  });

  els.arTarget.addEventListener('targetLost', () => {
    if (state.mode !== 'ar') return;
    state.arTracking = false;
    setArOverlay(
      true,
      false,
      state.arReady ? 'أعد توجيه الكاميرا نحو البطاقة المطبوعة' : 'جاري تشغيل الكاميرا...',
    );
  });

  // Mobile AR onboarding gate
  els.introStartBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    if (!canUseCameraHere()) {
      els.introHttpsNote?.classList.remove('hidden');
      if (els.arIntro) {
        els.arIntro.classList.remove('is-shake');
        void els.arIntro.offsetWidth;
        els.arIntro.classList.add('is-shake');
      }
      showToast('الكاميرا على الموبايل تحتاج رابط https آمن. راجع التعليمات الظاهرة في البطاقة.', 'warning', 'shield-alert', 4800);
      sound.error();
      return;
    }
    closeArIntro();
    enterArMode();
  });
  els.introCardBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    if (!canUseCameraHere()) {
      els.introHttpsNote?.classList.remove('hidden');
      showToast('الكاميرا على الموبايل تحتاج رابط https آمن.', 'warning', 'shield-alert', 4200);
      sound.error();
      return;
    }
    closeArIntro();
    enterArMode({ preferredBackend: 'card' });
  });
  els.introSimBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    closeArIntro();
    enterSimMode();
  });

  // Tabletop AR controls
  els.xrPlaceBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    if (state.xrPlaced) resetXrPlacement();
    else placeXrArena();
  });
  els.arScaleUp?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    state.tabletopScale = Math.min(0.28, Number((state.tabletopScale + 0.025).toFixed(3)));
    updateTabletopUI();
  });
  els.arScaleDown?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    state.tabletopScale = Math.max(0.05, Number((state.tabletopScale - 0.025).toFixed(3)));
    updateTabletopUI();
  });
  els.arRotateBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    state.tabletopRotationY += Math.PI / 4;
    updateTabletopUI();
  });
  els.arGridBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    state.gridVisible = !state.gridVisible;
    xrRenderer?.setGridVisible(state.gridVisible);
    arRenderer?.setGridVisible(state.gridVisible);
    updateTabletopUI();
  });
  els.arCardModeBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    enterArMode({ preferredBackend: 'card' });
  });

  // Sandbox ("ترابيزتي") free-build mode
  function ensureEditableLevel() {
    if (state.level.isCustomTabletop) return;
    state.level = {
      ...state.level,
      isCustomTabletop: true,
      grid: cloneGrid(state.level.grid),
      start: { ...state.level.start },
    };
  }

  function applySandboxTool(x, z) {
    if (state.running) return;
    ensureEditableLevel();
    const isStart = state.level.start.x === x && state.level.start.z === z;
    if (state.sandboxTool === 'robot') {
      state.level.grid[z][x] = CELL.EMPTY;
      state.level.start = { x, z, dir: (isStart ? (state.level.start.dir + 1) % 4 : state.level.start.dir) };
    } else if (state.sandboxTool === 'erase') {
      if (!isStart) state.level.grid[z][x] = CELL.EMPTY;
    } else if (!isStart) {
      const map = { battery: CELL.BATTERY, rock: CELL.ROCK, wall: CELL.WALL };
      state.level.grid[z][x] = map[state.sandboxTool] ?? CELL.EMPTY;
    }
    sound.click();
    resetArenaVisuals();
  }

  els.sandboxToggleBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    state.sandboxActive = !state.sandboxActive;
    updateTabletopUI();
    if (state.sandboxActive) {
      showToast('اضغط على أي مكان قدام الكاميرا لإضافة بطاريات أو عقبات!', 'info', 'wand-2', 3200);
    }
  });

  els.sandboxBar?.addEventListener('click', (event) => {
    const btn = event.target.closest('.sb-tool');
    if (!btn) return;
    sound.unlock();
    sound.click();
    state.sandboxTool = btn.dataset.tool || 'battery';
    els.sandboxBar.querySelectorAll('.sb-tool').forEach((el) => el.classList.toggle('is-active', el === btn));
  });

  // Tabletop canvas interactions: tap to place in XR, tap cell in Sandbox, drag/pinch in Camera fallback
  const xrPointers = new Map();
  let xrLastPinch = null;
  let xrDragMoved = false;

  els.xrPane?.addEventListener('pointerdown', (event) => {
    if (state.mode !== 'ar' || state.arBackend === 'card') return;
    if (event.target.closest('#topbar, #workspace, #tabletop-controls, .modal-overlay')) return;
    xrPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    xrDragMoved = false;
    if (xrPointers.size === 2) {
      const pts = Array.from(xrPointers.values());
      xrLastPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  els.xrPane?.addEventListener('pointermove', (event) => {
    if (state.mode !== 'ar' || state.arBackend !== 'cam' || !xrPointers.has(event.pointerId)) return;
    const prev = xrPointers.get(event.pointerId);
    const dx = event.clientX - prev.x;
    const dy = event.clientY - prev.y;
    if (Math.hypot(dx, dy) > 4) xrDragMoved = true;
    xrPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (xrPointers.size === 1 && els.xrAnchor?.object3D) {
      els.xrAnchor.object3D.position.x += dx * 0.0028;
      els.xrAnchor.object3D.position.z += dy * 0.0028;
    } else if (xrPointers.size >= 2) {
      const pts = Array.from(xrPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (xrLastPinch && dist > 0) {
        state.tabletopScale = Math.min(0.28, Math.max(0.05, state.tabletopScale * (dist / xrLastPinch)));
        updateTabletopUI();
      }
      xrLastPinch = dist;
    }
  });

  const endXrPointer = (event) => {
    const wasTracked = xrPointers.has(event.pointerId);
    xrPointers.delete(event.pointerId);
    if (xrPointers.size < 2) xrLastPinch = null;
    if (!wasTracked || xrDragMoved || state.mode !== 'ar') return;

    if (state.arBackend === 'xr' && !state.xrPlaced) {
      placeXrArena();
      return;
    }
    if (state.sandboxActive && els.xrScene?.camera && els.xrRoot?.object3D) {
      const THREE = AFRAME.THREE;
      const rect = els.xrPane.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, els.xrScene.camera);
      const hitTargets = [];
      els.xrRoot.querySelectorAll('.cell-hit').forEach((el) => {
        if (el.object3D) hitTargets.push(el.object3D);
      });
      const hits = raycaster.intersectObjects(hitTargets, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.el) obj = obj.parent;
        const hitEl = obj?.el;
        if (hitEl?.dataset?.cellX != null && hitEl?.dataset?.cellZ != null) {
          applySandboxTool(Number(hitEl.dataset.cellX), Number(hitEl.dataset.cellZ));
        }
      }
    }
  };
  els.xrPane?.addEventListener('pointerup', endXrPointer);
  els.xrPane?.addEventListener('pointercancel', endXrPointer);

  // Mobile workspace collapse toggle + mini run button
  els.workspaceToggleBtn?.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    setWorkspaceCollapsed(!state.workspaceCollapsed);
    refreshIcons();
  });
  els.workspaceMiniRun?.addEventListener('click', () => {
    handleRunClick();
  });

  // Sync mobile viewport on Android address bar / keyboard changes
  window.visualViewport?.addEventListener('resize', () => {
    window.dispatchEvent(new Event('resize'));
  });

  // Unlock Web Audio on first user gesture
  window.addEventListener('pointerdown', () => sound.unlock(), { capture: true, passive: true });

  // Release camera when leaving the page
  window.addEventListener('pagehide', () => stopArCamera());
  window.addEventListener('beforeunload', () => stopArCamera());
}

/* ========================================================================== */
/* Boot                                                                       */
/* ========================================================================== */

let bootHidden = false;

function hideBootScreen() {
  if (bootHidden || !els.bootScreen) return;
  bootHidden = true;
  els.bootScreen.classList.add('is-done');
  setTimeout(() => {
    try { els.bootScreen?.remove(); } catch (error) { /* ignore */ }
  }, 700);
}

function hideBootScreenWhenReady() {
  const schedule = () => setTimeout(hideBootScreen, 320);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
  setTimeout(hideBootScreen, 3600);
}

function showBootError() {
  if (!els.bootScreen) return;
  els.bootScreen.classList.add('is-error');
  const paragraph = els.bootScreen.querySelector('p');
  if (paragraph) {
    paragraph.textContent = 'تعذّر تحميل مكتبات العرض ثلاثي الأبعاد. تحقّق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.';
  }
}

function init() {
  if (!window.AFRAME || !window.AFRAME.THREE) {
    showBootError();
    return;
  }

  simRenderer = createArenaRenderer({ sceneEl: els.simScene, rootEl: els.simRoot, surfaceMode: 'board' });
  arRenderer = createArenaRenderer({ sceneEl: els.arScene, rootEl: els.arRoot, surfaceMode: 'tabletop' });
  if (els.xrScene && els.xrRoot) {
    els.xrScene.setAttribute('xr-tabletop', '');
    xrRenderer = createArenaRenderer({ sceneEl: els.xrScene, rootEl: els.xrRoot, surfaceMode: 'tabletop' });
  }

  if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
    navigator.xr.isSessionSupported('immersive-ar')
      .then((supported) => { state.xrSupported = Boolean(supported); })
      .catch(() => { state.xrSupported = false; });
  }

  bindEvents();

  sound.setMuted(state.progress.soundMuted);
  updateMuteButton();
  setModeButtons('sim');
  setArOverlay(false, false);
  updateTabletopUI();
  renderLevelHeader();
  renderQueue();
  resetArenaVisuals();
  updateRunButton();
  updateEditingLock();
  maybeShowArIntro();
  refreshIcons();
  hideBootScreenWhenReady();

  // Small debug surface for automated checks (read-only state + level jump).
  window.CodeBot = {
    getState: () => ({
      levelId: state.level.id,
      mode: state.mode,
      arBackend: state.arBackend,
      xrSupported: state.xrSupported,
      xrPlaced: state.xrPlaced,
      sandboxActive: state.sandboxActive,
      running: state.running,
      program: JSON.parse(JSON.stringify(state.program)),
      openRepeatIds: [...state.openRepeatIds],
      progress: JSON.parse(JSON.stringify(state.progress)),
      arStarted: state.arStarted,
      arReady: state.arReady,
      arTracking: state.arTracking,
      introOpen: state.introOpen,
    }),
    loadLevel: (id) => loadLevel(id, { announce: false }),
  };
}

init();



