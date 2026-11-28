// Shared world-space geometry. X runs along the shore, Y is height, +Z faces the player.
import * as T from "./vendor/three/three.module.min.js";

export { T };
export const TAU = Math.PI * 2;
export const clamp = T.MathUtils.clamp;
export const mix = T.MathUtils.lerp;
export const vec = (x, y, z) => new T.Vector3(x, y, z);
export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function shoreline(angle) {
  return 1 + 0.047 * Math.sin(3 * angle + 0.6) + 0.029 * Math.cos(5 * angle - 0.7);
}
export function pondDepth(x, z, rx, rz) {
  const u = x / rx,
    v = z / rz;
  return shoreline(Math.atan2(v, u)) - Math.hypot(u, v);
}
export function geometry(positions, indices, colors) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  if (colors) g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const materials = new Map();
export function material(color, vertexColors = false) {
  const key = color + "/" + vertexColors;
  if (!materials.has(key))
    materials.set(
      key,
      new T.MeshStandardMaterial({
        color,
        vertexColors,
        roughness: 0.83,
        side: T.DoubleSide,
      }),
    );
  return materials.get(key);
}
export const ball = new T.SphereGeometry(1, 16, 12);
export const boulder = new T.IcosahedronGeometry(1, 1);
export const box = new T.BoxGeometry(1, 1, 1);
const stem = new T.CylinderGeometry(0.78, 1, 1, 8);

export function mesh(parent, g, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(g, material(color, !!g.attributes.color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
export function limb(parent, from, to, radius, color) {
  const dir = to.clone().sub(from);
  const m = mesh(parent, stem, color, 0, 0, 0, radius, dir.length(), radius);
  m.position.copy(from).lerp(to, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return m;
}
export function curve(parent, points, radius, color, steps = 16) {
  const path = new T.CatmullRomCurve3(points);
  return mesh(parent, new T.TubeGeometry(path, steps, radius, 5, false), color, 0, 0, 0);
}

// Combine a fixed arrangement into one instanced draw per shape, keeping its individual tints.
export function batchStatic(root, landscape = false) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let batch = batches.get(o.geometry);
    if (!batch) batches.set(o.geometry, (batch = []));
    let anchor = null;
    for (let branch = o; branch && branch !== root; branch = branch.parent) {
      if (branch.userData.anchorX !== undefined) anchor = branch.userData.anchorX;
    }
    batch.push({
      anchor,
      matrix: new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld),
      color: o.material.color,
    });
  });
  root.clear();
  const resizable = [];
  for (const [g, items] of batches) {
    const m = new T.InstancedMesh(g, material(0xffffff, !!g.attributes.color), items.length);
    items.forEach((item, i) => {
      m.setMatrixAt(i, item.matrix);
      m.setColorAt(i, item.color);
    });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    root.add(m);
    if (landscape) resizable.push({ m, items });
  }
  if (!landscape) return;
  // Pack the instances seen from the shore or in the water first. Offscreen trees
  // stay in the same buffer so their shadows can still fall across the clearing.
  root.userData.fitWidth = (sx, camera, pivotZ, maxTurn) => {
    root.scale.x = sx;
    root.updateWorldMatrix(true, false);
    const matrix = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = new T.Frustum().setFromProjectionMatrix(matrix);
    const widen = Math.max(1, Math.min(2.2, Math.pow(sx, -0.68)));
    const local = new T.Matrix4(),
      worldBox = new T.Box3(),
      sphere = new T.Sphere();
    const orbitMargin = 2 * Math.sin(maxTurn / 2);
    for (const { m, items } of resizable) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const bounds = m.geometry.boundingBox;
      let visible = 0,
        back = items.length;
      for (const item of items) {
        local.copy(item.matrix);
        if (item.anchor !== null) {
          for (const axis of [0, 4, 8]) local.elements[axis] *= widen;
          local.elements[12] = item.anchor + (local.elements[12] - item.anchor) * widen;
        }
        matrix.multiplyMatrices(root.matrixWorld, local);
        worldBox.copy(bounds).expandByScalar(0.05).applyMatrix4(matrix).getBoundingSphere(sphere);
        sphere.radius += orbitMargin * Math.hypot(sphere.center.x, sphere.center.z - pivotZ);
        const direct = view.intersectsSphere(sphere);
        sphere.center.y *= -1;
        const slot = direct || view.intersectsSphere(sphere) ? visible++ : --back;
        m.setMatrixAt(slot, local);
        m.setColorAt(slot, item.color);
      }
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.count = items.length;
      m.computeBoundingSphere();
      m.count = visible;
      m.onBeforeShadow = () => {
        m.count = items.length;
      };
      m.onAfterShadow = () => {
        m.count = visible;
      };
    }
  };
}
