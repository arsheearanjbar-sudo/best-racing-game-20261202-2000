// Emberline GP — everything on screen: the circuit, the cars, the smoke and sparks, the
// HUD that stays off the road, the title screen's full-track overview, and the results
// table. The camera follows the player's car during a race and pulls back to show the
// whole circuit on the title screen, so the track's shape reads in one glance.

import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { LAPS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './world.js';

const ASPHALT = '#3a3d44';
const ASPHALT_EDGE = '#2c2f36';
const KERB_RED = '#d23b3b';
const KERB_WHITE = '#f2ede0';

export function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function kmh(speed) {
  return Math.round(speed * 0.55);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.shake = 0;
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = VIEW_WIDTH * dpr;
    this.canvas.height = VIEW_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Follow the player, a little ahead of the car so the road ahead is visible. */
  follow(car) {
    const lookX = Math.cos(car.angle) * 90;
    const lookY = Math.sin(car.angle) * 90;
    const targetX = car.x + lookX - VIEW_WIDTH / 2;
    const targetY = car.y + lookY - VIEW_HEIGHT / 2;
    this.camera.x += (targetX - this.camera.x) * 0.12;
    this.camera.y += (targetY - this.camera.y) * 0.12;
    this.camera.zoom = 0.92;
  }

  /** Jump the camera straight onto the player (staged screenshots need no glide). */
  snapFollow(car) {
    const lookX = Math.cos(car.angle) * 90;
    const lookY = Math.sin(car.angle) * 90;
    this.camera.x = car.x + lookX - VIEW_WIDTH / 2;
    this.camera.y = car.y + lookY - VIEW_HEIGHT / 2;
    this.camera.zoom = 0.92;
  }

  /** Frame the whole circuit, for the title screen. */
  frameTrack(track) {
    const b = track.bounds;
    const pad = 90;
    const zoom = Math.min(
      (VIEW_WIDTH - pad * 2) / (b.maxX - b.minX),
      (VIEW_HEIGHT - 300) / (b.maxY - b.minY),
    );
    this.camera.zoom = zoom;
    // The camera transform maps world point p to screen 640 + (p.x - 640 - cam.x) * zoom,
    // so the bounds' centre lands on screen (640, 350) when cam is centre minus (640, 360),
    // nudged up by 10 screen pixels for the title band.
    this.camera.x = (b.minX + b.maxX) / 2 - VIEW_WIDTH / 2;
    this.camera.y = (b.minY + b.maxY) / 2 - VIEW_HEIGHT / 2 + 10 / zoom;
  }

  draw(world, selection) {
    const ctx = this.ctx;
    const track = world.track;
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - 0.6);
    ctx.save();
    const z = this.camera.zoom;
    ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    ctx.scale(z, z);
    ctx.translate(-VIEW_WIDTH / 2 - this.camera.x + shakeX, -VIEW_HEIGHT / 2 - this.camera.y + shakeY);
    this.drawGround(ctx, track, world);
    this.drawTrack(ctx, track);
    this.drawSkids(ctx, world);
    this.drawFinishLine(ctx, track);
    this.drawParticles(ctx, world);
    for (const car of world.cars) this.drawCar(ctx, car);
    ctx.restore();

    // Speed lines: at high speed, faint streaks rush past at the screen's edges, in the
    // direction the player is travelling, so speed reads in the frame without sound.
    if ((world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) && world.cars[0].speed > 220) {
      this.drawSpeedLines(ctx, world.cars[0]);
    }

    if (world.screen === SCREEN_TITLE) this.drawTitle(ctx, world, selection);
    if (world.screen === SCREEN_COUNTDOWN) this.drawCountdown(ctx, world);
    if (world.screen === SCREEN_RACE || world.screen === SCREEN_PAUSED) this.drawHud(ctx, world);
    if (world.screen === SCREEN_PAUSED) this.drawPaused(ctx);
    if (world.screen === SCREEN_FINISH) this.drawFinish(ctx, world);
  }

  drawGround(ctx, track, world) {
    const b = track.bounds;
    const margin = 500;
    ctx.fillStyle = track.def.grass;
    ctx.fillRect(b.minX - margin, b.minY - margin, b.maxX - b.minX + margin * 2, b.maxY - b.minY + margin * 2);
    // Mown stripes across the infield, for speed to read in the frame.
    ctx.fillStyle = track.def.grassDark;
    const stripe = 140;
    for (let y = b.minY - margin; y < b.maxY + margin; y += stripe * 2) {
      ctx.fillRect(b.minX - margin, y, b.maxX - b.minX + margin * 2, stripe);
    }
    // A dirt run-off ring hugging the circuit.
    ctx.strokeStyle = track.def.dirt;
    ctx.lineWidth = track.width + 64;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    track.samples.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  drawTrack(ctx, track) {
    const path = () => {
      ctx.beginPath();
      track.samples.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    // Kerbs: red and white dashes along both edges.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    for (const side of [-1, 1]) {
      ctx.strokeStyle = KERB_WHITE;
      ctx.lineWidth = 10;
      ctx.setLineDash([26, 26]);
      ctx.lineDashOffset = side > 0 ? 0 : 26;
      ctx.beginPath();
      track.samples.forEach(([x, y], i) => {
        const h = track.headingAt(i);
        const px = Math.cos(h + Math.PI / 2) * side * (track.width / 2 + 2);
        const py = Math.sin(h + Math.PI / 2) * side * (track.width / 2 + 2);
        if (i === 0) ctx.moveTo(x + px, y + py);
        else ctx.lineTo(x + px, y + py);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = KERB_RED;
      ctx.lineDashOffset = side > 0 ? 26 : 0;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Asphalt.
    ctx.strokeStyle = ASPHALT_EDGE;
    ctx.lineWidth = track.width + 6;
    path();
    ctx.stroke();
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = track.width;
    path();
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(242, 237, 224, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([24, 30]);
    path();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawFinishLine(ctx, track) {
    const p = track.samples[0];
    const h = track.headingAt(0);
    const half = track.width / 2;
    const rows = 2;
    const cols = 8;
    const cellW = (half * 2) / cols;
    const cellH = 14;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    // After the rotation the local x-axis runs along the track and y across it, so the
    // chequered band is 2 cells deep along x and spans the track's width along y.
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-cellH + r * cellH, -half + c * cellW, cellH, cellW);
      }
    }
    ctx.restore();
  }

  drawSkids(ctx, world) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const skid of world.skids) {
      ctx.strokeStyle = `rgba(12, 12, 14, ${0.55 * (skid.life / skid.max)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(skid.x1, skid.y1);
      ctx.lineTo(skid.x2, skid.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx, world) {
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 214, 90, ${a})`;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(220, 220, 225, ${a * 0.5})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(150, 125, 80, ${a * 0.55})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Cars are told apart by silhouette: wedge, open-wheeler, muscle coupe. */
  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = car.spec.body;
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (body === 'openwheel') {
      ctx.moveTo(-CAR_LENGTH / 2, -6);
      ctx.lineTo(-8, -8);
      ctx.lineTo(8, -8);
      ctx.lineTo(CAR_LENGTH / 2, -4);
      ctx.lineTo(CAR_LENGTH / 2, 4);
      ctx.lineTo(8, 8);
      ctx.lineTo(-8, 8);
      ctx.lineTo(-CAR_LENGTH / 2, 6);
      ctx.closePath();
    } else if (body === 'muscle') {
      ctx.moveTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
      ctx.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2);
      ctx.lineTo(CAR_LENGTH / 2, -CAR_WIDTH / 2 + 6);
      ctx.lineTo(CAR_LENGTH / 2, CAR_WIDTH / 2 - 6);
      ctx.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2);
      ctx.quadraticCurveTo(-CAR_LENGTH / 2 - 2, 0, -CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
    } else {
      ctx.moveTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 4);
      ctx.lineTo(-6, -CAR_WIDTH / 2);
      ctx.lineTo(CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2 + 6);
      ctx.lineTo(CAR_LENGTH / 2, -4);
      ctx.lineTo(CAR_LENGTH / 2, 4);
      ctx.lineTo(CAR_LENGTH / 2 - 10, CAR_WIDTH / 2 - 6);
      ctx.lineTo(-6, CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 4);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = body === 'openwheel' ? CAR_WIDTH / 2 + 2 : CAR_WIDTH / 2 - 1;
    for (const [wx, wy] of [[-13, -wheelY], [13, -wheelY], [-13, wheelY], [13, wheelY]]) {
      ctx.fillRect(wx - 6, wy - 4, 12, 8);
    }
    // Canopy and nose stripe.
    ctx.fillStyle = 'rgba(20, 24, 32, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car.trim;
    ctx.fillRect(CAR_LENGTH / 2 - 8, -2, 6, 4);
    // Number on the roof, readable from above.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number ?? 1), -2, 0.5);
    ctx.restore();
  }

  drawSpeedLines(ctx, car) {
    const intensity = Math.min(1, (car.speed - 220) / 120);
    const dx = Math.cos(car.angle);
    const dy = Math.sin(car.angle);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * intensity})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i += 1) {
      const edge = i % 4;
      let x;
      let y;
      if (edge === 0) {
        x = 40 + Math.random() * (VIEW_WIDTH - 80);
        y = 30 + Math.random() * 60;
      } else if (edge === 1) {
        x = 40 + Math.random() * (VIEW_WIDTH - 80);
        y = VIEW_HEIGHT - 90 + Math.random() * 60;
      } else if (edge === 2) {
        x = 30 + Math.random() * 60;
        y = 130 + Math.random() * (VIEW_HEIGHT - 260);
      } else {
        x = VIEW_WIDTH - 90 + Math.random() * 60;
        y = 130 + Math.random() * (VIEW_HEIGHT - 260);
      }
      const len = 26 + Math.random() * 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * len, y + dy * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  panel(ctx, x, y, w, h, alpha = 0.82) {
    ctx.save();
    ctx.fillStyle = `rgba(12, 14, 20, ${alpha})`;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawHud(ctx, world) {
    const player = world.cars[0];
    // Top-left: lap, position, time.
    this.panel(ctx, 16, 14, 300, 96);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`LAP ${Math.min(world.lap[0], LAPS)}/${LAPS}`, 32, 48);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#ffcf3d';
    ctx.fillText(`P${world.positions[0]} / ${world.cars.length}`, 32, 78);
    ctx.fillStyle = '#c9d1de';
    ctx.font = '16px sans-serif';
    ctx.fillText(formatTime(world.raceTime), 190, 76);
    // Best lap under the clock.
    ctx.fillStyle = '#8fa3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText(`BEST ${formatTime(world.bestLap[0])}`, 32, 98);
    // Top-right: speed, big and legible.
    this.panel(ctx, VIEW_WIDTH - 236, 14, 220, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh(player.speed)), VIEW_WIDTH - 66, 62);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#8fa3b8';
    ctx.fillText('km/h', VIEW_WIDTH - 30, 62);
    ctx.textAlign = 'left';
    ctx.font = '13px sans-serif';
    ctx.fillStyle = player.drifting ? '#ff9d3d' : '#8fa3b8';
    ctx.fillText(player.drifting ? 'DRIFT!' : player.offTrack ? 'OFF TRACK' : world.track.def.name.toUpperCase(), VIEW_WIDTH - 220, 96);
    // Minimap: the whole circuit, bottom-right, with every car a dot.
    this.drawMinimap(ctx, world);
    // Live standings strip, bottom-left.
    this.panel(ctx, 16, VIEW_HEIGHT - 46, 340, 32, 0.7);
    ctx.fillStyle = '#c9d1de';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    const order = [...world.cars.keys()].sort((a, b) => world.positions[a] - world.positions[b]);
    const line = order.map((i) => `${world.positions[i]}. ${world.cars[i].name}`).join('   ');
    ctx.fillText(line, 28, VIEW_HEIGHT - 24);
  }

  drawMinimap(ctx, world) {
    const track = world.track;
    const b = track.bounds;
    const w = 190;
    const h = 130;
    const x0 = VIEW_WIDTH - w - 16;
    const y0 = VIEW_HEIGHT - h - 16;
    this.panel(ctx, x0, y0, w, h, 0.78);
    const scale = Math.min((w - 24) / (b.maxX - b.minX), (h - 24) / (b.maxY - b.minY));
    const ox = x0 + 12 + ((w - 24) - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
    const oy = y0 + 12 + ((h - 24) - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach(([x, y], i) => {
      const px = ox + x * scale;
      const py = oy + y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of world.cars) {
      ctx.fillStyle = car === world.cars[0] ? '#ffcf3d' : car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === world.cars[0] ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  drawCountdown(ctx, world) {
    this.drawHud(ctx, world);
    const n = Math.ceil(world.countdown);
    const label = n > 0 ? String(n) : 'GO!';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 120px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(label, VIEW_WIDTH / 2 + 4, VIEW_HEIGHT / 2 + 4);
    ctx.fillStyle = label === 'GO!' ? '#7dff5e' : '#ffcf3d';
    ctx.fillText(label, VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    // Start lights.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = world.countdown < 3.0 - i * 1 ? '#ff4d5e' : '#3a0d0d';
      ctx.beginPath();
      ctx.arc(VIEW_WIDTH / 2 - 56 + i * 56, VIEW_HEIGHT / 2 + 110, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTitle(ctx, world, selection) {
    const { TRACKS, CARS } = selection;
    ctx.save();
    // Title band across the top.
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, 118);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('EMBERLINE GP', 36, 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px sans-serif';
    ctx.fillText('Six cars. Three laps. One chequered flag.', 40, 98);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8fa3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('ARROWS / WASD drive · SPACE handbrake · R reset · P pause', VIEW_WIDTH - 36, 66);
    ctx.fillText('ENTER to race', VIEW_WIDTH - 36, 94);
    // Track cards along the bottom.
    const cardW = 300;
    const cardH = 118;
    const gap = 24;
    const totalW = TRACKS.length * cardW + (TRACKS.length - 1) * gap;
    const x0 = (VIEW_WIDTH - totalW) / 2;
    const y0 = VIEW_HEIGHT - cardH - 24;
    TRACKS.forEach((trackDef, i) => {
      const x = x0 + i * (cardW + gap);
      const selected = selection.trackIndex === i;
      ctx.fillStyle = selected ? 'rgba(255, 207, 61, 0.92)' : 'rgba(12, 14, 20, 0.85)';
      ctx.beginPath();
      ctx.roundRect(x, y0, cardW, cardH, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffcf3d' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = selected ? '#141414' : '#ffffff';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(`${i + 1}. ${trackDef.name}`, x + 16, y0 + 34);
      ctx.fillStyle = selected ? '#3a3a3a' : '#c9d1de';
      ctx.font = '14px sans-serif';
      ctx.fillText(trackDef.tagline, x + 16, y0 + 62);
      ctx.fillText(`${trackDef.width} m wide · ${trackDef.points.length} bends`, x + 16, y0 + 88);
    });
    // Car cards on the left, above the track cards.
    const carW = 210;
    const carH = 64;
    const carX = 36;
    const carY = VIEW_HEIGHT - cardH - 24 - carH - 16;
    CARS.forEach((carDef, i) => {
      const y = carY - i * (carH + 10);
      const selected = selection.carIndex === i;
      ctx.fillStyle = selected ? 'rgba(255, 207, 61, 0.92)' : 'rgba(12, 14, 20, 0.85)';
      ctx.beginPath();
      ctx.roundRect(carX, y, carW, carH, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffcf3d' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = carDef.color;
      ctx.fillRect(carX + 14, y + 22, 34, 20);
      ctx.fillStyle = selected ? '#141414' : '#ffffff';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(carDef.name, carX + 58, y + 28);
      ctx.fillStyle = selected ? '#3a3a3a' : '#c9d1de';
      ctx.font = '12px sans-serif';
      ctx.fillText(carDef.blurb, carX + 58, y + 48);
    });
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#c9d1de';
    ctx.fillText('P to resume · R to reset to the track', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
    ctx.restore();
  }

  drawFinish(ctx, world) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const w = 560;
    const h = 420;
    const x0 = (VIEW_WIDTH - w) / 2;
    const y0 = (VIEW_HEIGHT - h) / 2;
    this.panel(ctx, x0, y0, w, h, 0.94);
    ctx.textAlign = 'center';
    const youWon = world.winner === 0;
    ctx.fillStyle = youWon ? '#7dff5e' : '#ffcf3d';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(youWon ? 'YOU WIN!' : 'RACE OVER', VIEW_WIDTH / 2, y0 + 64);
    ctx.fillStyle = '#c9d1de';
    ctx.font = '17px sans-serif';
    ctx.fillText(`${world.track.def.name} · ${LAPS} laps · ${formatTime(world.raceTime)}`, VIEW_WIDTH / 2, y0 + 96);
    const order = [...world.cars.keys()].sort((a, b) => {
      if (world.finished[a] !== world.finished[b]) return world.finished[a] ? -1 : 1;
      return world.finishTimes[a] - world.finishTimes[b] || world.raceDistance(b) - world.raceDistance(a);
    });
    ctx.textAlign = 'left';
    ctx.font = '18px sans-serif';
    order.forEach((i, place) => {
      const y = y0 + 140 + place * 34;
      ctx.fillStyle = world.cars[i].color;
      ctx.fillRect(x0 + 48, y - 14, 22, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${place + 1}. ${world.cars[i].name}`, x0 + 84, y);
      ctx.fillStyle = '#8fa3b8';
      ctx.textAlign = 'right';
      ctx.fillText(world.finished[i] ? formatTime(world.finishTimes[i]) : `LAP ${world.lap[i]}/${LAPS}`, x0 + w - 48, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('ENTER — race again · T — back to the title screen', VIEW_WIDTH / 2, y0 + h - 28);
    ctx.restore();
  }
}
