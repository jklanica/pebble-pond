import { T, TAU, clamp, mix, seeded, shoreline } from "./scenery.js";

// A fixed bed in world coordinates makes surface refraction visible, even between throws.
export function createBedTexture(cfg, aspect) {
  const w = Math.round(cfg.bedResolution * aspect),
    h = Math.round((cfg.bedResolution * cfg.rz) / cfg.rx),
    rng = seeded(cfg.seed + 38);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d"),
    image = ctx.createImageData(w, h);
  const lattice = Float32Array.from({ length: 4096 }, rng);
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y);
    let a = x - i,
      b = y - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const row = (j & 63) * 64,
      next = ((j + 1) & 63) * 64,
      l = i & 63,
      r = (i + 1) & 63;
    return mix(mix(lattice[row + l], lattice[row + r], a), mix(lattice[next + l], lattice[next + r], a), b);
  }
  for (let y = 0, k = 0; y < h; y++)
    for (let x = 0; x < w; x++, k += 4) {
      const u = x / w,
        v = y / h,
        algae = noise(u * 11 + 5, v * 9) * 0.7 + noise(u * 32, v * 25) * 0.3;
      const sand = noise(u * 49, v * 37) * 16 + noise(u * 7, v * 7) * 23 + (rng() - 0.5) * 19;
      const green = clamp((algae - 0.42) * 2.7, 0, 1);
      image.data[k] = 171 + sand - green * 63;
      image.data[k + 1] = 151 + sand - green * 36;
      image.data[k + 2] = 107 + sand * 0.79 - green * 22;
      image.data[k + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const palette = [
    [177, 161, 124],
    [142, 143, 118],
    [119, 125, 110],
    [179, 153, 114],
    [145, 151, 132],
    [108, 116, 103],
  ];
  function stone(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * 2.4);
    ctx.scale(1, 0.56 + rng() * 0.37);
    const color = palette[Math.floor(rng() * palette.length)];
    ctx.beginPath();
    const variation = rng() * 6;
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU,
        d = r * (1 + 0.085 * Math.sin(a * 3 + variation) + 0.038 * Math.cos(a * 5));
      const px = Math.cos(a) * d,
        py = Math.sin(a) * d;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.shadowColor = "rgba(31,46,36,.51)";
    ctx.shadowBlur = r * 0.23;
    ctx.shadowOffsetX = r * 0.15;
    ctx.shadowOffsetY = r * 0.21;
    const shade = ctx.createRadialGradient(-r * 0.34, -r * 0.42, 0, -r * 0.19, -r * 0.23, r * 1.31);
    const rgb = (gain) => "rgb(" + color.map((c) => Math.round(c * gain)).join(",") + ")";
    shade.addColorStop(0, rgb(1.18));
    shade.addColorStop(0.57, rgb(0.98));
    shade.addColorStop(1, rgb(0.57));
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.restore();
  }
  // Gravel accumulates in pockets along the bank; quiet stretches keep open sand.
  for (let cluster = 0; cluster < Math.ceil(64 * aspect); cluster++) {
    const angle = rng() * TAU,
      radius = shoreline(angle) * mix(0.48, 0.99, Math.sqrt(rng()));
    const x = w * (0.5 + (Math.cos(angle) * radius) / 2.25),
      y = h * (0.5 + (Math.sin(angle) * radius) / 2.25);
    const spread = cfg.bedResolution * (0.008 + 0.016 * rng());
    for (let i = 0; i < 26; i++) {
      const theta = rng() * TAU,
        dist = Math.sqrt(rng()) * spread;
      stone(
        x + Math.cos(theta) * dist * 1.6,
        y + Math.sin(theta) * dist,
        ((1 + rng() ** 3 * 5.6) * cfg.bedResolution) / 850,
      );
    }
    if (cluster % 3 === 0) stone(x, y, ((6 + rng() * 5) * cfg.bedResolution) / 850);
  }
  for (let i = 0; i < 1100 * aspect; i++)
    stone(rng() * w, rng() * h, ((0.55 + rng() * 1.8) * cfg.bedResolution) / 850);
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createWaterDetail(size) {
  const out = new Uint8Array(size * size * 4),
    cells = 8,
    rng = seeded(3309);
  const sites = Array.from({ length: cells * cells }, () => [0.12 + 0.76 * rng(), 0.12 + 0.76 * rng()]);
  for (let y = 0, k = 0; y < size; y++)
    for (let x = 0; x < size; x++, k += 4) {
      const u = (x / size) * TAU,
        v = (y / size) * TAU;
      const bend = 0.78 * Math.sin(v * 2 + u) + 0.45 * Math.cos(u - v);
      const a = 3 * u + 7 * v + bend,
        b = 6 * u - 3 * v + 0.7 * Math.cos(2 * u + v),
        c = 2 * u + 4 * v + 0.3 * Math.sin(v * 3);
      out[k] = 128 + Math.round(39 * Math.cos(a) + 41 * Math.cos(b) + 20 * Math.cos(c));
      out[k + 1] = 128 + Math.round(63 * Math.cos(a) - 20 * Math.cos(b) + 33 * Math.cos(c));
      const gx = (x / size) * cells + 0.24 * Math.sin(2 * u + v),
        gy = (y / size) * cells + 0.25 * Math.sin(2 * v - u);
      const ix = Math.floor(gx),
        iy = Math.floor(gy);
      let nearest = 9,
        second = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const cx = ix + i,
            cy = iy + j,
            site = sites[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
          const d = (cx + site[0] - gx) ** 2 + (cy + site[1] - gy) ** 2;
          if (d < nearest) {
            second = nearest;
            nearest = d;
          } else if (d < second) second = d;
        }
      const edge = Math.sqrt(second) - Math.sqrt(nearest);
      out[k + 2] = Math.round(255 * Math.exp(-edge * edge * 235));
      out[k + 3] = Math.round(255 * (0.5 + 0.25 * Math.sin(a + bend) + 0.25 * Math.cos(b)));
    }
  const texture = new T.DataTexture(out, size, size, T.RGBAFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
