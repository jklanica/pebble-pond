import { T, TAU, clamp, mix, vec, seeded, pondDepth, mesh, group, ball } from "./scenery.js";
import { buildJungle } from "./jungle.js";
import { createRanger, createLily, touchesLeaf } from "./ranger.js";
import { createWater, createFalls, createSplashSheets } from "./water.js";
import { createSkipSketch } from "./skip-sketch.js";

const CONFIG = {
  roundSeconds: 60,
  restartLock: 1,
  storageKey: "pebble-pond.best.direct-hits.v1",
  pointsPerPad: 1,
  simulationStep: 1 / 60,
  seed: 9075,
  view: {
    rx: 7.7,
    rz: 5.35,
    fov: 44,
    eyeY: 7.15,
    eyeZ: 13.25,
    aimOrbit: 0.075,
    idleOrbit: 0.068,
    orbitResponse: 4.5,
    shadowRate: 15,
    lookY: 0.63,
    lookZ: -0.95,
    aspect: 1.63,
    minWidth: 0.29,
    maxWidth: 1.27,
    pixelRatio: 1.65,
    pixelBudget: 2100000,
    renderScales: [1, 0.82, 0.66, 0.54],
    sampleMs: 1200,
    slowFrameMs: 22,
    fastFrameMs: 18,
    recoveryWindows: 7,
    shadowSize: 1024,
    rings: 65,
    segments: 144,
    reflectionSize: 512,
    falls: { x: 2.32, z: -4.75, mistCount: 34 },
  },
  optics: {
    depth: 1.84,
    absorption: [1.64, 0.86, 0.7],
    deepTint: [0.012, 0.087, 0.082],
    reflectionRate: 12,
    detailSize: 256,
  },
  bedResolution: 1024,
  wave: {
    visible: 12,
    life: 1.85,
    capillarySpeed: 2.48,
    capillaryLength: 0.27,
    capillarySlope: 0.16,
    cell: 0.085,
    step: 1 / 90,
    speed: 3.35,
    damping: 0.8,
    bankDamping: 1.15,
    maxHeight: 0.8,
    slopeRange: 1.48,
    impactRadius: 0.266,
    impactDepth: 0.31,
    reboundDelay: 0.115,
    reboundGain: 0.46,
    wind: [
      [1.49, 0.89, 1.2, 0.018],
      [-0.87, 2.05, -1.53, 0.011],
      [2.72, -0.82, 1.82, 0.005],
    ],
  },
  ranger: { z: 5.73, y: 0.345, scale: 1.22, turnRate: 12, release: 0.13, followTime: 0.43 },
  charge: {
    fillTime: 1.12,
    shortestReach: 0.09,
    longestReach: 0.985,
    firstSkip: 0.41,
    shoreSamples: 125,
    indicatorMin: 0.16,
    indicatorMax: 1.13,
    indicatorRadius: 0.039,
    indicatorGap: 1.16,
    fadeTime: 0.13,
  },
  throw: {
    size: 0.14,
    thirdSkipPower: 0.24,
    fourthSkipPower: 0.55,
    hops: [0, 0.47, 0.79, 1],
    durations: [0.55, 0.34, 0.26, 0.21],
    heights: [1.05, 0.61, 0.34, 0.18],
    forces: [1.12, 0.91, 0.72, 0.58],
    trail: 0.073,
    spin: 21,
  },
  pad: {
    size: 0.61,
    sizes: [1.14, 0.74, 0.85, 1.08, 0.78, 0.99, 1.12, 0.8, 1.02, 0.82],
    homes: [
      [-0.55, -0.36],
      [-0.15, -0.68],
      [0.22, -0.5],
      [0.58, -0.32],
      [0.72, 0.12],
      [0.32, 0.31],
      [0.04, 0.66],
      [-0.39, 0.58],
      [-0.68, 0.11],
      [-0.12, 0.04],
    ],
    pathSpeeds: [0.59, 0.82, 0.7, 0.95],
    finalSpeed: 1.7,
    idleRate: 0.26,
    drift: 0.51,
    clearance: 0.35,
    gap: 0.08,
    personalSpace: 0.20,
    glideSpeed: 1.65,
    followRate: 5.5,
    sinkTime: 0.41,
    hitTilt: 0.78,
    respawnDelay: 0.72,
    riseTime: 0.32,
    spawnCandidates: 64,
    relocateDistance: 3.7,
    push: 3.3,
    drag: 2.1,
    spring: 1.35,
    buoyancy: 16,
    maximumTilt: 0.26,
  },
  splash: {
    drops: 20,
    life: 1.08,
    gravity: 10.6,
    lift: 3.5,
    sideways: 2.18,
    size: 0.042,
    capacity: 400,
    sheetLife: 0.34,
    sheetHeight: 0.49,
    foamLife: 1.08,
    returnRadius: 0.095,
    returnDepth: 0.039,
  },
  feedback: { life: 1.05, rise: 0.62, pointPixels: 27, finalSeconds: 10 },
  aimSpeed: 5.2,
};
const $ = (id) => document.getElementById(id);
const canvas = $("water"),
  pond = canvas.parentElement;
const sketch = createSkipSketch($("skip-sketch"));
const keys = new Set(),
  ray = new T.Raycaster(),
  plane = new T.Plane(vec(0, 1, 0), 0);
const cfg = CONFIG.view,
  cast = CONFIG.throw,
  pc = CONFIG.pad,
  rc = CONFIG.ranger;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(cfg.fov, 1, 0.1, 160);
scene.background = new T.Color(0xc5dfcb);
scene.fog = new T.FogExp2(0x9ecac0, 0.029);
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (error) {
  $("message").textContent =
    "This pond needs WebGL 2. Open it in a browser with graphics acceleration enabled.";
  $("action").hidden = $("controls").hidden = true;
  throw error;
}
renderer.setClearColor(scene.background);
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
let shadowTime = -Infinity,
  orbit = 0;
renderer.shadowMap.type = T.PCFSoftShadowMap;
scene.add(new T.HemisphereLight(0xffefcd, 0x758e83, 1.22));
const sun = new T.DirectionalLight(0xffe4ad, 2.6);
sun.position.set(-8, 15, -4);
sun.target.position.set(0, 0, -1);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(cfg.shadowSize);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 14, bottom: -13, near: 0.5, far: 44 });
sun.shadow.normalBias = 0.035;
sun.shadow.bias = -0.0003;
scene.add(sun, sun.target);
const fill = new T.DirectionalLight(0xc2e5df, 0.5);
fill.position.set(4, 5, 7);
scene.add(fill);
const jungle = buildJungle(scene, { ...cfg, seed: CONFIG.seed });
const worlds = group(scene),
  falls = createFalls(worlds, cfg.falls);
const water = createWater(
  scene,
  renderer,
  {
    ...cfg,
    wave: CONFIG.wave,
    optics: CONFIG.optics,
    splash: CONFIG.splash,
    bedResolution: CONFIG.bedResolution,
    seed: CONFIG.seed,
    padCount: pc.sizes.length,
  },
  sun,
);
camera.layers.enable(1);
const actors = group(scene),
  ranger = createRanger(actors);
let rng = seeded(CONFIG.seed);
const pads = pc.sizes.map((_, id) => ({ id, ...createLily(actors, id, id % 3 === 0) }));
let mode = "start",
  paused = false,
  debug = false,
  lastFrame = performance.now();
let elapsed = 0,
  sceneTime = 0,
  endAge = 0,
  score = 0,
  best = 0,
  sx = 1,
  sizeFactor = 1;
let charge = null,
  lastCast = null,
  bestThrow = null,
  roundSeed = CONFIG.seed,
  layoutMirror = 1,
  layoutPhase = 0,
  keyboardAim = false,
  aim = vec(0, 0, 0),
  moves = [],
  waves = [],
  drops = [],
  points = [];
let lastDebug = "";
try {
  const s = Number(localStorage.getItem(CONFIG.storageKey));
  if (Number.isSafeInteger(s) && s > 0) best = s;
} catch {}
$("best").textContent = best;
const viewOfRanger = { centerX: 0, halfWidth: 0, farZ: Infinity };
const padBank = { halfWidth: 0, farZ: Infinity };
const waterDepth = (x, z) => pondDepth(x, z, cfg.rx * sx, cfg.rz);
function safePad(x, z, r) {
  if (z + r > padBank.farZ && Math.abs(x) < padBank.halfWidth + r) return false;
  // Even the closest piece of leaf needs water between it and a rock on the lip.
  return waterDepth(x, z) > (r + pc.clearance * sizeFactor) / Math.min(cfg.rx * sx, cfg.rz);
}
function occupiesWater(p) {
  return p.hitAt === null || p.amount > 0;
}
function padSpacing(p, other) {
  return (p.size + other.size) * 1.025 + pc.gap * sizeFactor;
}
function roomForPad(p, x, z, limit = pads.length) {
  if (!safePad(x, z, p.size)) return false;
  for (let i = 0; i < limit; i++) {
    const other = pads[i];
    if (other === p || !occupiesWater(other)) continue;
    const dx = x - other.x,
      dz = z - other.z,
      gap = padSpacing(p, other);
    if (dx * dx + dz * dz < gap * gap) return false;
  }
  return true;
}
// Initial layout or an aspect change can compress several leaves into the same spot.
// Find the nearest open water before drawing the resized scene.
function fitLayout() {
  for (const p of pads) {
    if (!occupiesWater(p) || roomForPad(p, p.x, p.z, p.id)) continue;
    const originX = p.x,
      originZ = p.z,
      stride = p.size * 0.42;
    let found = false;
    for (let ring = 1; !found && ring * stride < cfg.rx * sx * 2 + cfg.rz * 2; ring++) {
      const count = Math.ceil(TAU * ring);
      for (let i = 0; i < count; i++) {
        const angle = (TAU * i) / count + p.phase;
        const x = originX + Math.cos(angle) * ring * stride;
        const z = originZ + Math.sin(angle) * ring * stride;
        if (!roomForPad(p, x, z, p.id)) continue;
        p.x = x;
        p.z = z;
        p.homeX += (x - originX) / (cfg.rx * sx);
        p.homeZ += (z - originZ) / cfg.rz;
        found = true;
        break;
      }
    }
    if (!found) {
      p.hitAt = sceneTime - pc.sinkTime;
      p.amount = 0;
    }
  }
}
function glidePad(p, x, z, dt) {
  if (!dt || p.hitAt !== null) return;
  let dx = x - p.x,
    dz = z - p.z;
  for (const other of pads) {
    if (other === p || !occupiesWater(other)) continue;
    const rx = p.x - other.x,
      rz = p.z - other.z;
    const comfort = padSpacing(p, other) + pc.personalSpace * sizeFactor;
    const d2 = rx * rx + rz * rz;
    if (d2 >= comfort * comfort || !d2) continue;
    const push = comfort / Math.sqrt(d2) - 1;
    dx += rx * push;
    dz += rz * push;
  }
  const amount = Math.min(
    1 - Math.exp(-pc.followRate * dt),
    (pc.glideSpeed * sizeFactor * dt) / (Math.hypot(dx, dz) || 1),
  );
  dx *= amount;
  dz *= amount;
  if (roomForPad(p, p.x + dx, p.z + dz)) {
    p.x += dx;
    p.z += dz;
  } else if (dx && roomForPad(p, p.x + dx, p.z)) {
    p.x += dx;
  } else if (dz && roomForPad(p, p.x, p.z + dz)) {
    p.z += dz;
  }
}
function resetPad(p) {
  const [x, z] = pc.homes[p.id];
  Object.assign(p, {
    homeX: x * layoutMirror,
    homeZ: z,
    hitAt: null,
    riseAt: null,
    seed: 0,
    amount: 1,
    dx: 0,
    dz: 0,
    vx: 0,
    vz: 0,
    lift: 0,
    pitch: 0,
    roll: 0,
    strikeX: 0,
    strikeZ: 0,
    angle: p.id * 2.39996,
    phase: p.id * 1.77 + layoutPhase,
    speed: 0,
    x: x * layoutMirror * cfg.rx * sx,
    z: z * cfg.rz,
  });
  p.size = pc.sizes[p.id] * pc.size * sizeFactor;
}
function relocate(p) {
  const rand = seeded((++p.seed * pads.length + p.id) * roundSeed);
  let home = null,
    gap = -Infinity;
  for (let i = 0; i < pc.spawnCandidates; i++) {
    const u = rand() * 1.7 - 0.85,
      v = rand() * 1.72 - 0.86,
      x = u * cfg.rx * sx,
      z = v * cfg.rz;
    if (!roomForPad(p, x, z) || Math.hypot(x - p.x, z - p.z) < p.size * pc.relocateDistance) continue;
    let margin = Infinity;
    for (const other of pads)
      if (other !== p && occupiesWater(other))
        margin = Math.min(margin, Math.hypot(x - other.x, z - other.z) / (p.size + other.size));
    if (margin > gap) {
      gap = margin;
      home = [u, v];
      if (gap > 1.55) break;
    }
  }
  if (!home) return;
  [p.homeX, p.homeZ] = home;
  p.x = p.homeX * cfg.rx * sx;
  p.z = p.homeZ * cfg.rz;
  p.hitAt = null;
  p.riseAt = sceneTime;
  p.amount = p.pitch = p.roll = 0;
  p.dx = p.dz = p.vx = p.vz = 0;
}
function waveHeight(x, z) {
  return water.field.height(x, z, sceneTime);
}
function updatePads(dt) {
  const pathTime =
    mode === "start"
      ? sceneTime * pc.idleRate
      : elapsed * (1 + ((pc.finalSpeed - 1) * elapsed) / (2 * CONFIG.roundSeconds));
  const drift = pc.drift * sizeFactor * (0.85 + (0.27 * elapsed) / CONFIG.roundSeconds);
  for (const p of pads) {
    if (p.hitAt !== null && p.amount === 0 && sceneTime - p.hitAt > pc.sinkTime + pc.respawnDelay) relocate(p);
    const sinking = p.hitAt === null ? 0 : clamp((sceneTime - p.hitAt) / pc.sinkTime, 0, 1);
    p.amount =
      p.hitAt !== null
        ? 1 - sinking * sinking
        : p.riseAt !== null
          ? clamp((sceneTime - p.riseAt) / pc.riseTime, 0, 1)
          : 1;
    const phase = pathTime * pc.pathSpeeds[p.id % pc.pathSpeeds.length] + p.phase,
      oldX = p.x,
      oldZ = p.z;
    const x = p.homeX * cfg.rx * sx + Math.sin(phase) * drift;
    const z = p.homeZ * cfg.rz + Math.cos(phase * (p.id % 2 ? 0.68 : 1.23)) * drift * 0.83;
    const e = p.size * 0.29,
      hx = (waveHeight(oldX + e, oldZ) - waveHeight(oldX - e, oldZ)) / (2 * e);
    const hz = (waveHeight(oldX, oldZ + e) - waveHeight(oldX, oldZ - e)) / (2 * e);
    p.vx += (-hx * pc.push - p.dx * pc.spring - p.vx * pc.drag) * dt;
    p.vz += (-hz * pc.push - p.dz * pc.spring - p.vz * pc.drag) * dt;
    p.dx += p.vx * dt;
    p.dz += p.vz * dt;
    glidePad(p, x + p.dx, z + p.dz, dt);
    const nx = p.x, nz = p.z;
    p.speed = dt ? Math.hypot(nx - oldX, nz - oldZ) / dt : 0;
    const blend = 1 - Math.exp(-pc.buoyancy * dt);
    p.pitch = mix(p.pitch, clamp(-hz, -pc.maximumTilt, pc.maximumTilt), blend);
    p.roll = mix(p.roll, clamp(hx, -pc.maximumTilt, pc.maximumTilt), blend);
    p.lift = waveHeight(nx, nz);
    p.angle = p.id * 2.39996 + 0.14 * Math.sin(phase * 0.65) + p.dx * 0.24;
    const slap = Math.sin(Math.PI * Math.sqrt(sinking)) * pc.hitTilt;
    p.root.position.set(nx, 0.044 + p.lift - sinking * sinking * p.size * 0.66 - (1 - p.amount) * 0.12, nz);
    // Tilt on the world axes, then spin the notched leaf around its own stem.
    p.root.rotation.order = "ZXY";
    p.root.rotation.set(p.pitch + p.strikeZ * slap, p.angle, p.roll - p.strikeX * slap);
    p.root.scale.setScalar(p.size * p.amount);
    p.root.visible = p.amount > 0.005;
    p.hitbox.visible = debug && p.hitAt === null;
  }
}
function shapeMesh(g, color) {
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ color }));
  actors.add(m);
  m.visible = false;
  return m;
}
const indicator = shapeMesh(new T.CapsuleGeometry(CONFIG.charge.indicatorRadius, 1, 3, 8), 0xffe6a4);
indicator.material.toneMapped = false;
const shortStroke = new T.Color(0xffdf98), fullStroke = new T.Color(0xffa858);
const reticle = shapeMesh(new T.RingGeometry(0.102, 0.125, 30), 0xffefbd);
reticle.rotation.x = -Math.PI / 2;
const stoneGeo = new T.SphereGeometry(1, 14, 9),
  stonePool = [];
const heldStone = mesh(ranger.hand, stoneGeo, 0xf1bf85, 0.033, -0.058, -0.05);
heldStone.visible = false;
function takeStone() {
  let item = stonePool.find((s) => !s.used);
  if (!item) {
    const body = mesh(actors, stoneGeo, 0xf1bf85, 0, 0, 0);
    const trail = shapeMesh(new T.SphereGeometry(1, 10, 6), 0xffdb99);
    trail.material.transparent = true;
    trail.material.opacity = 0.28;
    trail.material.depthWrite = false;
    item = { body, trail, used: false };
    stonePool.push(item);
  }
  item.used = true;
  item.body.visible = item.trail.visible = false;
  return item;
}
function freeStone(s) {
  s.art.used = s.art.body.visible = s.art.trail.visible = false;
}
const dropMesh = new T.InstancedMesh(
  new T.SphereGeometry(1, 7, 5),
  new T.MeshPhysicalMaterial({
    color: 0xb8dfd4,
    roughness: 0.13,
    metalness: 0.08,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.82,
  }),
  CONFIG.splash.capacity,
);
dropMesh.count = 0;
dropMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
dropMesh.frustumCulled = false;
actors.add(dropMesh);
const dummy = new T.Object3D();
function scoreTexture(chain) {
  const c = document.createElement("canvas");
  c.width = chain > 1 ? 288 : 116;
  c.height = 72;
  const g = c.getContext("2d");
  const label = ["", "+" + CONFIG.pointsPerPad, "Double", "Triple", "Four in one"][chain];
  g.font = chain === 1 ? "bold 50px Georgia" : "italic bold 44px Georgia";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 6;
  g.strokeStyle = "#25463e";
  g.strokeText(label, c.width / 2, 37);
  g.fillStyle = chain > 1 ? "#ffda85" : "#fff4d3";
  g.fillText(label, c.width / 2, 37);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const pointTextures = cast.hops.map((_, i) => scoreTexture(i + 1)),
  pointPool = [];
function addPoint(p, chain) {
  let sprite = pointPool.find((o) => !o.visible);
  if (!sprite) {
    sprite = new T.Sprite(new T.SpriteMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    actors.add(sprite);
    sprite.layers.set(1);
    sprite.renderOrder = 8;
    pointPool.push(sprite);
  }
  sprite.visible = true;
  sprite.material.map = pointTextures[chain - 1];
  points.push({ sprite, x: p.x, z: p.z, born: sceneTime });
}
function direction() {
  return vec(aim.x, 0, aim.z - rc.z).normalize();
}
function bearing() {
  const d = direction();
  return Math.atan2(-d.x, -d.z);
}
function power() {
  if (!charge) return 0;
  return clamp((elapsed - charge.born) / CONFIG.charge.fillTime, 0, 1);
}
function rayInterval(dir) {
  let near = Infinity,
    far = 0;
  const stride = (2 * cfg.rz + cfg.rx * sx + 2) / CONFIG.charge.shoreSamples;
  for (let i = 1; i <= CONFIG.charge.shoreSamples; i++) {
    const d = i * stride;
    if (waterDepth(dir.x * d, rc.z + dir.z * d) > 0.023) {
      near = Math.min(near, d);
      far = d;
    }
  }
  return far > near ? [near, far] : null;
}
function throwStone(owner) {
  if (!charge || charge.owner !== owner) return;
  let dir = direction(),
    span = rayInterval(dir);
  if (!span) {
    dir = vec(0, 0, -1);
    span = rayInterval(dir);
  }
  const strength = power();
  charge = null;
  const [bank, far] = span;
  // Start the first bounce where a player looking past the ranger can see it.
  const near = clamp(pastRanger(dir), bank, far);
  const length = mix(near, far, mix(CONFIG.charge.shortestReach, CONFIG.charge.longestReach, strength));
  const first = mix(near, length, CONFIG.charge.firstSkip);
  const count = 2 + Number(strength >= cast.thirdSkipPower) + Number(strength >= cast.fourthSkipPower);
  let time = rc.release;
  const contacts = cast.hops.slice(0, count).map((hop, i) => {
    const d = mix(first, length, hop / cast.hops[count - 1]);
    time += cast.durations[i] * mix(0.76, 1, strength);
    return {
      x: dir.x * d,
      z: rc.z + dir.z * d,
      at: time,
      height: cast.heights[i] * mix(0.54, 1, strength),
      force: cast.forces[i] * mix(0.71, 1, strength),
    };
  });
  const s = { born: elapsed, dir, strength, contacts, hits: 0, next: 0, origin: null, art: takeStone() };
  moves.push(s);
  lastCast = s;
}
function impact(c, s, time) {
  const { x, z, force } = c,
    dirX = s.dir.x,
    dirZ = s.dir.z,
    surfaceY = waveHeight(x, z);
  const radius = CONFIG.wave.impactRadius * sizeFactor * (0.75 + 0.35 * force);
  waves.push({ x, z, force, dirX, dirZ, born: time, surfaceY, radius, rebounded: false });
  water.field.disturb(x, z, dirX, dirZ, radius, CONFIG.wave.impactDepth * force, 1.55);
  const cfg = CONFIG.splash;
  for (let i = 0; i < cfg.drops; i++) {
    const a = (TAU * (i + rng() * 0.68)) / cfg.drops,
      fan = Math.sin(a),
      forward = 0.54 + Math.cos(a) * 0.73 + rng() * 0.57;
    const speed = cfg.sideways * (0.42 + 0.65 * rng()) * force;
    const vy = cfg.lift * (0.35 + 0.78 * rng()) * force;
    drops.push({
      x: x + (dirZ * fan + dirX * forward * 0.39) * radius * 0.42,
      z: z + (-dirX * fan + dirZ * forward * 0.39) * radius * 0.42,
      surfaceY,
      vx: (dirX * forward + dirZ * fan) * speed,
      vz: (dirZ * forward - dirX * fan) * speed,
      vy,
      size: cfg.size * (0.32 + 0.94 * rng() ** 1.42) * sizeFactor,
      returnAt: (2 * vy) / cfg.gravity,
      born: time,
      returned: false,
    });
  }
  for (const p of pads) {
    if (mode !== "play") break;
    if (p.hitAt !== null || p.amount < 0.1 || !touchesLeaf(c.x, c.z, p, cast.size * sizeFactor)) continue;
    p.hitAt = time;
    const offsetX = (x - p.x) / p.size + dirX * 0.34, offsetZ = (z - p.z) / p.size + dirZ * 0.34;
    const magnitude = Math.max(0.25, Math.hypot(offsetX, offsetZ));
    p.strikeX = offsetX / magnitude;
    p.strikeZ = offsetZ / magnitude;
    c.hit = true;
    s.hits = (s.hits || 0) + 1;
    score += CONFIG.pointsPerPad;
    addPoint(p, s.hits);
    break;
  }
}
function positionAt(s, age, out) {
  if (!s.origin || age < rc.release) return false;
  let x = s.origin.x,
    y = s.origin.y,
    z = s.origin.z,
    from = rc.release;
  for (const end of s.contacts) {
    if (age <= end.at) {
      const t = clamp((age - from) / (end.at - from), 0, 1);
      out.set(
        mix(x, end.x, t),
        mix(y, 0.055 + waveHeight(end.x, end.z), t) + 4 * end.height * t * (1 - t),
        mix(z, end.z, t),
      );
      return true;
    }
    x = end.x;
    y = 0.055 + waveHeight(end.x, end.z);
    z = end.z;
    from = end.at;
  }
  return false;
}
function animateRanger(dt) {
  const age = lastCast ? sceneTime - lastCast.born : -1;
  const d = lastCast && age < rc.followTime && !charge ? lastCast.dir : direction();
  ranger.pose(
    sceneTime,
    dt,
    Math.atan2(-d.x, -d.z),
    charge ? power() : lastCast?.strength || 0,
    !!charge,
    charge ? -1 : age,
    rc,
  );
  heldStone.visible = mode === "play" && (!!charge || (age >= 0 && age < rc.release));
  const handSize = cast.size * sizeFactor / ranger.feet.scale.x;
  heldStone.scale.set(handSize, handSize * 0.56, handSize * 0.83);
}
function pastRanger(d) {
  const side = viewOfRanger.centerX + Math.sign(d.x) * viewOfRanger.halfWidth;
  const aroundSide = d.x === 0 ? Infinity : side / d.x;
  const overHat = d.z >= 0 ? Infinity : (viewOfRanger.farZ - rc.z) / d.z;
  return Math.min(aroundSide, overHat) + 0.05;
}
function setView(updatePadBank = false) {
  const sin = Math.sin(orbit),
    cos = Math.cos(orbit);
  camera.position.set((cfg.eyeZ - rc.z) * sin, cfg.eyeY, rc.z + (cfg.eyeZ - rc.z) * cos);
  camera.lookAt((cfg.lookZ - rc.z) * sin, cfg.lookY, rc.z + (cfg.lookZ - rc.z) * cos);
  camera.updateMatrixWorld();
  // Project the hat and shoulders onto the surface along the actual camera rays.
  // Keep the short power stroke and the nearest floating targets in view.
  const scale = ranger.feet.scale.x;
  const factor = (camera.position.y - 0.13) / (camera.position.y - (rc.y + 1.68 * scale));
  viewOfRanger.centerX = camera.position.x * (1 - factor);
  viewOfRanger.farZ = camera.position.z + (rc.z - camera.position.z) * factor;
  viewOfRanger.halfWidth = 0.62 * scale * factor + 0.04;
  if (updatePadBank) {
    // Keep a fixed clearance for every camera angle so aiming never moves a leaf.
    const swing = (cfg.eyeZ - rc.z) * Math.sin(Math.max(cfg.aimOrbit, cfg.idleOrbit));
    padBank.halfWidth = viewOfRanger.halfWidth + Math.abs(swing * (1 - factor));
    padBank.farZ = cfg.eyeZ + (rc.z - cfg.eyeZ) * factor;
  }
}
function updateView(dt) {
  const wanted =
    mode === "start"
      ? Math.sin(sceneTime * 0.28) * cfg.idleOrbit
      : clamp(bearing(), -0.92, 0.92) * cfg.aimOrbit;
  orbit = mix(orbit, wanted, 1 - Math.exp(-cfg.orbitResponse * dt));
  setView();
}
function step(dt) {
  if (mode === "play") elapsed = Math.min(elapsed + dt, CONFIG.roundSeconds);
  sceneTime += dt;
  const ix = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
  const iz = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
  if (ix || iz) {
    const step = (CONFIG.aimSpeed * dt) / Math.hypot(ix, iz);
    const x = aim.x + ix * step,
      z = aim.z + iz * step;
    if (waterDepth(x, z) > 0.02) aim.set(x, 0, z);
    else if (waterDepth(x, aim.z) > 0.02) aim.x = x;
    else if (waterDepth(aim.x, z) > 0.02) aim.z = z;
  }
  water.field.advance(dt);
  for (const w of waves) {
    if (w.rebounded || sceneTime - w.born < CONFIG.wave.reboundDelay) continue;
    w.rebounded = true;
    water.field.disturb(
      w.x + w.dirX * w.radius * 0.37,
      w.z + w.dirZ * w.radius * 0.37,
      w.dirX,
      w.dirZ,
      w.radius * 0.78,
      -CONFIG.wave.impactDepth * CONFIG.wave.reboundGain * w.force,
      1.16,
    );
  }
  for (const drop of drops) {
    if (drop.returned || sceneTime - drop.born < drop.returnAt) continue;
    drop.returned = true;
    water.field.disturb(
      drop.x + drop.vx * drop.returnAt,
      drop.z + drop.vz * drop.returnAt,
      0,
      1,
      CONFIG.splash.returnRadius,
      (CONFIG.splash.returnDepth * drop.size) / CONFIG.splash.size,
    );
  }
  animateRanger(dt);
  updatePads(dt);
  for (const s of moves) {
    const age = sceneTime - s.born;
    if (!s.origin && age >= rc.release) {
      s.origin = heldStone.getWorldPosition(vec(0, 0, 0));
    }
    while (s.next < s.contacts.length && age >= s.contacts[s.next].at) {
      const c = s.contacts[s.next++];
      impact(c, s, s.born + c.at);
      if (mode === "play" && (!bestThrow || s.hits > bestThrow.hits ||
          (s.hits === bestThrow.hits && s.next > bestThrow.next))) bestThrow = s;
    }
  }
  for (const s of moves) if (s.next === s.contacts.length) freeStone(s);
  moves = moves.filter((s) => s.next < s.contacts.length);
  waves = waves.filter((w) => sceneTime - w.born < CONFIG.wave.life);
  drops = drops.filter((d) => sceneTime - d.born < CONFIG.splash.life);
  points = points.filter((p) => {
    if (sceneTime - p.born < CONFIG.feedback.life) return true;
    p.sprite.visible = false;
    return false;
  });
}
function updateHud() {
  const seconds = Math.max(0, Math.ceil(CONFIG.roundSeconds - elapsed));
  const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  if ($("clock").textContent !== time) {
    $("clock").textContent = time;
    pond.style.setProperty("--remaining", (seconds / CONFIG.roundSeconds) * 100 + "%");
    pond.classList.toggle("last-seconds", seconds > 0 && seconds <= CONFIG.feedback.finalSeconds);
  }
  if ($("score").textContent !== String(score)) $("score").textContent = score;
}
function startRound() {
  if (paused || mode === "play" || (mode === "end" && endAge < CONFIG.restartLock)) return;
  const fromTitle = mode === "start";
  if (mode === "end") {
    roundSeed = (Math.imul(roundSeed, 1664525) + 1013904223) >>> 0;
    layoutMirror = -layoutMirror;
    layoutPhase = seeded(roundSeed)() * TAU;
  }
  mode = "play";
  orbit = 0;
  shadowTime = -Infinity;
  setView();
  elapsed = sceneTime = endAge = score = 0;
  rng = seeded(roundSeed);
  water.reset();
  moves.forEach(freeStone);
  moves = [];
  waves = [];
  drops = [];
  points.forEach((p) => (p.sprite.visible = false));
  points = [];
  charge = lastCast = bestThrow = null;
  keys.clear();
  keyboardAim = false;
  aim.set(0, 0, 0);
  ranger.reset();
  for (const p of pads) {
    const { x, z } = p;
    resetPad(p);
    if (fromTitle) {
      p.x = x;
      p.z = z;
    } else {
      p.riseAt = 0;
      p.amount = 0;
    }
  }
  fitLayout();
  updatePads(0);
  animateRanger(0);
  lastFrame = performance.now();
  $("overlay").hidden = true;
  $("action").disabled = false;
  pond.classList.add("playing");
  canvas.focus({ preventScroll: true });
  $("announcement").textContent = "Round started. Aim, hold for distance, then release to skip.";
  updateHud();
}
function finish() {
  mode = "end";
  endAge = 0;
  charge = null;
  keys.clear();
  keyboardAim = false;
  const newBest = score > best;
  if (newBest) {
    best = score;
    try {
      localStorage.setItem(CONFIG.storageKey, String(best));
    } catch {}
  }
  $("best").textContent = best;
  $("title").textContent = score + (score === 1 ? " lily pad" : " lily pads");
  const record = newBest ? "A new personal best." : "Personal best " + best + ".";
  let highlight = "";
  if (bestThrow?.hits > 1) highlight = bestThrow.hits + " pads with one stone. ";
  else if (bestThrow?.hits === 1) {
    const bounce = ["first", "second", "third", "fourth"][bestThrow.contacts.findIndex((c) => c.hit)];
    highlight = "Best throw hit on the " + bounce + " bounce. ";
  }
  $("message").textContent = highlight + record;
  sketch.result(bestThrow);
  $("action-text").textContent = "Press R or tap to restart";
  $("action").disabled = true;
  $("overlay").hidden = false;
  pond.classList.remove("playing");
  $("announcement").textContent = "Round complete. Final score " + score + ". Best score " + best + ".";
}
function advance(now) {
  if (now <= lastFrame) return;
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (paused) return;
  if (mode === "start") {
    sceneTime += dt;
    water.field.advance(Math.min(dt, 0.09));
    updatePads(Math.min(dt, 0.05));
    animateRanger(Math.min(dt, 0.05));
    updateView(dt);
    return;
  }
  if (mode === "end") {
    endAge += dt;
    // Allow the final cast and its ripples to settle behind the score.
    let remaining = Math.min(dt, 0.1);
    while (remaining > 1e-9) {
      const slice = Math.min(remaining, CONFIG.simulationStep);
      step(slice);
      remaining -= slice;
    }
    if (endAge >= CONFIG.restartLock) $("action").disabled = false;
    return;
  }
  const target = Math.min(CONFIG.roundSeconds, elapsed + dt);
  while (target - elapsed > 1e-9) step(Math.min(CONFIG.simulationStep, target - elapsed));
  elapsed = target;
  updateView(dt);
  if (elapsed >= CONFIG.roundSeconds) finish();
  updateHud();
}
const splashSheets = createSplashSheets(actors, CONFIG);
const hitstone = shapeMesh(new T.SphereGeometry(cast.size, 12, 8), 0xf48f67);
hitstone.material.wireframe = true;
for (const aid of [indicator, reticle, hitstone, ...pads.map((p) => p.hitbox)]) aid.layers.set(1);
const trailAt = vec(0, 0, 0),
  flightAt = vec(0, 0, 0),
  trailDir = vec(0, 0, 0),
  localY = vec(0, 1, 0);
function drawEffects() {
  for (const s of moves) {
    const age = sceneTime - s.born,
      { body, trail } = s.art;
    body.visible = positionAt(s, age, flightAt);
    if (!body.visible) {
      trail.visible = false;
      continue;
    }
    body.position.copy(flightAt);
    const r = cast.size * sizeFactor;
    body.scale.set(r, r * 0.56, r * 0.83);
    body.rotation.set(0.25 + Math.sin(age * cast.spin) * 0.48, age * cast.spin, 0.2);
    positionAt(s, Math.max(rc.release, age - cast.trail), trailAt);
    trailDir.subVectors(flightAt, trailAt);
    trail.visible = trailDir.lengthSq() > 0.001;
    if (trail.visible) {
      trail.scale.set(r * 0.3, trailDir.length() * 0.49, r * 0.3);
      trail.position.copy(flightAt).lerp(trailAt, 0.5);
      trail.quaternion.setFromUnitVectors(localY, trailDir.normalize());
    }
  }
  let count = 0;
  for (let i = Math.max(0, drops.length - CONFIG.splash.capacity); i < drops.length; i++) {
    const d = drops[i],
      t = sceneTime - d.born,
      y = d.vy * t - (CONFIG.splash.gravity * t * t) / 2;
    if (d.returned || y < 0) continue;
    dummy.position.set(d.x + d.vx * t, y + d.surfaceY + 0.024, d.z + d.vz * t);
    const size = d.size * (1 - (0.6 * t) / CONFIG.splash.life);
    trailDir.set(d.vx, d.vy - CONFIG.splash.gravity * t, d.vz);
    const stretch = 1 + 0.29 * trailDir.length();
    dummy.quaternion.setFromUnitVectors(localY, trailDir.normalize());
    dummy.scale.set(size / stretch ** 0.3, size * stretch, size / stretch ** 0.3);
    dummy.updateMatrix();
    dropMesh.setMatrixAt(count++, dummy.matrix);
  }
  dropMesh.count = count;
  if (count) {
    dropMesh.instanceMatrix.addUpdateRange(0, count * 16);
    dropMesh.instanceMatrix.needsUpdate = true;
  }
  splashSheets(sceneTime, waves);
  for (const p of points) {
    const t = (sceneTime - p.born) / CONFIG.feedback.life;
    p.sprite.position.set(p.x, 0.36 + CONFIG.feedback.rise * t, p.z);
    const depth = -flightAt.copy(p.sprite.position).applyMatrix4(camera.matrixWorldInverse).z;
    const pixelSize = 2 * depth * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / canvas.clientHeight;
    const pop = 1 + 0.18 * Math.sin(Math.PI * Math.min(1, t * 4));
    const h = CONFIG.feedback.pointPixels * pixelSize * pop;
    const image = p.sprite.material.map.image;
    p.sprite.scale.set(h * image.width / image.height, h, 1);
    p.sprite.material.opacity = 1 - t ** 3;
  }
  const fading = lastCast && elapsed - lastCast.born < CONFIG.charge.fadeTime;
  indicator.visible = mode === "play" && !!(charge || fading);
  if (indicator.visible) {
    const d = charge ? direction() : lastCast.dir,
      strength = charge ? power() : lastCast.strength;
    const len = mix(CONFIG.charge.indicatorMin, CONFIG.charge.indicatorMax, strength) * sizeFactor;
    const start = Math.max(CONFIG.charge.indicatorGap * ranger.feet.scale.x, pastRanger(d));
    indicator.material.color.lerpColors(shortStroke, fullStroke, strength);
    indicator.position.set(d.x * (start + len / 2), 0.17, rc.z + d.z * (start + len / 2));
    indicator.quaternion.setFromUnitVectors(localY, d);
    indicator.scale.set(sizeFactor, len, sizeFactor);
  }
  reticle.visible = mode === "play" && keyboardAim && !charge;
  reticle.position.set(aim.x, 0.11, aim.z);
  const current = moves.findLast((s) => s.art.body.visible);
  hitstone.visible = debug && !!current;
  if (hitstone.visible) {
    hitstone.position.copy(current.art.body.position);
    hitstone.scale.setScalar(sizeFactor);
  }
}
function updateDebug() {
  const panel = $("debug");
  panel.hidden = !debug;
  if (!debug) return;
  let spacing = Infinity;
  for (let i = 0; i < pads.length; i++)
    for (let j = i + 1; j < pads.length; j++)
      spacing = Math.min(spacing, Math.hypot(pads[i].x - pads[j].x, pads[i].z - pads[j].z));
  const info = [
    "DEBUG" + (paused ? " · FROZEN" : ""),
    "Time left " + (CONFIG.roundSeconds - elapsed).toFixed(2) + " s  |  P freeze",
    "Closest pad spacing " + spacing.toFixed(2) + " m",
    ...pads.map(
      (p) =>
        "Pad " +
        (p.id + 1) +
        "   (" +
        p.x.toFixed(2) +
        ", " +
        p.z.toFixed(2) +
        ")   " +
        p.speed.toFixed(2) +
        " m/s",
    ),
    "Aim (" + aim.x.toFixed(2) + ", " + aim.z.toFixed(2) + ")    In flight " + moves.length,
  ].join("\n");
  if (info !== lastDebug) {
    panel.textContent = info;
    lastDebug = info;
  }
}
function render() {
  drawEffects();
  if (mode !== "play") sketch.draw(mode === "start" ? sceneTime : endAge);
  falls(sceneTime);
  jungle.userData.sway(sceneTime);
  updateDebug();
  const flying = moves.findLast((s) => s.art.body.visible);
  // When both extra views are due, refresh the older one and spread the cost across frames.
  const shadowDue = sceneTime - shadowTime >= 1 / cfg.shadowRate;
  const allowReflection = !shadowDue || water.reflectionTime < shadowTime;
  const reflected = water.update(sceneTime, waves, pads, flying?.art.body.position, camera, allowReflection);
  if (shadowDue && (!reflected || !Number.isFinite(shadowTime))) {
    renderer.shadowMap.needsUpdate = true;
    shadowTime = sceneTime;
  }
  renderer.render(scene, camera);
}
let renderWidth = 0,
  renderHeight = 0,
  nativeRatio = 1,
  qualityLevel = 0;
let lastPaintTime = 0,
  sampleTime = 0,
  sampleFrames = 0,
  fastWindows = 0;
function sizeBuffer() {
  const full = Math.min(
    nativeRatio,
    cfg.pixelRatio,
    Math.sqrt(cfg.pixelBudget / (renderWidth * renderHeight)),
  );
  renderer.setDrawingBufferSize(renderWidth, renderHeight, full * cfg.renderScales[qualityLevel]);
}
function adjustResolution(now) {
  // Use presentation intervals; input events also advance the simulation clock.
  const dt = now - lastPaintTime;
  lastPaintTime = now;
  if (dt <= 0 || dt > cfg.sampleMs || paused || document.hidden) {
    sampleTime = sampleFrames = fastWindows = 0;
    return;
  }
  sampleTime += dt;
  sampleFrames++;
  if (sampleTime < cfg.sampleMs) return;
  const average = sampleTime / sampleFrames;
  sampleTime = sampleFrames = 0;
  fastWindows = average < cfg.fastFrameMs ? fastWindows + 1 : 0;
  const before = qualityLevel;
  if (average > cfg.slowFrameMs) qualityLevel = Math.min(qualityLevel + 1, cfg.renderScales.length - 1);
  else if (fastWindows >= cfg.recoveryWindows) qualityLevel = Math.max(0, qualityLevel - 1);
  if (before !== qualityLevel) {
    fastWindows = 0;
    sizeBuffer();
    water.resize(sx);
  }
}
function resize() {
  const width = Math.max(1, canvas.clientWidth),
    height = Math.max(1, canvas.clientHeight),
    aspect = width / height;
  const dpr = window.devicePixelRatio || 1;
  if (width === renderWidth && height === renderHeight && dpr === nativeRatio) return;
  renderWidth = width;
  renderHeight = height;
  nativeRatio = dpr;
  sampleTime = sampleFrames = fastWindows = 0;
  const next = clamp(aspect / cfg.aspect, cfg.minWidth, cfg.maxWidth),
    ratio = next / sx;
  sx = next;
  sizeFactor = clamp(Math.sqrt(sx), 0.61, 1.1);
  worlds.scale.x = sx;
  ranger.feet.position.set(0, rc.y, rc.z);
  ranger.feet.scale.setScalar(rc.scale * mix(0.81, 1, sizeFactor));
  sizeBuffer();
  camera.aspect = aspect;
  setView(true);
  shadowTime = -Infinity;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  jungle.userData.fitWidth(sx, camera, rc.z, Math.abs(orbit) + Math.max(cfg.idleOrbit, cfg.aimOrbit));
  aim.x *= ratio;
  for (const p of pads) {
    p.x *= ratio;
    p.dx *= ratio;
    p.vx *= ratio;
    p.size = pc.sizes[p.id] * pc.size * sizeFactor;
  }
  fitLayout();
  for (const s of moves) {
    if (s.origin) s.origin.x *= ratio;
    for (const c of s.contacts) c.x *= ratio;
    s.dir.x *= ratio;
    s.dir.normalize();
  }
  for (const a of [...waves, ...drops, ...points]) a.x *= ratio;
  for (const d of drops) d.vx *= ratio;
  water.resize(sx);
  updatePads(0);
  render();
}
function screenPick(event) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(
    new T.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2),
    camera,
  );
  return ray.ray.intersectPlane(plane, vec(0, 0, 0));
}
function aimFromPointer(e, bankAllowed = false) {
  const p = screenPick(e);
  if (!p) return;
  if (waterDepth(p.x, p.z) >= 0) {
    aim.copy(p);
    keyboardAim = false;
    return;
  }
  if (!bankAllowed) return;
  const d = vec(p.x, 0, p.z - rc.z).normalize(),
    span = rayInterval(d);
  if (span) {
    const dist = clamp(Math.hypot(p.x, p.z - rc.z), ...span);
    aim.set(d.x * dist, 0, rc.z + d.z * dist);
  }
}
function cancelCharge() {
  if (paused && charge) charge.cancelOnResume = true;
  else charge = null;
}
pond.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  advance(performance.now());
  if (paused) return;
  if (mode !== "play") {
    e.preventDefault();
    startRound();
    return;
  }
  if (charge && charge.owner !== e.pointerId) return;
  e.preventDefault();
  aimFromPointer(e, true);
  keyboardAim = false;
  charge = { owner: e.pointerId, born: elapsed };
  if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
});
pond.addEventListener("pointermove", (e) => {
  if (mode !== "play" || paused) return;
  if (charge?.owner !== e.pointerId && (e.pointerType === "touch" || typeof charge?.owner === "number"))
    return;
  aimFromPointer(e, charge?.owner === e.pointerId);
});
window.addEventListener("pointerup", (e) => {
  if (charge?.owner !== e.pointerId) return;
  advance(performance.now());
  if (paused) {
    cancelCharge();
    return;
  }
  aimFromPointer(e, true);
  throwStone(e.pointerId);
});
window.addEventListener("pointercancel", (e) => {
  if (charge?.owner === e.pointerId) cancelCharge();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
$("action").addEventListener("click", (e) => {
  if (e.detail === 0) startRound();
});
window.addEventListener(
  "keydown",
  (e) => {
    if (e.code === "Space" || e.key.startsWith("Arrow")) e.preventDefault();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    advance(performance.now());
    if (e.code === "KeyD" && e.shiftKey && !e.repeat) {
      debug = !debug;
      if (!debug) {
        paused = false;
        if (charge?.cancelOnResume) charge = null;
      }
      pads.forEach((p) => (p.hitbox.visible = debug && p.hitAt === null));
      return;
    }
    if (debug && e.code === "KeyP" && !e.repeat) {
      paused = !paused;
      keys.clear();
      if (!paused && charge?.cancelOnResume) charge = null;
      return;
    }
    if (paused) return;
    if (mode === "play" && e.key.startsWith("Arrow")) {
      keys.add(e.key);
      keyboardAim = true;
      return;
    }
    if (e.repeat) return;
    if ((mode === "start" && e.code === "Space") || (mode === "end" && e.code === "KeyR")) startRound();
    else if (mode === "play" && e.code === "Space" && !charge) {
      keyboardAim = true;
      charge = { owner: "space", born: elapsed };
    }
  },
  { passive: false },
);
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    advance(performance.now());
    if (charge?.owner === "space") {
      if (paused) cancelCharge();
      else throwStone("space");
    }
  }
  if (keys.has(e.key)) {
    advance(performance.now());
    keys.delete(e.key);
  }
});
function cancelInput() {
  keys.clear();
  cancelCharge();
}
window.addEventListener("blur", cancelInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelInput();
});
pads.forEach(resetPad);
resize();
updateHud();
new ResizeObserver(resize).observe(pond);
let drewPausedFrame = false;
function frame(now) {
  advance(now);
  adjustResolution(now);
  if (!document.hidden && (!paused || !drewPausedFrame)) render();
  drewPausedFrame = paused && !document.hidden;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
