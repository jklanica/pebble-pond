# Pebble Pond

**A tiny, tactile game about skipping stones across a jungle pond.**

I built Pebble Pond as a small, vibe-coded experiment in turning a simple interaction into something you can feel. Line up a throw, build a little power, and send a pebble skimming across the water. Every bounce brings a splash, a spreading ripple, and another chance to land on a drifting lily pad.

It takes seconds to learn and one minute to play. The goal is simple: hit as many lily pads as you can before time runs out.

<a href="assets/pebble-pond-gameplay.webm"><img src="assets/pebble-pond-poster.png" alt="Play the 10-second Pebble Pond gameplay video"></a>

## What you’ll find in the pond

- A full-screen, 3D pond tucked into a lush jungle setting.
- Pebbles that skip across the surface, with splashes and ripples at each impact.
- Lily pads that drift and react to the waves.
- A quick one-minute round, with points for direct hits on lily pads.
- A best score saved in your browser, so you can try to beat your own record.
- Mouse, keyboard, and touch controls.

## How to play

1. Press **Space** or tap the screen to start.
2. Aim toward the pond with your mouse or the arrow keys. On a touchscreen, point with your finger.
3. Hold the mouse button, **Space**, or your finger to build throw power.
4. Release to throw. Try to make the pebble bounce onto a lily pad.
5. Keep going until the 60-second round ends, then see if you can beat your best.

Each direct hit scores a point. A single throw can hit more than one pad if its bounces line up.

## Run it locally

There is no build step or package installation. From the project folder, start a small local web server:

```bash
python3 -m http.server 4173
```

Then open [http://localhost:4173](http://localhost:4173) in a browser with WebGL 2 enabled.

## A small personal project

Pebble Pond is a tiny solo project I vibe-coded to explore how much character a simple game can get from timing, motion, and visual feedback. It is made with HTML, CSS, JavaScript, and Three.js.

If you give it a throw, I’d love to know how many lily pads you hit.
