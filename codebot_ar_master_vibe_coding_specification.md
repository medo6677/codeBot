# 🤖 CodeBot AR — Master Engineering & Vibe Coding Specification

> **AI Agent Directive:** This document serves as the complete technical, architectural, and educational specification for building **CodeBot AR**, an interactive web application combining **Web Design** and **Web Augmented Reality (WebAR)**. Follow the defined tech stack, coordinate mapping logic, dual-mode architecture (AR + 3D Simulator), and Arabic RTL user-facing interface requirements strictly.

---

## 1. Project Overview

* **Project Name:** CodeBot AR (Real-World Robot Programming).
* **Core Concept:** An interactive WebAR educational game where students write visual code blocks on a responsive web interface to control a 3D robot projected onto a physical printed card (Image Marker) via their device camera. Includes a built-in **3D Simulator Fallback Mode** that works without a camera.
* **Educational Objective:** Teach fundamental programming concepts (Sequential Logic, Spatial Orientation, Loops, and Debugging) by translating abstract code blocks into immediate physical/spatial movements.
* **Target Audience:** Elementary and middle school students (or programming beginners). The user-facing UI must be in **Arabic (RTL)** with vibrant, kid-friendly, cyber-educational aesthetics.

---

## 2. Tech Stack & Dependencies

### A. Frontend & Core Logic
* **Core Stack:** `HTML5`, `CSS3`, `Vanilla JavaScript (ES6+)` (recommended over heavy frameworks to avoid DOM lifecycle conflicts with A-Frame and MindAR).
* **Styling & UI:**
  * **Tailwind CSS (via CDN):** For responsive layouts, dark mode, and glassmorphic HUD overlays.
  * **Google Fonts (`Cairo` or `Tajawal`):** For modern Arabic typography.
  * **Lucide Icons / FontAwesome:** For intuitive coding command icons (Forward, Turn Left/Right, Jump, Repeat, Run, Reset, Mute).

### B. WebAR & 3D Rendering Engine
* **A-Frame (`v1.5.0` or latest):** For constructing the 3D scene, grid arena, robot entity, spatial coordinates (`position`, `rotation`), and smooth animations.
* **MindAR (`mind-ar-js` v1.2.5+):** Browser-based Image Tracking library to anchor the 3D game arena onto a printed target card.
  * *Critical Load Order:* Load `aframe.min.js` first, followed by `mindar-image-aframe.prod.js`.
* **Web Audio API:** Synthesize lightweight procedural sound effects (step, turn, jump, battery collect, collision, victory) directly in JavaScript without external audio file dependencies.

### C. 3D Assets & Target Markers
* **Procedural 3D Primitives in A-Frame:** Build the robot, energy batteries, rocks, and grid tiles using native A-Frame primitives (`<a-box>`, `<a-cylinder>`, `<a-sphere>`, `<a-octahedron>`) styled with metallic and emissive materials (`metalness`, `roughness`, `emissive`). This guarantees **zero broken external asset links** out of the box while allowing easy `.glb` model swaps later.
* **Image Tracking Target (`.mind` file):** Use a default MindAR target or provide a downloadable high-contrast printable marker card inside the app.

---

## 3. Required Agent Skills & Capabilities

To execute this project effectively, apply the following engineering patterns:

1. **WebAR & Spatial Coordinate Mapping:** Map a 2D logical grid `(row, col)` accurately onto A-Frame's 3D coordinate system (`X` = left/right, `Y` = up/down, `Z` = forward/back) anchored to the MindAR target entity.
2. **Asynchronous Command Queue & Interpreter:** Build a custom command parser supporting nested `REPEAT` loops, executing steps sequentially using `async/await` with real-time visual highlighting (`Active Code Tracing`) of the currently executing block.
3. **Dual-Mode Rendering Architecture:** Seamlessly switch between:
   * **AR Camera Mode:** Activates `mindar-image` camera tracking and anchors the arena to the physical marker.
   * **3D Simulator Mode:** Disables the camera and renders the exact same 3D arena from an angled top-down perspective (with touch/mouse orbit controls) so the game is 100% playable on laptops or devices without a camera/printed marker.
4. **Arabic RTL & Mobile-First HUD UX:** Design a non-intrusive bottom-docked coding workspace using Glassmorphism so the central viewport remains clear for viewing the 3D/AR arena.

---

## 4. Project File Structure

```text
codebot-ar/
├── index.html              # Main entry point (A-Frame 3D/AR scene + Arabic RTL HUD overlay)
├── css/
│   └── style.css           # Custom animations, active block glow effects, and RTL layout fixes
├── js/
│   ├── levels.js           # Array of 5 progressive levels (grid layout, start pos, obstacles, par score)
│   ├── audio.js            # Web Audio API synthesizer for game SFX (with mute toggle)
│   ├── interpreter.js      # Command parser, loop unroller, smooth 3D movement, and collision/win logic
│   └── app.js              # UI state management, AR/3D mode switcher, and LocalStorage persistence
├── assets/
│   ├── targets.mind        # MindAR compiled image tracking file
│   └── marker-print.png    # Printable high-contrast target card for users
└── README.md               # Setup guide & academic mapping table (Web Design vs. AR Course criteria)
```

---

## 5. Functional Specifications

### A. The 5×5 Grid Arena
* Logical grid dimensions: `5 × 5` (`x` from `0` to `4`, `z` from `0` to `4`).
* **Cell Types:**
  * `0`: Empty safe floor tile.
  * `1`: High wall / impassable obstacle (cannot walk through or jump over; triggers collision).
  * `2`: Low rock / jumpable obstacle (can only be cleared using the `JUMP` command).
  * `3`: Energy Battery (collectible target; disappears with a particle/scale animation and sound upon collection).
* **Robot Entity (`CodeBot`):**
  * State object: `{ x, z, direction }` where `direction` is `0` (North/-Z), `1` (East/+X), `2` (South/+Z), `3` (West/-X).
  * Must have distinct visual orientation cues (e.g., glowing visor/eyes and a directional antenna/arrow) so students clearly see which way the robot is facing.

### B. Visual Coding Workspace
* **Available Command Blocks (displayed in Arabic to the user):**
  1. `FORWARD` (`تحرك للأمام`): Moves the robot 1 tile forward in its current facing direction.
  2. `RIGHT` (`دوران لليمين`): Rotates the robot `90°` clockwise in place.
  3. `LEFT` (`دوران لليسار`): Rotates the robot `90°` counter-clockwise in place.
  4. `JUMP` (`اقفز`): Moves the robot 2 tiles forward in an arc, clearing a type-`2` obstacle in the adjacent tile.
  5. `REPEAT` (`كرر [2-5] مرات`): Loop container block that repeats enclosed commands `N` times.
* **Workspace Interactions:**
  * Tapping a command palette button appends it to the active program queue.
  * Tapping a block in the queue removes it; include a `Clear All` (`مسح الكل`) button.
  * **Live Code Tracing:** During execution (`~600ms` per step), highlight the active command block with a bright glowing border synchronized with the robot's 3D animation.

### C. Progressive Curriculum (5 Levels)
1. **Level 1 (`الخطوات الأولى`):** Straight 3-tile path to collect 1 battery. *(Concept: Sequential execution).*
2. **Level 2 (`الانعطاف الذكي`):** L-shaped path requiring forward movement and turning. *(Concept: Spatial orientation).*
3. **Level 3 (`تخطي العقبات`):** Path blocked by a low rock requiring the `JUMP` command. *(Concept: Conditional problem solving).*
4. **Level 4 (`قوة التكرار`):** Long repetitive staircase/straight pattern solvable in 3 blocks using `REPEAT 4`. *(Concept: Loops & code optimization).*
5. **Level 5 (`التحدي النهائي`):** Zig-zag arena combining turns, jumps, and loops to collect 3 batteries.

### D. Gamification & Persistence
* **Star Rating Calculation (1 to 3 Stars):**
  * **3 Stars:** Level completed using $\le$ optimal block count (`par`).
  * **2 Stars:** Level completed using `par + 1` or `par + 2` blocks.
  * **1 Star:** Level completed with any valid sequence.
* **Local Storage (`localStorage`):** Persist player progress under key `codebot_ar_progress` (unlocked levels, highest stars per level, sound preference).

---

## 6. UI/UX Design System

* **Visual Theme:** Cyber-Educational Dark Mode with translucent glass panels (`rgba(15, 23, 42, 0.85)`, `backdrop-filter: blur(12px)`).
* **Color-Coded Command Blocks:**
  * `FORWARD`: Sky Blue (`#3B82F6`)
  * `LEFT / RIGHT`: Purple (`#8B5CF6`)
  * `JUMP`: Amber/Orange (`#F59E0B`)
  * `REPEAT`: Emerald Green (`#10B981`)
  * `RUN` Button: Bright Green (`#22C55E`), toggles to `STOP / RESET` (`#EF4444`) during execution.
* **Top Navigation Bar:**
  * Current Level selector + Collected Batteries counter (`1/3`).
  * **Mode Toggle Switch:** `[وضع الكاميرا AR / وضع المحاكاة 3D]` (Allows instant switching between camera AR and 3D simulator).
  * Printable Marker download button (`تحميل البطاقة`).
  * Audio mute/unmute toggle button.

---

## 7. Execution & Error-Handling Checklist for the Agent

1. **Zero CORS or Dead-Link Failures:** Use reliable CDNs (`jsdelivr` / `unpkg`) and build all 3D entities procedurally in A-Frame so the app runs offline/locally without external `.glb` or `.mp3` dependencies.
2. **Graceful Camera Fallback:** Wrap MindAR initialization in `try/catch` and listen for `arError`. If camera permissions are denied or unavailable (e.g., desktop browser without webcam), automatically fall back to **3D Simulator Mode** with a friendly Arabic toast notification.
3. **Strict RTL Isolation:** Set `dir="rtl" lang="ar"` on `<html>` for the UI overlay, while keeping the `<a-scene>` container `dir="ltr"` so 3D spatial coordinates are never inverted.
4. **Academic Documentation (`README.md`):** Include a structured comparison table detailing how each feature fulfills both **Web Design** (responsive UI, state management, DOM manipulation, LocalStorage) and **Augmented Reality** (image tracking, 3D transformations, spatial coordinate mapping, procedural 3D rendering) course rubrics.