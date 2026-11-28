import {
  T,
  TAU,
  vec,
  seeded,
  shoreline,
  geometry,
  mesh,
  group,
  limb,
  curve,
  batchStatic,
  boulder,
  box,
} from "./scenery.js";

const greens = [0x558850, 0x32775b, 0x689745, 0x397c46, 0x859f47, 0x276957];
const bark = [0x68513c, 0x806548, 0x4d5342, 0x775943];
const stones = [0x655747, 0x8a715a, 0x5b665d, 0x967c62];
const moss = [0x88a34d, 0x6c8f44, 0x9aaa56];

const bud = new T.SphereGeometry(1, 8, 6);

function broadLeaf(split, steps, columns) {
  const pos = [],
    idx = [],
    colors = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      width = (Math.sin(Math.PI * t) ** 0.77 + 0.002) * 0.245;
    for (let j = 0; j < columns; j++) {
      const side = j * 2 / (columns - 1) - 1,
        edge = Math.abs(side);
      const notch = split && edge === 1 && (i + (side > 0 ? 1 : 0)) % 5 === 2 && t > 0.22 && t < 0.91;
      const lift = Math.sin(t * Math.PI) * 0.21 - t * t * 0.12;
      pos.push(
        side * width * (notch ? 0.43 : 1),
        lift - edge * width * 0.39,
        t - edge * width * 0.34 + (notch ? 0.019 : 0),
      );
      const shade = side === 0 ? 1.18 : (side < 0 ? 0.84 : 1.02) * (i % 3 === 0 ? 0.87 : 1);
      colors.push(shade, shade, shade * 0.96);
      if (i && j) {
        const k = i * columns + j;
        idx.push(k - columns - 1, k - 1, k, k - columns - 1, k, k - columns);
      }
    }
  }
  return geometry(pos, idx, colors);
}
function pinnateFrond(steps) {
  const pos = [],
    colors = [],
    idx = [];
  const arch = (t) => Math.sin(Math.PI * t) * 0.27 - t * t * 0.15;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pos.push(-0.007, arch(t), t, 0.007, arch(t), t);
    colors.push(0.94, 1.1, 0.71, 0.94, 1.1, 0.71);
    if (i) {
      const k = i * 2;
      idx.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    }
  }
  for (let i = 1; i < steps; i++)
    for (const side of [-1, 1]) {
      const t = i / steps,
        k = pos.length / 3,
        y = arch(t);
      const wide = (0.07 + Math.sin(Math.PI * t) * 0.16) * side;
      pos.push(
        0,
        y,
        t - 0.448 / steps,
        wide * 0.62,
        y + 0.012,
        t + 0.032,
        wide,
        y - 0.066,
        t + 0.114,
        wide * 0.5,
        y - 0.002,
        t + 0.08,
        0,
        y,
        t + 0.288 / steps,
      );
      colors.push(0.87, 0.97, 0.76, 1, 1, 1, 0.88, 0.94, 0.81, 0.7, 0.81, 0.75, 0.77, 0.89, 0.69);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4);
    }
  return geometry(pos, idx, colors);
}
const blades = [broadLeaf(false, 18, 5), broadLeaf(true, 24, 5), pinnateFrond(16)];
const smallBlades = [broadLeaf(false, 8, 3), broadLeaf(true, 14, 3), pinnateFrond(10)];
function rosette(parent, x, y, z, size, type, rng, count = 9) {
  const shapes = size < 1.6 || z < -7 ? smallBlades : blades;
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count + rng() * 0.34,
      length = size * (0.72 + rng() * 0.48);
    const blade = mesh(
      parent,
      shapes[type],
      greens[Math.floor(rng() * greens.length)],
      x,
      y,
      z,
      length * (type === 2 ? 1.14 : 1),
      length,
      length,
    );
    blade.rotation.order = "YXZ";
    blade.rotation.set(-0.12 - rng() * 0.69, a, (rng() - 0.5) * 0.24);
  }
}

function bankMesh(cfg, rng) {
  const rings = [0.94, 1, 1.026, 1.07, 1.15, 1.35, 1.72, 2.4, 3.6, 7, 12];
  const heights = [-0.28, -0.018, 0.085, 0.17, 0.27, 0.42, 0.65, 0.82, 1.1, 1.4, 1.45];
  const tints = [
    0x989271, 0x9d926d, 0xb49b67, 0xa5a15c, 0x7e9b4e, 0x779452, 0x648954, 0x507850, 0x4a7454, 0x416e53,
    0x416e53,
  ];
  const pos = [],
    colors = [],
    idx = [];
  const n = 128;
  for (let r = 0; r < rings.length; r++)
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n,
        edge = shoreline(a),
        d = rings[r] * edge;
      const undulate =
        r < 2
          ? 0
          : Math.min(0.41, (rings[r] - 1) * 0.78) *
            (Math.sin(a * 6 + 0.4) + 0.4 * Math.cos(a * 11 + r * 0.7));
      pos.push(Math.cos(a) * cfg.rx * d, heights[r] + undulate, Math.sin(a) * cfg.rz * d);
      const c = new T.Color(tints[r]).multiplyScalar(0.91 + rng() * 0.14);
      colors.push(c.r, c.g, c.b);
      if (r) {
        const j = (i + 1) % n,
          k = r * n,
          p = k - n;
        idx.push(p + i, p + j, k + i, p + j, k + j, k + i);
      }
    }
  return geometry(pos, idx, colors);
}

export function buildJungle(scene, cfg) {
  const root = group(scene),
    rng = seeded(cfg.seed);
  const pick = (values) => values[Math.floor(rng() * values.length)];
  mesh(root, bankMesh(cfg, rng), 0xffffff, 0, 0, 0);

  const ledge = (() => {
    const pos = [],
      idx = [],
      tints = [],
      n = 11;
    for (const [y, r, tint] of [
      [-0.95, 0.77, 0.58],
      [-0.61, 1, 0.72],
      [0.31, 1.07, 0.86],
      [0.75, 0.96, 0.88],
      [0.94, 0.67, 1],
      [1, 0.01, 1],
    ]) {
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n,
          irregular = 1 + 0.105 * Math.sin(i * 4.12 + 0.5);
        pos.push(Math.cos(a) * r * irregular, y + 0.087 * Math.sin(i * 2.1) * r, Math.sin(a) * r * irregular);
        const light = tint * (0.89 + 0.14 * (0.5 + 0.5 * Math.sin(i * 3.2)));
        tints.push(light, light, light);
        const k = pos.length / 3 - 1;
        if (k >= n) {
          const next = k - i + ((i + 1) % n);
          idx.push(k - n, k, next, k - n, next, next - n);
        }
      }
    }
    return geometry(pos, idx, tints);
  })();
  function outcrop(x, y, z, sx, sy, sz, cap = true) {
    const cluster = group(root);
    cluster.userData.anchorX = x;
    const turn = rng() * TAU,
      tilt = (rng() - 0.5) * 0.13;
    const m = mesh(cluster, ledge, pick(stones), x, y, z, sx, sy, sz);
    m.rotation.set(tilt, turn, 0.04);
    if (cap) {
      const capMesh = mesh(cluster, ledge, pick(moss), x, y + sy * 0.82, z, sx * 0.92, sy * 0.22, sz * 0.94);
      capMesh.rotation.copy(m.rotation);
    }
  }
  // Overlapping strata make the stepped waterfall ledge on the far bank.
  for (let tier = 0; tier < 3; tier++)
    for (let i = 0; i < 7 - tier; i++) {
      const x = -0.45 + i * 1.27 + tier * 0.35,
        z = -7.25 - tier * 1.32 + Math.sin(i * 0.98) * 0.48;
      outcrop(x, 0.38 + tier * 0.82, z, 1.17 + rng() * 0.45, 1.03 + rng() * 0.23, 1.26 + rng() * 0.46);
      if (i % 2 === 0) rosette(root, x, 1.49 + tier * 0.8, z, 0.94, 2, rng, 8);
    }
  // Rocks grow in loose clusters. The inside of the lip stays clear for floating leaves.
  for (let cluster = 0; cluster < 15; cluster++) {
    const a = (cluster * TAU) / 15 + 0.14 * rng();
    if (Math.sin(a) > 0.89 && Math.abs(Math.cos(a)) < 0.3) continue;
    for (let j = 0; j < 2 + (cluster % 4); j++) {
      const angle = a + (rng() - 0.5) * 0.24,
        d = shoreline(angle) + 0.09 + rng() * 0.16;
      const size = 0.23 + rng() * 0.42;
      outcrop(
        Math.cos(angle) * cfg.rx * d,
        0.16,
        Math.sin(angle) * cfg.rz * d,
        size,
        size * 0.72,
        size * 0.78,
      );
    }
  }
  for (let i = 0; i < 155; i++) {
    const a = rng() * TAU,
      d = shoreline(a) * (1.08 + rng() * 0.76),
      x = Math.cos(a) * cfg.rx * d,
      z = Math.sin(a) * cfg.rz * d;
    if (z > 3.1 && Math.abs(x) < 1.9) continue;
    const size = (0.45 + rng() * 0.89) * (z > 3.5 ? 0.82 : 1);
    rosette(root, x, 0.17 + (d - 1) * 0.42, z, size, i % 3, rng, 5 + (i % 4));
    if (i % 8 === 0) {
      const height = size * (1 + rng() * 0.6);
      limb(root, vec(x, 0.2, z), vec(x + 0.1, height, z), 0.023, 0x597243);
      for (let j = 0; j < 3; j++) {
        const petal = mesh(
          root,
          bud,
          j % 2 ? 0xf69943 : 0xe86d43,
          x + 0.1 + (j % 2 ? 0.067 : -0.05),
          height - j * 0.091,
          z,
          0.06,
          0.135,
          0.054,
        );
        petal.rotation.z = j % 2 ? -0.85 : 0.76;
      }
    }
  }
  function tree(x, z, height, width, palm = false) {
    const arbor = group(root);
    arbor.userData.anchorX = x;
    const bottom = vec(x, 0.23, z),
      mid = vec(x + (rng() - 0.5) * 0.88, height * 0.52, z + 0.21),
      top = vec(mid.x + (rng() - 0.5) * 1.22, height, z - 0.15),
      wood = pick(bark);
    limb(arbor, bottom, mid, width, wood);
    limb(arbor, mid, top, width * 0.75, wood);
    for (let j = 0; j < 4; j++) {
      const a = rng() * TAU;
      limb(
        arbor,
        vec(x, height * 0.165, z),
        vec(x + Math.cos(a) * width * 2.1, -0.02, z + Math.sin(a) * width * 2.1),
        width * 0.29,
        wood,
      );
    }
    for (let i = 0; i < 4; i++) {
      const side = (i * TAU) / 4 + 0.35;
      const shift = vec(Math.cos(side) * width * 0.8, 0, Math.sin(side) * width * 0.8);
      const start = bottom.clone().add(shift),
        end = mid.clone().addScaledVector(shift, 0.77);
      const ridge = limb(arbor, start, end, width * 0.106, i % 2 ? 0x766248 : 0x574e3d);
      ridge.scale.z *= 0.75;
    }
    if (palm) {
      rosette(arbor, top.x, top.y, top.z, width * 5.9 + 1.25, 2, rng, 12);
      return;
    }
    for (let j = 0; j < 5; j++) {
      const a = (j * TAU) / 5 + rng(),
        arm = 1.12 + width * 1.65;
      const end = vec(top.x + Math.cos(a) * arm, top.y - 0.5 + rng() * 1.65, top.z + Math.sin(a) * arm);
      limb(arbor, top.clone().lerp(mid, 0.33), end, width * 0.4, wood);
      const crown = mesh(arbor, boulder, pick(greens), end.x, end.y, end.z, arm * 1.15, arm * 0.67, arm);
      crown.rotation.y = a;
    }
    rosette(arbor, mid.x, mid.y, mid.z, 0.65 + width * 0.8, 1, rng, 6);
  }
  // A lower, blue-green canopy fills the gaps between trunks in the distance.
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 26; i++) {
      const x = (i - 12.5) * 2.05 + (rng() - 0.5) * 1.2,
        z = -11.2 - row * 5 - rng() * 2;
      const y = 1.55 + row * 0.72 + rng() * 1.9;
      const shrub = group(root);
      shrub.userData.anchorX = x;
      const canopy = mesh(
        shrub,
        boulder,
        [0x28685a, 0x426f53, 0x527f58, 0x296456][i % 4],
        x,
        y,
        z,
        1.6 + rng() * 0.85,
        1.3 + rng() * 1.3,
        1.5 + rng(),
      );
      canopy.rotation.y = rng() * TAU;
      if (row === 0) rosette(shrub, x, y + 0.9, z + 0.45, 1.65, i % 3 === 0 ? 0 : 2, rng, 8);
    }
  // A continuous deep canopy beyond the clearing, then individual trunks nearer the water.
  for (let row = 0; row < 4; row++)
    for (let j = 0; j < 16; j++) {
      const x = (j - 7.5) * 3.3 + (rng() - 0.5) * 1.9,
        z = -13 - row * 6 - rng() * 2.5;
      tree(x, z, 4.6 + row * 0.63 + rng() * 4.6, 0.3 + rng() * 0.36, (j + row) % 4 === 0);
    }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const z = -10 + i * 1.45,
        x = s * (8.1 + rng() * 3.6 + (z > 1 ? 0.8 : 0));
      tree(x, z, 5.7 + rng() * 3.8, 0.38 + rng() * 0.38, z > 1 || i % 3 === 0);
    }
    tree(s * 8.2, 2.2, 7.7, 0.56, true);
    const overhang = group(root);
    overhang.userData.anchorX = s * 6.75;
    limb(overhang, vec(s * 8.35, 4.05, -1.95), vec(s * 5.85, 5.29, -2.75), 0.22, 0x524d33);
    rosette(overhang, s * 5.74, 5.3, -2.74, 2.45, 1, rng, 9);
    rosette(overhang, s * 6.47, 5.0, -2.35, 2.78, 2, rng, 7);
    rosette(root, s * 5.8, 1.55, -5.65, 2.65, 2, rng, 9);
    rosette(root, s * 6.7, 0.53, 5, 2.55, 1, rng, 9);
    rosette(root, s * 5.7, 0.37, 5.9, 2.15, 2, rng, 9);
  }
  // The footbridge winds away from the ledge between two real rope handrails.
  const bridge = (t) => vec(-8.4 + 7 * t, 1.65 - 0.49 * Math.sin(t * Math.PI), -7.55 - 2.1 * t);
  for (let i = 0; i <= 27; i++) {
    const p = bridge(i / 27),
      plank = mesh(root, box, i % 3 ? 0xb47b47 : 0x96613e, p.x, p.y, p.z, 0.25, 0.12, 0.96);
    plank.rotation.y = 0.29;
    if (i % 4 === 0 || i === 27)
      for (const s of [-1, 1]) {
        const base = vec(p.x + s * 0.13, p.y, p.z + s * 0.43);
        limb(root, base, base.clone().add(vec(0, 0.68, 0)), 0.045, 0x71462d);
      }
  }
  for (const s of [-1, 1])
    curve(
      root,
      Array.from({ length: 9 }, (_, i) => {
        const p = bridge(i / 8);
        return p.add(vec(s * 0.13, 0.64, s * 0.43));
      }),
      0.028,
      0xdfbb79,
      28,
    );

  for (const [x, z, dx] of [
    [-7.7, -4, 3.2],
    [7.9, -3, -3.4],
    [-9, 3, 3.3],
    [4, -13, -4.5],
  ]) {
    const start = vec(x, 7.7, z),
      end = vec(x + dx, 7.4, z - 1.5);
    const mid = start.clone().lerp(end, 0.48);
    mid.y -= 1.65;
    curve(root, [start, mid, end], 0.045, 0x516b3d);
    for (let i = 1; i < 7; i++) {
      const t = i / 7,
        p = start.clone().lerp(end, t);
      p.y -= 1.65 * Math.sin(Math.PI * t);
      mesh(root, blades[0], pick(greens), p.x, p.y, p.z, 0.65, 0.55, 0.58).rotation.set(0.8, i * 2, 0.15);
    }
  }
  // A worn stone provides a level perch for the explorer, with loose skipping stones beside it.
  const ledgeTop = group(root);
  ledgeTop.userData.anchorX = 0;
  const perch = mesh(ledgeTop, ledge, 0x93836c, 0, 0.15, 5.77, 1.12, 0.19, 0.59);
  perch.rotation.y = 0.03;
  for (let i = 0; i < 8; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (0.48 + rng() * 0.61),
      z = 5.79 + rng() * 0.54;
    mesh(root, boulder, i % 2 ? 0xa29277 : 0x887b67, x, 0.29, z, 0.12 + rng() * 0.1, 0.065, 0.115);
  }
  // Reeds catch the low light along the near edge, interspersed with heliconia.
  for (const a of [-2.75, -0.88, 0.31, 0.69, 2.38, 2.82]) {
    const d = shoreline(a) * 1.044,
      cx = Math.cos(a) * cfg.rx * d,
      cz = Math.sin(a) * cfg.rz * d;
    for (let i = 0; i < 11; i++) {
      const x = cx + (rng() - 0.5) * 0.47,
        z = cz + (rng() - 0.5) * 0.32,
        h = 0.34 + rng() * 0.67;
      const tip = vec(x + (rng() - 0.5) * 0.26, 0.11 + h, z + (rng() - 0.5) * 0.24);
      limb(root, vec(x, 0.055, z), tip, 0.012, 0x718547);
      if (i % 3 === 0) mesh(root, bud, 0x915e3b, tip.x, tip.y, tip.z, 0.028, 0.092, 0.028);
      else mesh(root, blades[0], 0x83a94c, x, 0.07, z, 0.28, h, h * 0.7).rotation.set(-0.85, i * 2.4, 0);
    }
  }
  batchStatic(root, true);
  const windTime = { value: 0 };
  for (const clump of root.children) {
    const isLeaf = blades.includes(clump.geometry) || smallBlades.includes(clump.geometry);
    clump.material = new T.MeshLambertMaterial({ vertexColors: !!clump.geometry.attributes.color, side: T.DoubleSide });
    clump.material.customProgramCacheKey = () => (isLeaf ? "leaf-wind" : "forest-surface");
    clump.material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = windTime;
      shader.vertexShader = "varying vec3 grovePosition;\nuniform float windTime;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `
        #include <project_vertex>
        grovePosition=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      `,
      );
      shader.fragmentShader = "varying vec3 grovePosition;\n" + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        #include <color_fragment>
        vec3 g=grovePosition;
        float wash=sin(g.x*2.7+g.z*1.83+sin(g.y*2.2+g.z*2.12))*sin(g.z*1.6+g.y*.9);
        float fleck=sin(g.x*19.3+g.y*8.9+g.z*17.5+2.5*sin(g.x*8.3+g.z*6.9));
        float dapple=smoothstep(.24,.76,wash+.15*fleck);
        diffuseColor.rgb*=.84+.2*dapple+.035*fleck;
        diffuseColor.rgb+=vec3(.032,.023,.005)*dapple;
      `,
      );
      if (!isLeaf) return;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        float phase=instanceMatrix[3].x*.49+instanceMatrix[3].z*.63;
        float tipWeight=position.z*position.z;
        transformed.x+=sin(windTime*1.06+phase)*.027*tipWeight;
        transformed.y+=sin(windTime*1.37+phase)*.034*tipWeight;
      `,
      );
    };
  }
  root.userData.sway = (time) => {
    windTime.value = time;
  };
  return root;
}
