// A damped shallow-water field in metres. Rendering and buoyancy read the same field.
import { T, clamp, pondDepth } from "./scenery.js";

function sample(grid, values, u, v) {
  const gx = clamp(u * (grid.cols - 1), 0, grid.cols - 1),
    gz = clamp(v * (grid.rows - 1), 0, grid.rows - 1);
  const x = Math.min(gx | 0, grid.cols - 2),
    z = Math.min(gz | 0, grid.rows - 2),
    i = z * grid.cols + x;
  const fx = gx - x,
    fz = gz - z;
  return (
    (1 - fz) * (values[i] + fx * (values[i + 1] - values[i])) +
    fz * (values[i + grid.cols] + fx * (values[i + grid.cols + 1] - values[i + grid.cols]))
  );
}

export function createWaveField(cfg) {
  const tuning = cfg.wave;
  let grid,
    texture,
    accumulator = 0,
    time = 0,
    nextPour = 0,
    pourIndex = 0,
    dirty = true;
  const wind = cfg.wave.wind;

  function resize(sx) {
    // A dry guard cell surrounds the entire irregular shoreline.
    const rx = cfg.rx * sx,
      rz = cfg.rz,
      spanX = rx * 2.25,
      spanZ = rz * 2.25;
    if (grid && grid.spanX === spanX) return;
    const cols = Math.ceil(spanX / tuning.cell) + 3,
      rows = Math.ceil(spanZ / tuning.cell) + 3;
    const count = cols * rows,
      dx = spanX / (cols - 1),
      dz = spanZ / (rows - 1);
    const current = new Float32Array(count),
      previous = new Float32Array(count),
      wet = new Uint8Array(count);
    const speedX = new Float32Array(count),
      speedZ = new Float32Array(count),
      retention = new Float32Array(count);
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const u = i / (cols - 1),
          v = j / (rows - 1),
          depth = pondDepth((u - 0.5) * spanX, (v - 0.5) * spanZ, rx, rz);
        if (depth <= 0) continue;
        const k = j * cols + i,
          deep = clamp(depth / 0.25, 0, 1);
        const speed = tuning.speed * (0.58 + 0.42 * deep);
        wet[k] = 1;
        speedX[k] = ((speed * tuning.step) / dx) ** 2;
        speedZ[k] = ((speed * tuning.step) / dz) ** 2;
        retention[k] = Math.exp(-(tuning.damping + (1 - deep) * tuning.bankDamping) * tuning.step);
        if (grid) {
          current[k] = sample(grid, grid.current, u, v);
          previous[k] = sample(grid, grid.previous, u, v);
        }
      }
    // A missing neighbour has the height of the boundary cell (zero outward flux).
    // Most of the pond can be scanned in contiguous runs. Only the shore needs
    // indirect neighbours to implement the reflecting boundary.
    const runs = [],
      shore = [];
    for (let z = 1; z < rows - 1; z++) {
      let start = 0;
      for (let x = 1; x < cols; x++) {
        const k = z * cols + x;
        if (wet[k] && wet[k - 1] && wet[k + 1] && wet[k - cols] && wet[k + cols]) {
          if (!start) start = k;
        } else {
          if (start) runs.push(start, k);
          start = 0;
          if (wet[k])
            shore.push(
              k,
              wet[k - 1] ? k - 1 : k,
              wet[k + 1] ? k + 1 : k,
              wet[k - cols] ? k - cols : k,
              wet[k + cols] ? k + cols : k,
            );
        }
      }
    }
    const pixels = new Uint8Array(count * 4);
    // Zero is encoded in the red/green pair; dry cells also need a neutral normal.
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 128;
      pixels[i + 2] = pixels[i + 3] = 128;
    }
    texture?.dispose();
    texture = new T.DataTexture(pixels, cols, rows, T.RGBAFormat);
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    grid = {
      cols,
      rows,
      spanX,
      spanZ,
      dx,
      dz,
      current,
      previous,
      wet,
      speedX,
      speedZ,
      retention,
      runs: Int32Array.from(runs),
      shore: Int32Array.from(shore),
      pixels,
      fallX: cfg.falls.x * sx,
      sx,
    };
    dirty = true;
  }

  function disturb(x, z, dirX, dirZ, radius, amplitude, stretch = 1) {
    if (!grid) return;
    const g = grid,
      range = radius * stretch * 2.8;
    const x0 = Math.max(1, Math.floor((x - range + g.spanX * 0.5) / g.dx));
    const x1 = Math.min(g.cols - 2, Math.ceil((x + range + g.spanX * 0.5) / g.dx));
    const z0 = Math.max(1, Math.floor((z - range + g.spanZ * 0.5) / g.dz));
    const z1 = Math.min(g.rows - 2, Math.ceil((z + range + g.spanZ * 0.5) / g.dz));
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const k = j * g.cols + i;
        if (!g.wet[k]) continue;
        const px = i * g.dx - g.spanX * 0.5 - x,
          pz = j * g.dz - g.spanZ * 0.5 - z;
        const along = (px * dirX + pz * dirZ) / (radius * stretch),
          across = (px * dirZ - pz * dirX) / radius;
        const q = along * along + across * across;
        if (q > 7) continue;
        const displacement = amplitude * (q - 1) * Math.exp(-q);
        g.current[k] = clamp(g.current[k] + displacement, -tuning.maxHeight, tuning.maxHeight);
        g.previous[k] = clamp(g.previous[k] + displacement * 0.9, -tuning.maxHeight, tuning.maxHeight);
      }
    dirty = true;
  }

  function tick() {
    const g = grid,
      { current, previous, runs, shore, cols, speedX, speedZ, retention } = g;
    for (let r = 0; r < runs.length; r += 2) {
      for (let k = runs[r], end = runs[r + 1]; k < end; k++) {
        const h = current[k];
        previous[k] =
          h +
          (h - previous[k]) * retention[k] +
          (current[k - 1] + current[k + 1] - 2 * h) * speedX[k] +
          (current[k - cols] + current[k + cols] - 2 * h) * speedZ[k];
      }
    }
    for (let i = 0; i < shore.length; i += 5) {
      const k = shore[i],
        h = current[k];
      previous[k] =
        h +
        (h - previous[k]) * retention[k] +
        (current[shore[i + 1]] + current[shore[i + 2]] - 2 * h) * speedX[k] +
        (current[shore[i + 3]] + current[shore[i + 4]] - 2 * h) * speedZ[k];
    }
    g.current = previous;
    g.previous = current;
    time += tuning.step;
    if (time >= nextPour) {
      const i = ++pourIndex;
      const x = g.fallX + (Math.sin(i * 2.399) * 0.5 - 0.14) * g.sx;
      disturb(
        x,
        cfg.falls.z + 0.12 + 0.06 * Math.sin(i * 1.63),
        0,
        1,
        0.19,
        0.086 + 0.028 * Math.sin(i * 3.87),
        1.24,
      );
      nextPour = time + 0.135 + 0.058 * (1 + Math.sin(i * 2.23));
    }
    dirty = true;
  }
  return {
    resize,
    disturb,
    advance(dt) {
      accumulator += dt;
      while (accumulator + 1e-10 >= tuning.step) {
        tick();
        accumulator -= tuning.step;
      }
    },
    reset() {
      grid?.current.fill(0);
      grid?.previous.fill(0);
      accumulator = time = nextPour = pourIndex = 0;
      dirty = true;
    },
    height(x, z, t) {
      let h = 0;
      for (const [kx, kz, frequency, amp] of wind) h += amp * Math.sin(kx * x + kz * z + t * frequency);
      return h + (grid ? sample(grid, grid.current, x / grid.spanX + 0.5, z / grid.spanZ + 0.5) : 0);
    },
    upload() {
      const g = grid;
      if (dirty) {
        const { current, pixels, cols, runs, shore } = g;
        const heightScale = 32767.5 / tuning.maxHeight;
        const slopeX = 127 / (2 * g.dx * tuning.slopeRange),
          slopeZ = 127 / (2 * g.dz * tuning.slopeRange);
        function encode(k, left, right, up, down) {
          const j = 4 * k,
            code = clamp(32768 + current[k] * heightScale, 0, 65535) | 0;
          pixels[j] = code >> 8;
          pixels[j + 1] = code & 255;
          pixels[j + 2] = clamp(128.5 + (current[right] - current[left]) * slopeX, 0, 255);
          pixels[j + 3] = clamp(128.5 + (current[down] - current[up]) * slopeZ, 0, 255);
        }
        for (let r = 0; r < runs.length; r += 2) {
          for (let k = runs[r], end = runs[r + 1]; k < end; k++) encode(k, k - 1, k + 1, k - cols, k + cols);
        }
        for (let i = 0; i < shore.length; i += 5) {
          encode(shore[i], shore[i + 1], shore[i + 2], shore[i + 3], shore[i + 4]);
        }
        texture.needsUpdate = true;
        dirty = false;
      }
      return texture;
    },
    // A texture samples at texel centres, while the CPU grid includes both endpoints.
    uvTransform(out) {
      return out.set(
        (grid.cols - 1) / (grid.cols * grid.spanX),
        (grid.rows - 1) / (grid.rows * grid.spanZ),
        0.5,
        0.5,
      );
    },
  };
}
