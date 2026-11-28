import { T, TAU, clamp, mix, vec, mesh, group, limb, batchStatic, geometry, ball, box } from "./scenery.js";

function turnedMesh(points, segments = 32) {
  return new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r, y)),
    segments,
  );
}
export function createRanger(scene) {
  const feet = group(scene),
    waist = group(feet, 0, 0.48, 0),
    chest = group(waist),
    head = group(chest, 0, 0.72, 0);
  const skin = 0xbb7955,
    hair = 0x4e352b,
    cloth = 0x5f806b,
    pack = 0xaa7744,
    leather = 0x68462f;
  for (const side of [-1, 1]) {
    const x = side * 0.155,
      z = side * 0.075;
    const leg = mesh(feet, ball, 0x4a6155, x, 0.34, z, 0.137, 0.29, 0.145);
    leg.rotation.z = side * 0.13;
    mesh(feet, ball, 0xccb385, x + side * 0.018, 0.199, z, 0.108, 0.118, 0.113);
    mesh(feet, ball, leather, x + side * 0.025, 0.104, z - 0.052, 0.141, 0.101, 0.194);
    mesh(feet, ball, 0x45372b, x + side * 0.025, 0.053, z - 0.06, 0.146, 0.043, 0.2);
  }
  mesh(chest, ball, cloth, 0, 0.31, 0, 0.345, 0.435, 0.219);
  mesh(chest, ball, 0xcc7941, 0, 0.574, 0, 0.245, 0.103, 0.196);
  const scarf = mesh(chest, ball, 0xd7763f, -0.191, 0.47, 0.137, 0.061, 0.175, 0.048);
  scarf.rotation.z = -0.43;
  mesh(head, ball, skin, 0, 0, -0.022, 0.261, 0.29, 0.232);
  mesh(head, ball, hair, 0, 0.059, 0.069, 0.264, 0.224, 0.213);
  for (const side of [-1, 1]) {
    mesh(head, ball, skin, side * 0.252, -0.004, -0.02, 0.056, 0.086, 0.059);
    mesh(head, ball, 0x342d23, side * 0.11, 0.009, -0.226, 0.026, 0.033, 0.019);
    mesh(head, ball, hair, side * 0.19, 0.078, -0.123, 0.061, 0.139, 0.082);
  }
  mesh(head, ball, skin, 0, -0.035, -0.242, 0.062, 0.056, 0.062);
  const hat = group(head, 0, 0.14, 0);
  hat.rotation.z = -0.053;
  const brim = mesh(
    hat,
    turnedMesh([
      [0.015, 0.006],
      [0.24, 0.008],
      [0.395, -0.007],
      [0.433, 0.024],
      [0.437, 0.043],
      [0.405, 0.039],
      [0.25, 0.044],
      [0.015, 0.058],
    ]),
    0xe0bd77,
    0,
    0,
    0,
  );
  brim.scale.z = 0.92;
  mesh(
    hat,
    turnedMesh([
      [0.245, 0.029],
      [0.271, 0.065],
      [0.236, 0.222],
      [0.184, 0.27],
      [0.069, 0.267],
      [0.004, 0.259],
    ]),
    0xd4ae68,
    0,
    0,
    0,
  );
  mesh(
    hat,
    turnedMesh([
      [0.274, 0.062],
      [0.264, 0.106],
    ]),
    leather,
    0,
    0,
    0,
  );
  mesh(hat, box, 0xd8b578, 0.005, 0.084, 0.265, 0.078, 0.043, 0.015);
  for (const side of [-1, 1]) {
    const strap = mesh(chest, ball, leather, side * 0.19, 0.317, 0.132, 0.046, 0.302, 0.071);
    strap.rotation.z = side * -0.17;
  }
  mesh(chest, ball, leather, 0, 0.244, 0.218, 0.236, 0.257, 0.12);
  mesh(chest, ball, pack, 0, 0.243, 0.258, 0.218, 0.233, 0.121);
  mesh(chest, ball, 0xc49658, 0, 0.331, 0.292, 0.224, 0.13, 0.113);
  mesh(chest, box, leather, 0, 0.236, 0.377, 0.055, 0.155, 0.021);
  mesh(chest, box, 0xd4b173, 0, 0.242, 0.393, 0.069, 0.046, 0.013);
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = group(chest, side * 0.26, 0.469, 0);
    mesh(shoulder, ball, cloth, side * 0.045, -0.089, 0, 0.124, 0.15, 0.132);
    const elbow = group(shoulder, side * 0.068, -0.198, 0);
    limb(elbow, vec(0, 0, 0), vec(side * 0.041, -0.18, -0.02), 0.079, skin);
    const hand = group(elbow, side * 0.052, -0.224, -0.029);
    mesh(hand, ball, skin, 0, 0, 0, 0.086, 0.104, 0.083);
    arms.push({ shoulder, elbow, hand });
  }
  // Batch only rigid parts; the shoulders, elbows and neck retain their pivots.
  for (const node of [head, ...arms.map((a) => a.hand)]) batchStatic(node);
  for (const pivot of [feet, chest]) {
    const clothing = group(pivot);
    clothing.add(...pivot.children.filter((child) => child.isMesh));
    batchStatic(clothing);
  }
  let yaw = 0;
  return {
    feet,
    hand: arms[1].hand,
    reset() {
      yaw = 0;
    },
    pose(t, dt, bearing, strength, charging, castAge, cfg) {
      yaw += (bearing - yaw) * (1 - Math.exp(-cfg.turnRate * dt));
      feet.rotation.y = yaw * 0.76;
      const draw = 0.27 + 0.73 * strength;
      let pull = charging ? draw : 0;
      let arm = -0.23 - pull * 1.28, twist = -pull * 0.37, lean = -pull * 0.11;
      if (castAge >= 0 && castAge < cfg.followTime) {
        const swing = clamp(castAge / cfg.release, 0, 1),
          recover = clamp((castAge - cfg.release) / (cfg.followTime - cfg.release), 0, 1);
        const smooth = swing * swing * (3 - 2 * swing);
        pull = draw * (1 - smooth);
        arm = mix(mix(-0.23 - 1.28 * draw, 1.06 + 0.48 * strength, smooth), -0.23, recover);
        twist = mix(mix(-0.37 * draw, 0.22 + 0.15 * strength, smooth), 0, recover);
        lean = mix(mix(-0.11 * draw, 0.09 + 0.07 * strength, smooth), 0, recover);
      }
      waist.position.y = 0.48 + 0.012 * Math.sin(t * 2.15) - 0.035 * pull;
      waist.rotation.x = -lean;
      chest.rotation.y = twist + yaw * 0.1;
      head.rotation.y = yaw * 0.14 - twist * 0.4;
      head.rotation.x = -0.026 + 0.023 * Math.sin(t * 1.54) - 0.06 * pull;
      arms[1].shoulder.rotation.set(arm, 0, 0.31 + 0.28 * pull);
      arms[1].elbow.rotation.x = 0.85 - 0.46 * pull;
      arms[0].shoulder.rotation.set(0.13 + 0.31 * pull, 0, -0.23 - 0.26 * pull);
      arms[0].elbow.rotation.x = 0.45;
    },
  };
}

// These vertices define both the cupped leaf and its collision outline.
export const leafOutline = [];
const sides = 42,
  gap = 0.155;
for (let i = 0; i <= sides; i++) {
  const a = gap + ((TAU - gap * 2) * i) / sides,
    r = 0.96 + 0.037 * Math.sin(3 * a + 0.3) + 0.019 * Math.sin(7 * a);
  leafOutline.push([Math.cos(a) * r, Math.sin(a) * r * 0.92]);
}
leafOutline.push([0.09, 0]);
function lilyGeometry() {
  const pos = [],
    uv = [],
    colors = [],
    idx = [];
  for (const [ring, height, shade] of [
    [0.02, 0.025, 0.74],
    [0.54, 0.024, 0.93],
    [0.96, 0.078, 1.04],
    [1, 0.057, 0.99],
    [0.98, -0.035, 0.63],
  ]) {
    leafOutline.forEach(([x, z], i) => {
      pos.push(x * ring, height + 0.021 * Math.sin(i * 0.62) * ring * ring, z * ring);
      uv.push(0.5 + x * ring * 0.48, 0.5 - z * ring * 0.48);
      const vein = (i % 5 === 0 ? 0.86 : 1) * shade;
      colors.push(vein, shade, vein * 0.93);
    });
  }
  const n = leafOutline.length;
  for (let j = 1; j < 5; j++)
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n,
        a = (j - 1) * n + i,
        b = (j - 1) * n + next;
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  const leaf = geometry(pos, idx, colors);
  leaf.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  return leaf;
}
const leafShape = lilyGeometry();
function leafSurface() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const shade = g.createRadialGradient(128, 128, 4, 128, 128, 124);
  shade.addColorStop(0, "#bacb99");
  shade.addColorStop(0.48, "#edf2da");
  shade.addColorStop(0.91, "#fff6dc");
  shade.addColorStop(1, "#ceb097");
  g.fillStyle = shade;
  g.fillRect(0, 0, 256, 256);
  // Forking veins follow each cupped lobe. A light edge catches the sun on just one side of a vein.
  g.translate(128, 128);
  g.lineCap = "round";
  for (let i = 0; i < 13; i++) {
    g.save();
    g.rotate((i + 0.38) * TAU / 13);
    const bend = 6 * Math.sin(i * 2.5);
    g.strokeStyle = "rgba(88,113,67,.42)";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(3, 0);
    g.quadraticCurveTo(49, bend - 6, 119, bend);
    g.stroke();
    g.lineWidth = 1.1;
    g.strokeStyle = "rgba(255,255,217,.78)";
    g.beginPath();
    g.moveTo(5, 1);
    g.quadraticCurveTo(49, bend - 4, 116, bend + 1);
    g.stroke();
    g.strokeStyle = "rgba(124,145,91,.48)";
    for (let j = 1; j < 5; j++) {
      const along = j * 20, y = bend * along / 120;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(along, y);
        g.quadraticCurveTo(along + 13, y + side * 3, along + 25, y + side * (5 + j * 2.5));
        g.stroke();
      }
    }
    g.restore();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide, roughness: 0.58 });
}
const waxyLeaf = leafSurface();
const padColors = [0x9db94f, 0x87af62, 0xb3c865, 0x84ac50];
export function createLily(scene, id, flower) {
  const root = group(scene),
    body = group(root);
  mesh(body, leafShape, padColors[id % padColors.length], 0, 0, 0);
  if (flower) {
    for (const [n, dist, length, y, tilt, tint] of [
      [9, 0.2, 0.224, 0.145, 0.88, 0xef9f9c],
      [7, 0.115, 0.19, 0.211, 0.59, 0xf6c1b3],
      [5, 0.057, 0.145, 0.24, 0.38, 0xffe2ba],
    ]) {
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + y;
        const petal = mesh(
          body,
          ball,
          tint,
          -0.12 + Math.sin(a) * dist,
          y,
          0.055 + Math.cos(a) * dist,
          0.079,
          length,
          0.05,
        );
        petal.rotation.order = "YXZ";
        petal.rotation.set(tilt, a, 0);
      }
    }
    mesh(body, ball, 0xf2b538, -0.12, 0.311, 0.055, 0.084, 0.068, 0.084);
  }
  batchStatic(body);
  body.children.find((m) => m.geometry === leafShape).material = waxyLeaf;
  const outline = new T.BufferGeometry().setFromPoints(leafOutline.map(([x, z]) => vec(x, 0.105, z)));
  const hitbox = new T.LineLoop(outline, new T.LineBasicMaterial({ color: 0xffee82, depthTest: false }));
  hitbox.renderOrder = 10;
  hitbox.visible = false;
  root.add(hitbox);
  return { root, hitbox };
}

// Allow a pebble touching the rim, but keep the cutout at the front of the pad playable.
export function touchesLeaf(x, z, pad, stoneRadius) {
  const relX = x - pad.x,
    relZ = z - pad.z,
    r = pad.size * pad.amount;
  if (r <= 0 || Math.hypot(relX, relZ) > r * 1.03 + stoneRadius) return false;
  pad.root.updateMatrix();
  const m = pad.root.matrix.elements;
  // Project the actual tilted rim onto the surface at impact.
  const rimX = (point) => m[0] * point[0] + m[8] * point[1] + m[4] * 0.057;
  const rimZ = (point) => m[2] * point[0] + m[10] * point[1] + m[6] * 0.057;
  let inside = false,
    ax = rimX(leafOutline.at(-1)),
    az = rimZ(leafOutline.at(-1));
  for (const vertex of leafOutline) {
    const bx = rimX(vertex),
      bz = rimZ(vertex),
      dx = bx - ax,
      dz = bz - az;
    const t = clamp(((relX - ax) * dx + (relZ - az) * dz) / (dx * dx + dz * dz), 0, 1);
    if ((ax + t * dx - relX) ** 2 + (az + t * dz - relZ) ** 2 <= stoneRadius ** 2) return true;
    if (az > relZ !== bz > relZ && relX < (dx * (relZ - az)) / dz + ax) inside = !inside;
    ax = bx;
    az = bz;
  }
  return inside;
}
