// A side view of the throw. Each arc ends at a real contact with the surface.
export function createSkipSketch(canvas) {
  const ink = canvas.getContext("2d");
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const width = 188, height = 49, waterline = 35;
  canvas.width = width * 2;
  canvas.height = height * 2;
  ink.scale(2, 2);
  let marks = [
    { x: 76, arc: 18, duration: 0.54, hit: false },
    { x: 133, arc: 12, duration: 0.34, hit: false },
    { x: 174, arc: 7, duration: 0.26, hit: true },
  ];
  function result(stone) {
    canvas.hidden = !stone || !stone.next;
    if (canvas.hidden) return;
    const reached = stone.contacts.slice(0, stone.next);
    const start = stone.origin, last = reached.at(-1);
    const length = Math.max(0.01, Math.hypot(last.x - start.x, last.z - start.z));
    let before = 0;
    marks = reached.map((c) => {
      const distance = Math.hypot(c.x - start.x, c.z - start.z);
      const mark = { x: 8 + (166 * distance) / length, arc: 4 + c.height * 16, duration: c.at - before, hit: !!c.hit };
      before = c.at;
      return mark;
    });
    canvas.setAttribute("aria-label", "Best throw. " + reached.length + " water contacts, " + stone.hits + " lily pads hit.");
  }
  function draw(time) {
    if (canvas.hidden) return;
    ink.clearRect(0, 0, width, height);
    ink.lineCap = "round";
    const duration = marks.reduce((sum, p) => sum + p.duration, 0);
    let age = quiet.matches ? duration : time % (duration + 1.65);
    let x = 8, y = waterline - 6, stoneX = x, stoneY = y;
    for (const p of marks) {
      const lift = 2 * p.arc;
      const cy = (y + waterline) / 2 - lift;
      ink.strokeStyle = "rgba(255,242,208,.82)";
      ink.lineWidth = 1.25;
      ink.setLineDash([2, 3.5]);
      ink.beginPath();
      ink.moveTo(x, y);
      ink.quadraticCurveTo((x + p.x) / 2, cy, p.x, waterline);
      ink.stroke();
      ink.setLineDash([]);
      const t = Math.max(0, Math.min(1, age / p.duration));
      if (age >= 0) {
        stoneX = x + (p.x - x) * t;
        stoneY = (1-t)**2 * y + 2*(1-t)*t * cy + t*t * waterline;
      }
      age -= p.duration;
      ink.beginPath();
      if (p.hit) {
        ink.ellipse(p.x, waterline + 1, 9, 3.6, -0.14, 0.22, Math.PI * 2 - 0.35);
        ink.lineTo(p.x + 1, waterline + 1);
        ink.closePath();
        ink.fillStyle = "#c9dc8e";
        ink.fill();
      } else {
        ink.ellipse(p.x, waterline + 2, 6, 1.9, 0, 0.17, Math.PI * 1.84);
        ink.strokeStyle = "rgba(210,237,217,.75)";
        ink.stroke();
      }
      if (age >= 0 && age < 0.36 && !quiet.matches) {
        ink.beginPath();
        ink.ellipse(p.x, waterline + 2, 7 + 22 * age, 2 + 5 * age, 0, 0, Math.PI * 2);
        ink.strokeStyle = "rgba(244,236,195," + (1 - age / 0.36) + ")";
        ink.stroke();
      }
      x = p.x;
      y = waterline;
    }
    if (age <= 0.14) {
      ink.beginPath();
      ink.ellipse(stoneX, stoneY - 2, 4.1, 2.4, -0.3, 0, Math.PI * 2);
      ink.fillStyle = "#ffd389";
      ink.fill();
    }
  }
  return { draw, result };
}
