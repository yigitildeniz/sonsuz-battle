// Çarkın çizimi ve dönüş animasyonu. Sonuç dönüşten önce bellidir; animasyon onu gösterir.
import { CHARACTERS, CHARACTER_IDS } from '../characters/registry.js';
import { portrait } from '../render/portraits.js';
import { audio } from '../audio/audio.js';

const N = CHARACTERS.length, STEP = (Math.PI * 2) / N;
const FIT = Math.min(1, 12 / N); // dilimler daraldıkça portre ve yazı küçülür

export class WheelView {
  constructor(canvas) {
    this.cv = canvas;
    this.angle = -STEP * 0.5;
    this.flick = 0;
    this.imgs = CHARACTERS.map((c) => { const i = new Image(); i.onload = () => this.draw(); i.src = portrait(c.id); return i; });
    this.spinning = false;
    this.draw();
  }
  #face(size) {
    // Dönmeyen içerik bir kez hazırlanır, kare başına yalnızca döndürülür.
    if (this.cache?.width === size && this.cacheOk) return this.cache;
    const cv = (this.cache = document.createElement('canvas'));
    cv.width = cv.height = size;
    const c = cv.getContext('2d'), R = size / 2;
    c.translate(R, R);
    CHARACTERS.forEach((ch, i) => {
      const a0 = i * STEP - Math.PI / 2, a1 = a0 + STEP, rad = R * 0.93;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, rad, a0, a1); c.closePath();
      c.fillStyle = ch.color; c.fill();
      const g = c.createRadialGradient(0, 0, R * 0.2, 0, 0, rad);
      g.addColorStop(0, 'rgba(16,26,34,.42)'); g.addColorStop(0.65, 'rgba(16,26,34,0)'); g.addColorStop(1, 'rgba(255,255,255,.16)');
      c.fillStyle = g; c.fill();
      c.lineWidth = R * 0.016; c.strokeStyle = '#101a22'; c.stroke();
      c.save();
      c.rotate(a0 + STEP / 2 + Math.PI / 2);
      if (this.imgs[i].complete && this.imgs[i].naturalWidth) c.drawImage(this.imgs[i], -R * 0.22 * FIT, -R * 0.78, R * 0.44 * FIT, R * 0.44 * FIT);
      c.font = `800 ${R * 0.075}px "Grandstander Variable", sans-serif`;
      c.font = `800 ${R * 0.075 * Math.min(1, (R * 0.78 * STEP) / c.measureText(ch.name).width)}px "Grandstander Variable", sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round';
      c.lineWidth = R * 0.022; c.strokeStyle = '#101a22'; c.strokeText(ch.name, 0, -R * 0.8); c.fillStyle = '#fff'; c.fillText(ch.name, 0, -R * 0.8);
      c.restore();
    });
    c.lineWidth = R * 0.07; c.strokeStyle = '#101a22'; c.beginPath(); c.arc(0, 0, R * 0.95, 0, 7); c.stroke();
    c.lineWidth = R * 0.035; c.strokeStyle = '#d9d3c1'; c.beginPath(); c.arc(0, 0, R * 0.95, 0, 7); c.stroke();
    for (let i = 0; i < N; i++) { const a = i * STEP - Math.PI / 2; c.beginPath(); c.arc(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, R * 0.024, 0, 7); c.fillStyle = '#ffb43a'; c.fill(); c.lineWidth = R * 0.01; c.strokeStyle = '#101a22'; c.stroke(); }
    this.cacheOk = this.imgs.every((i) => i.complete);
    return cv;
  }
  draw() {
    const css = this.cv.clientWidth || 420, size = Math.round(css * Math.min(devicePixelRatio || 1, 2));
    if (this.cv.width !== size) this.cv.width = this.cv.height = size;
    const c = this.cv.getContext('2d'), R = size / 2, k = 0.93;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size);
    c.translate(R, R * 1.05); c.rotate(this.angle);
    c.drawImage(this.#face(size), -R * k, -R * k, size * k, size * k);
    c.rotate(-this.angle);
    c.fillStyle = '#101a22'; c.beginPath(); c.arc(0, 0, R * 0.17, 0, 7); c.fill();
    c.fillStyle = '#ffb43a'; c.beginPath(); c.arc(0, 0, R * 0.14, 0, 7); c.fill();
    c.fillStyle = '#ffd98f'; c.beginPath(); c.arc(-R * 0.03, -R * 0.035, R * 0.07, 0, 7); c.fill();
    // İbre
    c.save(); c.translate(0, -R * 1.0); c.rotate(-this.flick * 0.45);
    c.beginPath(); c.moveTo(-R * 0.075, -R * 0.02); c.quadraticCurveTo(0, -R * 0.09, R * 0.075, -R * 0.02); c.lineTo(0, R * 0.17); c.closePath();
    c.fillStyle = '#ff5d4d'; c.fill(); c.lineWidth = R * 0.022; c.lineJoin = 'round'; c.strokeStyle = '#101a22'; c.stroke();
    c.restore();
  }
  spinTo(charId) {
    const i = CHARACTER_IDS.indexOf(charId), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const jitter = (Math.random() - 0.5) * 0.7, target = -(i + 0.5 + jitter) * STEP;
    const from = this.angle, turns = quick ? 1 : 7;
    let to = target;
    while (to < from + turns * Math.PI * 2) to += Math.PI * 2;
    const dur = quick ? 900 : 5600, t0 = performance.now();
    let lastPeg = Math.floor(from / STEP);
    this.spinning = true;
    return new Promise((done) => {
      const frame = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3.6;
        this.angle = from + (to - from) * e;
        const peg = Math.floor(this.angle / STEP);
        if (peg !== lastPeg) { lastPeg = peg; this.flick = 1; audio.play('tick', { gap: 0.028 }); }
        this.flick *= 0.84;
        this.draw();
        if (k < 1 && this.cv.isConnected) requestAnimationFrame(frame);
        else { this.angle = to % (Math.PI * 2); this.flick = 0; this.draw(); this.spinning = false; done(); }
      };
      requestAnimationFrame(frame);
    });
  }
}
