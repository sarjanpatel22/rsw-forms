// One kettlebell, four forms. Each panel has two films: "in" (the form builds itself, once) and "loop" (5 s that close on
// themselves). Only the panel on screen plays; its neighbours wait on the first frame of their opening.
const root = document.documentElement, reel = document.querySelector('.reel'), bar = document.querySelector('.bar'), links = [...bar.querySelectorAll('nav a')];
const tall = matchMedia('(max-aspect-ratio: 4/5)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const stills = () => calm.matches || navigator.connection?.saveData; // then the finished pictures stay, with no film

// Which size of film: the sharper one only where it helps and the device says it plays it smoothly, in hardware
async function pickSize() {
  const [shape, small, big, w, h] = tall.matches ? ['p', 720, 1080, 1080, 2160] : ['l', 1280, 1920, 1920, 1080];
  if (innerWidth * devicePixelRatio <= small * 1.2) return shape + small;
  const video = { contentType: 'video/mp4; codecs="avc1.640033"', width: w, height: h, bitrate: 8e6, framerate: 60 };
  const can = await navigator.mediaCapabilities?.decodingInfo({ type: 'file', video }).catch(() => null);
  return shape + (can?.smooth && can.powerEfficient ? big : small);
}

const panels = [...document.querySelectorAll('.panel')].map((el) => {
  const intro = el.querySelector('.in'), loop = el.querySelector('.loop'), lock = +el.dataset.lock, is = (name) => el.classList.contains(name);
  const file = (part) => `media/${el.id}-${p.size}-${part}.mp4`;
  el.querySelectorAll('.w i').forEach((w, i) => w.style.setProperty('--i', i));
  const roll = () => {
    loop.src ||= file('loop');
    loop.play().then(() => p.visit && el.classList.add('looping'), () => {}); // the opening's last frame stays underneath, so nothing can flash
  };
  // Films off, refused (battery saver), too slow or stuck: the finished picture with its words, then the loop, which starts from exactly that picture
  const settle = async (here) => {
    const picture = el.querySelector('picture img');
    intro.removeAttribute('src');
    intro.load();
    picture.loading = 'eager';
    await picture.decode().catch(() => {});
    if (!here()) return;
    el.classList.add('still', 'on');
    if (p.size) roll();
  };
  // one download at a time: this opening, then its loop and the neighbours' openings
  const more = () => {
    if (!p.visit || intro.readyState < 4) return;
    loop.src ||= file('loop');
    panels.forEach((q) => q.fetch());
  };
  const p = {
    el, size: null, visit: null, used: false,
    load(size) { // only the opening's first frame
      if (p.size === size) return;
      p.size = size;
      for (const v of [intro, loop]) { v.removeAttribute('src'); v.load(); }
      if (size) intro.poster = `media/${el.id}-${size[0]}0.webp`; else intro.removeAttribute('poster');
    },
    fetch() { if (p.size && !is('still')) intro.src ||= file('in'); },
    play() { // on arrival, and after another app or a half-finished swipe
      const visit = (p.visit = {}), here = () => p.visit === visit;
      p.used = true;
      if (!p.size) return settle(here);
      if (is('still') || is('looping') || intro.ended) return roll();
      let last = -1, since = performance.now(), nudged = false, over = false;
      const giveUp = () => { if (here() && !over) { over = true; settle(here); } };
      const watch = (now) => {
        if (!here() || over) return;
        const t = intro.currentTime;
        if (t >= lock || intro.ended) el.classList.add('on'); // the form locks in: its words land
        if (intro.ended) return;
        if (t !== last) { last = t; since = now; }
        else if (now - since > 1500) return giveUp();
        else if (now - since > 400 && t && !nudged) { nudged = true; intro.currentTime = t + 0.01; } // WebKit can stick on a film's first frames until it is nudged
        requestAnimationFrame(watch);
      };
      p.fetch();
      intro.play().catch(giveUp);
      requestAnimationFrame(watch);
      more();
    },
    pause() { p.visit = null; intro.pause(); loop.pause(); },
    rewind() { p.used = false; el.classList.remove('on', 'still', 'looping'); intro.currentTime = loop.currentTime = 0; },
  };
  intro.addEventListener('canplaythrough', more);
  intro.addEventListener('ended', () => p.visit && roll());
  return p;
});

let at = -1, size = null;
const colour = document.querySelector('meta[name="theme-color"]');
function follow() {
  const y = reel.scrollTop / reel.clientHeight, last = panels.length - 1;
  const under = panels[Math.min(last, Math.max(0, Math.floor(y + 36 / reel.clientHeight)))].el;
  if (bar.dataset.tone !== under.dataset.tone) {
    bar.dataset.tone = under.dataset.tone;
    colour.content = getComputedStyle(under).getPropertyValue('--wall').trim();
  }
  const now = Math.min(last, Math.max(0, Math.round(y)));
  if (now !== at) {
    panels[at]?.pause();
    at = now;
    links.forEach((a, i) => (i === at ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    panels.forEach((p, i) => p.load(Math.abs(i - at) < 2 ? size : null));
    panels[at].play();
  }
  // back to the first frame only once it is out of sight
  panels.forEach((p, i) => i !== at && p.used && Math.abs(y - i) > 0.99 && p.rewind());
}
async function start() {
  const next = stills() ? null : await pickSize();
  if (next === size && at >= 0) return;
  size = next;
  root.classList.toggle('stills', !size);
  panels.forEach((p) => { p.pause(); p.rewind(); });
  panels[at]?.el.scrollIntoView({ behavior: 'instant' }); // a phone that was turned stays on the same form
  at = -1;
  follow();
}
start();
reel.addEventListener('scroll', follow, { passive: true });
tall.addEventListener('change', start);
calm.addEventListener('change', start);
// back from another app, or the first touch when the phone refused to play by itself
document.addEventListener('visibilitychange', () => document.hidden || panels[at]?.play());
addEventListener('pointerup', () => panels[at]?.play());

const go = (i) => panels[i]?.el.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.key === ' ' && e.target.closest('a'))) return;
  const to = { ArrowDown: at + 1, PageDown: at + 1, ' ': at + (e.shiftKey ? -1 : 1), ArrowUp: at - 1, PageUp: at - 1, Home: 0, End: panels.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  go(to);
});
// One notch of a mouse wheel is one form: left alone, a browser nudges the page and snaps it back. Trackpads and fingers snap well by themselves
let rest = 0, finger = -1e3;
reel.addEventListener('wheel', (e) => {
  const now = performance.now();
  if (e.deltaMode !== 1 && (!e.wheelDeltaY || e.wheelDeltaY % 120)) finger = now;
  if (e.ctrlKey || !e.deltaY || now - finger < 300) return; // a swipe on a trackpad can hit a round 120 by chance: inside its stream that is no notch
  e.preventDefault();
  if (now < rest) return;
  rest = now + 700;
  go(at + Math.sign(e.deltaY));
}, { passive: false });
onerror = null; // started: from here on a stray error must not switch the page back to plain
