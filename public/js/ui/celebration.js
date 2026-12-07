/* Celebración "Meta lograda": escenario a pantalla completa fuera de #app
   (no es una pantalla del router). Secuencia: brasas que se juntan en el
   check → explosión → bola de fuego que sube → sus brasas trazan un ✓ de
   fuego que arde y se deshace en chispas. Canvas y Web Audio propios, sin
   librerías; colores leídos de los tokens. Está fuera de los rituales, así
   que no suma fricción al camino crítico (regla 10). */

import { div, esc } from './dom.js';
import { render } from './router.js';
import { daysBetween, todayKey } from '../dates.js';
import { vibrate } from '../device.js';

const TAU = Math.PI * 2;
const rand = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.random() * list.length | 0];

// Estado de la animación en curso. `generation` invalida los callbacks de una
// celebración anterior cuando empieza otra o se cierra.
const fx = { particles: [], emitters: [], raf: 0, lastFrame: 0, generation: 0, timers: [], nodes: [], width: 0, height: 0, ctx: null };

/* ===== Partículas =====
   Campos: x, y, vx, vy (velocidad), g (gravedad), d (fricción), s (radio),
   c (color), t (edad en frames), L (vida), delay, alpha, fade (false = no se
   desvanece), tw (titileo), sway/sw/ph (vaivén), grow (crece el radio),
   ring + lw (anillo de onda expansiva). Modo "destino": viaja desde (sx, sy)
   hasta (tx, ty) en T frames, se sostiene `hold` y se suelta (o muere si `die`). */
function addParticle(p){
  fx.particles.push(Object.assign({ t: 0, L: 120, vx: 0, vy: 0, g: 0, d: 1, s: 3, alpha: 1, delay: 0 }, p));
  startLoop();
}
/** Llama a spawn(k) en cada frame durante `frames` frames. */
function addEmitter(spawn, frames){ fx.emitters.push({ spawn, left: frames }); startLoop(); }
const addRing = (x, y, c, grow, L, lw) => addParticle({ x, y, ring: true, s: 6, grow, L, lw, c });

function startLoop(){
  if(fx.raf || !fx.ctx) return;
  fx.lastFrame = performance.now();
  fx.raf = requestAnimationFrame(frame);
}

function frame(now){
  const k = Math.min(3, (now - fx.lastFrame) / 16.67);   // pasos de 60 fps: igual en pantallas de 120 Hz
  fx.lastFrame = now;
  fx.emitters.forEach(e => { e.spawn(k); e.left -= k; });
  fx.emitters = fx.emitters.filter(e => e.left > 0);
  fx.particles.forEach(p => stepParticle(p, k));
  fx.particles = fx.particles.filter(p => p.t < p.L);
  drawParticles();
  if(fx.particles.length || fx.emitters.length) fx.raf = requestAnimationFrame(frame);
  else { fx.raf = 0; fx.ctx.clearRect(0, 0, fx.width, fx.height); }
}

function drawParticles(){
  const c = fx.ctx;
  c.clearRect(0, 0, fx.width, fx.height);
  c.globalCompositeOperation = 'lighter';
  fx.particles.forEach(p => {
    if(p.delay > 0) return;
    const life = p.t / p.L;
    let a = p.alpha * (p.fade === false ? 1 : Math.min(1, (1 - life) * 2.2));
    if(p.tw) a *= .5 + .5 * Math.sin(p.t * p.tw);
    if(a <= .01) return;
    c.fillStyle = c.strokeStyle = p.c;
    if(p.ring){
      c.globalAlpha = Math.min(1, p.alpha * (1 - life));
      c.lineWidth = Math.max(.5, p.lw * (1 - life));
      c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.stroke();
      return;
    }
    c.globalAlpha = Math.min(1, a) * .22; c.beginPath(); c.arc(p.x, p.y, p.s * 2.6, 0, TAU); c.fill();   // halo
    c.globalAlpha = Math.min(1, a); c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill();
  });
  c.globalAlpha = 1;
}

function stepParticle(p, k){
  if(p.delay > 0){ p.delay -= k; return; }
  p.t += k;
  if(p.tx != null && !p.freed){
    if(p.t < p.T){
      const e = 1 - Math.pow(1 - p.t / p.T, 3);
      p.x = p.sx + (p.tx - p.sx) * e; p.y = p.sy + (p.ty - p.sy) * e;
      return;
    }
    if(p.t < p.T + (p.hold || 0)){ p.x = p.tx + rand(-.5, .5); p.y = p.ty + rand(-.5, .5); return; }
    p.freed = true;
    if(p.die){ p.t = p.L; return; }
    p.vx = rand(-.8, .8); p.vy = rand(-1, .3);
  }
  const drag = Math.pow(p.d, k);
  p.vx *= drag; p.vy = p.vy * drag + p.g * k;
  p.x += (p.vx + (p.sway ? Math.sin(p.t / p.sw + p.ph) * p.sway : 0)) * k;
  p.y += p.vy * k;
  if(p.grow) p.s += p.grow * k;
}

/** Puntos repartidos por longitud a lo largo de un ✓ centrado en (x, y). */
function checkmarkPoints(x, y, r, n){
  const corners = [[-.62, 0], [-.18, .44], [.66, -.48]].map(([a, b]) => [x + a * r, y + b * r]);
  const lengths = [];
  let total = 0;
  for(let i = 0; i < corners.length - 1; i++){
    const l = Math.hypot(corners[i + 1][0] - corners[i][0], corners[i + 1][1] - corners[i][1]);
    lengths.push(l); total += l;
  }
  const points = [];
  for(let j = 0; j < n; j++){
    let d = j / (n - 1) * total, i = 0;
    while(i < lengths.length - 1 && d > lengths[i]){ d -= lengths[i]; i++; }
    const f = Math.min(1, d / lengths[i]), A = corners[i], B = corners[i + 1];
    points.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]);
  }
  return points;
}

/* ===== Sonido sintetizado (Web Audio, sin archivos) ===== */
const audio = { ctx: null, master: null, noiseBuffer: null };

function audioContext(){
  try{
    if(!audio.ctx){
      // 'ambient' respeta el interruptor de silencio del iPhone donde existe audioSession.
      if(navigator.audioSession) navigator.audioSession.type = 'ambient';
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = .45;
      audio.master.connect(audio.ctx.destination);
    }
    if(audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }catch(e){ return null; }
}

function envelope(gain, start, peakAt, end, volume){
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, peakAt);
  gain.gain.exponentialRampToValueAtTime(.0001, end);
}

function tone(freq, delay, dur, type, volume, freqEnd){
  const a = audioContext(); if(!a) return;
  const osc = a.createOscillator(), gain = a.createGain(), start = a.currentTime + delay;
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, start);
  if(freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
  envelope(gain, start, start + .015, start + dur, volume);
  osc.connect(gain); gain.connect(audio.master);
  osc.start(start); osc.stop(start + dur + .05);
}

function noise(delay, dur, volume, freqFrom, freqTo, q){
  const a = audioContext(); if(!a) return;
  if(!audio.noiseBuffer){
    audio.noiseBuffer = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = audio.noiseBuffer.getChannelData(0);
    for(let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain(), start = a.currentTime + delay;
  src.buffer = audio.noiseBuffer;
  filter.type = 'bandpass'; filter.Q.value = q || 1;
  filter.frequency.setValueAtTime(freqFrom, start);
  filter.frequency.exponentialRampToValueAtTime(freqTo, start + dur);
  envelope(gain, start, start + dur * .3, start + dur, volume);
  src.connect(filter); filter.connect(gain); gain.connect(audio.master);
  src.start(start); src.stop(start + dur + .05);
}

const sounds = {
  whoosh: dur => noise(0, dur, .4, 180, 3800, 1.1),
  boom: () => { tone(110, 0, 1, 'sine', .7, 32); noise(0, .8, .55, 900, 70, .7); },
  chord: base => { [1, 1.26, 1.5, 2].forEach((m, i) => { tone(base * m, .07 * i, 1.6, 'triangle', .13); tone(base * m * 2, .07 * i, 1, 'sine', .035); }); },
  sparkle: n => { for(let i = 0; i < n; i++) tone(rand(1800, 4200), rand(0, .9), .15, 'sine', .05); },
  fire: () => {
    for(let i = 0; i < 26; i++) noise(rand(0, 2.4), rand(.02, .06), rand(.08, .2), rand(1500, 3500), 900, 2);
    noise(0, 2.4, .08, 300, 500, .5);
  },
  tick: progress => tone(1100 + progress * 1100, 0, .035, 'square', .025)
};

/* ===== Escenario ===== */

/** Cierra la celebración en curso (si hay) y limpia todo lo que agregó. */
export function closeCelebration(){
  fx.generation++;
  fx.timers.forEach(clearTimeout); fx.timers = [];
  if(fx.raf) cancelAnimationFrame(fx.raf);
  fx.raf = 0; fx.particles = []; fx.emitters = []; fx.ctx = null;
  fx.nodes.forEach(n => n.remove()); fx.nodes = [];
}

export const isCelebrating = () => fx.nodes.length > 0;

function closingNote(o){
  // Regla 1: con un gobernador en riesgo no se invita a "lo siguiente".
  const habits = o.actionCount ? ' · ' + (o.actionCount === 1 ? 'su acción sigue' : 'sus ' + o.actionCount + ' acciones siguen') + ' como hábito de vida' : '';
  const next = o.governorAtRisk ? '<br>Disfrútalo. Antes de lo siguiente, descansa.'
    : (o.wasMain ? '<br>Tu ⭐ queda libre: elige la siguiente cuando quieras.' : '');
  return 'Sumada a tus logros' + habits + '.' + next;
}

function buildStage(goal, daysPursued, note){
  const stage = div('<div class="lfx" aria-hidden="true"></div>').firstChild;
  const canvas = document.createElement('canvas'); canvas.className = 'lfx-cv';
  const flash = div('<div class="lfx-flash"></div>').firstChild;
  const title = [...'Meta lograda'].map((ch, i) => '<span style="animation-delay:' + i * 45 + 'ms">' + (ch === ' ' ? '&nbsp;' : ch) + '</span>').join('');
  const text = div('<div class="lfx-txt" role="status" aria-live="polite">' +
    '<div class="lfx-ttl" aria-label="Meta lograda">' + title + '</div>' +
    '<div class="lfx-r lfx-meta" style="transition-delay:.35s">' + esc(goal.name) + '</div>' +
    (daysPursued >= 1 ? '<div class="lfx-r lfx-dias" style="transition-delay:.55s"><span class="lfx-cnt">0</span> ' + (daysPursued === 1 ? 'día' : 'días') + ' persiguiéndola</div>' : '') +
    (goal.why ? '<div class="lfx-r lfx-why" style="transition-delay:.9s">Tu propósito era <b>“' + esc(goal.why) + '”</b>. Lo cumpliste.</div>' : '') +
    '<div class="lfx-r lfx-note" style="transition-delay:1.2s">' + note + '</div>' +
    '<div class="lfx-r lfx-hint" style="transition-delay:1.6s">Toca para continuar<br>' +
    '<button class="lfx-undo">¿Fue un toque por error? Deshacer</button></div></div>').firstChild;
  return { stage, canvas, flash, text };
}

/**
 * Lanza la celebración. o = { goal, button (el ✓ tocado), wasMain, actionCount,
 * governorAtRisk, onUndo }.
 */
export function celebrateGoal(o){
  closeCelebration();
  const goal = o.goal, generation = fx.generation;
  const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const fire = ['--fire1', '--fire2', '--fire3'].map(token), hot = token('--stage-text');
  const later = (ms, fn) => fx.timers.push(setTimeout(() => { if(generation === fx.generation) fn(); }, ms));
  const daysPursued = goal.created ? daysBetween(goal.created, todayKey()) : 0;

  const { stage, canvas, flash, text } = buildStage(goal, daysPursued, closingNote(o));
  fx.nodes = [stage, canvas, text, flash];
  fx.nodes.forEach(n => document.body.appendChild(n));

  let canClose = false;
  const close = () => { if(!canClose) return; closeCelebration(); render(); };
  stage.onclick = close; text.onclick = close;
  text.querySelector('.lfx-undo').onclick = e => { e.stopPropagation(); closeCelebration(); o.onUndo(); };

  const showText = () => {
    text.classList.add('on');
    requestAnimationFrame(() => text.classList.add('show'));
    fx.timers.push(setTimeout(() => { canClose = true; }, 1500));
    const counter = text.querySelector('.lfx-cnt');
    if(counter) later(650, () => countUp(counter, daysPursued, generation));
  };
  const flashScreen = soft => { flash.classList.toggle('soft', !!soft); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); };
  const shake = () => [stage, text].forEach(n => { n.classList.remove('lfx-shake'); void n.offsetWidth; n.classList.add('lfx-shake'); });

  vibrate([30, 60, 40, 60, 80]);
  audioContext();   // se crea dentro del toque: Safari no deja crearlo después
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
    stage.classList.add('on'); showText(); sounds.chord(392);
    return;
  }

  const dpr = devicePixelRatio || 1;
  const W = fx.width = innerWidth, H = fx.height = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  fx.ctx = canvas.getContext('2d');
  fx.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const box = o.button && o.button.getBoundingClientRect();
  const X = box ? box.left + box.width / 2 : W / 2, Y = box ? box.top + box.height / 2 : H / 2;

  // 1. Anticipación: las brasas se juntan en el check, que se enciende.
  if(o.button) o.button.classList.add('go');
  sounds.whoosh(.9);
  for(let i = 0; i < 110; i++){
    const a = rand(0, TAU), r = rand(90, 340), sx = X + Math.cos(a) * r, sy = Y + Math.sin(a) * r;
    addParticle({ x: sx, y: sy, sx, sy, tx: X, ty: Y, T: rand(22, 40), delay: rand(0, 18), die: true, L: 999, s: rand(1.2, 2.8), c: pick(fire) });
  }
  // 2. Explosión.
  later(860, () => {
    flashScreen(); stage.classList.add('on'); shake(); sounds.boom();
    addRing(X, Y, fire[1], 10, 42, 7); addRing(X, Y, fire[2], 6, 50, 3);
    burst(X, Y, 160, 3, 15, .94, -.04, [50, 110], [1.5, 3.6], fire);
  });
  // 3. La bola de fuego sube con estela.
  later(1100, () => {
    const t0 = performance.now(), duration = 1500, yFrom = H + 40, yTo = Math.max(150, H * .24);
    sounds.whoosh(1.3);
    (function rise(now){
      if(generation !== fx.generation) return;
      const e = Math.min(1, (now - t0) / duration), eased = 1 - Math.pow(1 - e, 3);
      const x = W / 2 + Math.sin(e * Math.PI * 2.4) * 70 * (1 - e), y = yFrom + (yTo - yFrom) * eased;
      addParticle({ x, y, s: rand(8, 11), L: 3, c: fire[2], fade: false });
      addParticle({ x, y, s: rand(3, 4.5), L: 3, c: hot, fade: false });
      for(let i = 0; i < 9; i++) addParticle({ x: x + rand(-7, 7), y: y + rand(0, 14), vx: rand(-1, 1), vy: rand(.6, 2.8), d: .95, g: -.02, L: rand(30, 65), s: rand(1.4, 3.6), c: pick(fire) });
      if(e < 1) requestAnimationFrame(rise); else arrive(x, y);
    })(t0);
  });

  // 4. Estalla arriba y sus brasas trazan un ✓ de fuego, de izquierda a derecha.
  function arrive(x, y){
    sounds.boom(); sounds.chord(392); sounds.sparkle(14); flashScreen(true); shake();
    addRing(x, y, fire[2], 9, 42, 6); addRing(x, y, fire[1], 5, 55, 3);
    burst(x, y, 120, 3, 12, .93, -.03, [40, 80], [1.4, 3.2], fire);
    const radius = Math.min(W, H) * .24, n = 170, shape = [];
    checkmarkPoints(x, y, radius, n).forEach(([tx, ty], i) => {
      for(let j = 0; j < 3; j++){
        const px = tx + rand(-6, 6), py = ty + rand(-6, 6);
        shape.push([px, py]);
        addParticle({ x, y, sx: x, sy: y, tx: px, ty: py, T: 18 + i / n * 38 + rand(0, 6), hold: rand(100, 125), L: rand(250, 320), s: rand(1.6, 3), c: pick(fire), tw: rand(.12, .3), g: -.035, d: .985 });
      }
    });
    sounds.fire();
    // El ✓ arde: llamitas que se desprenden mientras se sostiene.
    later(500, () => addEmitter(k => {
      for(let i = 0; i < 3; i++) if(Math.random() < k){
        const [px, py] = pick(shape);
        addParticle({ x: px, y: py, vx: rand(-.3, .3), vy: rand(-.6, -2.2), d: .98, g: -.03, L: rand(22, 45), s: rand(1.2, 2.6), c: pick(fire) });
      }
    }, 150));
    // Brasas que suben desde abajo mientras se lee el texto.
    addEmitter(k => {
      if(Math.random() < 1.6 * k) addParticle({ x: rand(0, W), y: H + 5, vy: rand(-1.2, -3.4), g: -.006, L: rand(150, 260), s: rand(1, 2.8), c: pick(fire),
        sway: rand(.3, 1.1), sw: rand(15, 30), ph: rand(0, TAU), tw: rand(.08, .2) });
    }, 480);
    later(300, showText);
  }
}

/** Explosión radial de `count` brasas. */
function burst(x, y, count, vMin, vMax, drag, gravity, life, size, colors){
  for(let i = 0; i < count; i++){
    const a = rand(0, TAU), v = rand(vMin, vMax);
    addParticle({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, d: drag, g: gravity, L: rand(life[0], life[1]), s: rand(size[0], size[1]), c: pick(colors) });
  }
}

/** Contador de días que sube con ticks y termina con chispas. */
function countUp(counter, target, generation){
  const t0 = performance.now();
  let lastTick = 0;
  (function step(now){
    if(generation !== fx.generation) return;
    const e = Math.min(1, (now - t0) / 1300);
    counter.textContent = Math.round(target * (1 - Math.pow(1 - e, 3)));
    if(now - lastTick > 55 && e < 1){ sounds.tick(e); lastTick = now; }
    if(e < 1) requestAnimationFrame(step);
    else { counter.classList.add('end'); sounds.sparkle(5); }
  })(t0);
}
