// Confetti on a canvas and tiny WebAudio sounds. No libraries, no sound files.

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ff7eb6';

interface Piece {
  x: number; y: number; vx: number; vy: number; r: number; vr: number; size: number; color: string; round: boolean;
}

/** Bursts confetti from the middle of the screen. With `still`, pieces appear in place and fade, with no movement. */
export function confetti({ still = false } = {}) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '100', transition: 'opacity .8s' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const colors = ['--accent', '--gold', '--good', '--blue', '--purple'].map(css);
  const line = css('--line');
  const pieces: Piece[] = Array.from({ length: 90 }, (_, i) => ({
    x: still ? Math.random() * w : w / 2 + (Math.random() - 0.5) * 60,
    y: still ? Math.random() * h * 0.6 : h * 0.45,
    vx: (Math.random() - 0.5) * 13,
    vy: -6 - Math.random() * 11,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    size: 7 + Math.random() * 5,
    color: colors[i % colors.length],
    round: i % 3 === 0,
  }));
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of pieces) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = line;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (p.round) ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      else ctx.roundRect(-p.size / 2, -p.size / 4, p.size, p.size / 2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };
  const remove = () => canvas.remove();
  if (still) {
    draw();
    setTimeout(() => (canvas.style.opacity = '0'), 900);
    setTimeout(remove, 1800);
    return;
  }
  const start = performance.now();
  const tick = (t: number) => {
    for (const p of pieces) {
      p.vy += 0.42;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
    }
    draw();
    if (t - start < 1800) requestAnimationFrame(tick);
    else {
      canvas.style.opacity = '0';
      setTimeout(remove, 800);
    }
  };
  requestAnimationFrame(tick);
}

let audio: AudioContext | null = null;
function ping(freq: number, at: number, length: number, volume: number, type: OscillatorType = 'triangle') {
  audio ??= new AudioContext();
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** Two quick bright pings, like a coin dropping in a jar. */
export function clink() {
  try {
    ping(1568, 0, 0.22, 0.12);
    ping(2349, 0.07, 0.3, 0.09);
  } catch {
    /* sound is optional */
  }
}

/** A soft three-note chime for big moments. */
export function chime() {
  try {
    ping(1047, 0, 0.35, 0.08, 'sine');
    ping(1319, 0.1, 0.35, 0.08, 'sine');
    ping(1568, 0.2, 0.5, 0.08, 'sine');
  } catch {
    /* sound is optional */
  }
}
