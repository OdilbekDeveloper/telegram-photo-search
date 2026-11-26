import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'web', 'dist');
const OUTPUT_MP4 = path.join(__dirname, 'demo.mp4');

const FPS = 60;
const DURATION_SEC = 29.5;
const TOTAL_FRAMES = Math.round(DURATION_SEC * FPS);
const DT_MS = 1000 / FPS;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find local Chrome or Edge executable. Set CHROME_PATH.');
}

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath);
      const filePath = path.join(dir, safePath);
      if (!filePath.startsWith(dir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

// Smooth easing helpers
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Keyframed camera rig (exact Frame 0 == Frame N for seamless loop!)
const CAMERA_KEYS = [
  { t: 0.0, scale: 1.0, panX: 0, panY: 0, rotateX: 2.2, rotateY: -5.0, bgShift: 0.0 },
  { t: 1.45, scale: 1.02, panX: 0, panY: -10, rotateX: 0.0, rotateY: 0.0, bgShift: 0.1 },
  { t: 2.35, scale: 1.12, panX: 55, panY: -88, rotateX: 0.0, rotateY: 0.0, bgShift: 0.18 },
  { t: 3.15, scale: 1.02, panX: 0, panY: -6, rotateX: 0.0, rotateY: 0.0, bgShift: 0.25 },
  { t: 3.65, scale: 1.02, panX: 0, panY: -6, rotateX: 0.0, rotateY: 0.0, bgShift: 0.28 },
  { t: 4.55, scale: 1.44, panX: -76, panY: 148, rotateX: 0.0, rotateY: 0.0, bgShift: 0.38 },
  { t: 5.05, scale: 1.34, panX: -40, panY: 156, rotateX: 0.0, rotateY: 0.0, bgShift: 0.44 },
  { t: 5.85, scale: 1.04, panX: 0, panY: 12, rotateX: 0.0, rotateY: 0.0, bgShift: 0.52 },
  { t: 9.75, scale: 1.04, panX: 0, panY: 12, rotateX: 0.0, rotateY: 0.0, bgShift: 0.64 },
  { t: 10.25, scale: 1.12, panX: -24, panY: 102, rotateX: 0.0, rotateY: 0.0, bgShift: 0.68 },
  { t: 10.95, scale: 1.04, panX: 0, panY: 10, rotateX: 0.0, rotateY: 0.0, bgShift: 0.72 },
  { t: 14.75, scale: 1.04, panX: 0, panY: 10, rotateX: 0.0, rotateY: 0.0, bgShift: 0.82 },
  { t: 15.7, scale: 1.19, panX: 0, panY: 112, rotateX: 0.0, rotateY: 0.0, bgShift: 0.88 },
  { t: 18.85, scale: 1.19, panX: 0, panY: 112, rotateX: 0.0, rotateY: 0.0, bgShift: 0.94 },
  { t: 20.1, scale: 1.13, panX: -48, panY: -92, rotateX: 0.0, rotateY: 0.0, bgShift: 1.0 },
  { t: 21.4, scale: 1.05, panX: 0, panY: -22, rotateX: 0.0, rotateY: 0.0, bgShift: 0.88 },
  { t: 26.5, scale: 1.05, panX: 0, panY: -22, rotateX: 0.0, rotateY: 0.0, bgShift: 0.52 },
  { t: 28.4, scale: 1.0, panX: 0, panY: 0, rotateX: 2.2, rotateY: -5.0, bgShift: 0.0 },
  { t: DURATION_SEC, scale: 1.0, panX: 0, panY: 0, rotateX: 2.2, rotateY: -5.0, bgShift: 0.0 },
];

function evaluateCamera(t) {
  if (t <= CAMERA_KEYS[0].t) return CAMERA_KEYS[0];
  for (let i = 0; i < CAMERA_KEYS.length - 1; i++) {
    const a = CAMERA_KEYS[i];
    const b = CAMERA_KEYS[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = easeInOutCubic((t - a.t) / Math.max(0.0001, b.t - a.t));
      return {
        scale: lerp(a.scale, b.scale, u),
        panX: lerp(a.panX, b.panX, u),
        panY: lerp(a.panY, b.panY, u),
        rotateX: lerp(a.rotateX, b.rotateX, u),
        rotateY: lerp(a.rotateY, b.rotateY, u),
        bgShift: lerp(a.bgShift, b.bgShift, u),
      };
    }
  }
  return CAMERA_KEYS[CAMERA_KEYS.length - 1];
}

// Virtual clock + deterministic Web Animation / CSS Transition stepper
const VIRTUAL_CLOCK_SHIM = `
(() => {
  const realDateNow = Date.now.bind(Date);
  let virtualNow = 1764684240000; // Dec 2, 2026 baseline
  let perfNow = 0;
  let nextId = 1;
  const timers = new Map();
  const rafs = new Map();
  const animStarts = new WeakMap();
  const finishedAnims = new WeakSet();

  Date.now = () => Math.floor(virtualNow);
  performance.now = () => perfNow;

  window.setTimeout = (fn, delay = 0, ...args) => {
    const id = nextId++;
    timers.set(id, {
      fn: typeof fn === 'function' ? () => fn(...args) : new Function(String(fn)),
      due: perfNow + Math.max(0, Number(delay) || 0),
      interval: null,
    });
    return id;
  };
  window.clearTimeout = (id) => { timers.delete(id); };

  window.setInterval = (fn, delay = 0, ...args) => {
    const id = nextId++;
    const ms = Math.max(16, Number(delay) || 16);
    timers.set(id, {
      fn: typeof fn === 'function' ? () => fn(...args) : new Function(String(fn)),
      due: perfNow + ms,
      interval: ms,
    });
    return id;
  };
  window.clearInterval = (id) => { timers.delete(id); };

  window.requestAnimationFrame = (cb) => {
    const id = nextId++;
    rafs.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };

  function syncAnimations() {
    void document.body.offsetHeight;
    const anims = document.getAnimations({ subtree: true });
    for (const anim of anims) {
      if (finishedAnims.has(anim)) continue;
      if (!animStarts.has(anim)) {
        animStarts.set(anim, perfNow);
        try { anim.pause(); } catch {}
      }
      const start = animStarts.get(anim);
      const elapsed = Math.max(0, perfNow - start);
      const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
      const endTime = timing && typeof timing.endTime === 'number' ? timing.endTime : Infinity;
      try {
        if (Number.isFinite(endTime) && elapsed >= endTime) {
          anim.finish();
          finishedAnims.add(anim);
        } else {
          anim.currentTime = elapsed;
        }
      } catch {}
    }
  }

  window.__vclock = {
    now: () => perfNow,
    step(dtMs) {
      perfNow += dtMs;
      virtualNow += dtMs;

      // Flush due timers in chronological order
      let safety = 0;
      while (safety++ < 64) {
        let earliestId = null;
        let earliestDue = Infinity;
        for (const [id, item] of timers.entries()) {
          if (item.due <= perfNow && item.due < earliestDue) {
            earliestDue = item.due;
            earliestId = id;
          }
        }
        if (earliestId === null) break;
        const item = timers.get(earliestId);
        if (item.interval !== null) {
          item.due += item.interval;
        } else {
          timers.delete(earliestId);
        }
        try { item.fn(); } catch (e) { console.error(e); }
      }

      // Flush queued rAF callbacks
      const batch = Array.from(rafs.entries());
      rafs.clear();
      for (const [, cb] of batch) {
        try { cb(perfNow); } catch (e) { console.error(e); }
      }

      syncAnimations();
    },
    syncAnimations,
  };
})();
`;

function buildTapTimeline() {
  // Each action fires at exact timestamp `tapTime` (seconds), with touch cursor arriving smoothly before and releasing after.
  return [
    { id: 'attach', selector: '#attach-btn', arriveAt: 1.75, tapAt: 2.35, leaveAt: 2.75, fn: 'openPicker' },
    { id: 'search', selector: '#picker-search-btn', arriveAt: 4.05, tapAt: 4.65, leaveAt: 5.05, fn: 'openSearch' },

    // Briefly type "cake" on the iOS keyboard
    { id: 'key-c', selector: '[data-key="c"]', arriveAt: 5.95, tapAt: 6.32, fn: 'typeChar', arg: 'c' },
    { id: 'key-a', selector: '[data-key="a"]', arriveAt: 6.46, tapAt: 6.68, fn: 'typeChar', arg: 'a' },
    { id: 'key-k', selector: '[data-key="k"]', arriveAt: 6.82, tapAt: 7.04, fn: 'typeChar', arg: 'k' },
    { id: 'key-e', selector: '[data-key="e"]', arriveAt: 7.18, tapAt: 7.40, leaveAt: 7.82, fn: 'typeChar', arg: 'e' },

    // Clear "cake"
    { id: 'clear', selector: '#search-clear-btn', arriveAt: 9.65, tapAt: 10.18, fn: 'clearQuery' },

    // Type "birthday" live
    { id: 'key-b', selector: '[data-key="b"]', arriveAt: 10.65, tapAt: 11.02, fn: 'typeChar', arg: 'b' },
    { id: 'key-i', selector: '[data-key="i"]', arriveAt: 11.15, tapAt: 11.34, fn: 'typeChar', arg: 'i' },
    { id: 'key-r', selector: '[data-key="r"]', arriveAt: 11.47, tapAt: 11.66, fn: 'typeChar', arg: 'r' },
    { id: 'key-t', selector: '[data-key="t"]', arriveAt: 11.79, tapAt: 11.98, fn: 'typeChar', arg: 't' },
    { id: 'key-h', selector: '[data-key="h"]', arriveAt: 12.11, tapAt: 12.30, fn: 'typeChar', arg: 'h' },
    { id: 'key-d', selector: '[data-key="d"]', arriveAt: 12.43, tapAt: 12.62, fn: 'typeChar', arg: 'd' },
    { id: 'key-a2', selector: '[data-key="a"]', arriveAt: 12.75, tapAt: 12.94, fn: 'typeChar', arg: 'a' },
    { id: 'key-y', selector: '[data-key="y"]', arriveAt: 13.07, tapAt: 13.26, fn: 'typeChar', arg: 'y' },

    // Dismiss keyboard via blue Search button
    { id: 'kb-search', selector: '[data-key="enter"]', arriveAt: 14.10, tapAt: 14.62, leaveAt: 15.05, fn: 'dismissKb' },

    // Select 3 November 26 birthday photos
    { id: 'sel-1', selector: '[data-photo-id="photo-04"]', arriveAt: 15.45, tapAt: 16.05, fn: 'select', arg: 'photo-04' },
    { id: 'sel-2', selector: '[data-photo-id="photo-05"]', arriveAt: 16.45, tapAt: 16.95, fn: 'select', arg: 'photo-05' },
    { id: 'sel-3', selector: '[data-photo-id="photo-06"]', arriveAt: 17.35, tapAt: 17.85, leaveAt: 18.45, fn: 'select', arg: 'photo-06' },

    // Send 3 selected photos
    { id: 'send', selector: '#send-photos-btn', arriveAt: 19.65, tapAt: 20.25, leaveAt: 20.75, fn: 'send' },
  ];
}

function evaluateTouch(t, events, resolvedCoords) {
  let active = { x: 195, y: 740, opacity: 0, pressed: false, ripple: 0 };

  // Find surrounding events for smooth cursor gliding
  let prevTarget = null;
  let nextTarget = null;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const pos = resolvedCoords.get(ev.id);
    if (!pos) continue;

    // Check tap press & ripple window
    const sinceTap = t - ev.tapAt;
    if (sinceTap >= -0.05 && sinceTap <= 0.42) {
      return {
        x: pos.x,
        y: pos.y,
        opacity: ev.leaveAt && t > ev.tapAt + 0.14
          ? 1 - easeInOutCubic((t - (ev.tapAt + 0.14)) / Math.max(0.18, ev.leaveAt - (ev.tapAt + 0.14)))
          : 1,
        pressed: sinceTap >= -0.04 && sinceTap <= 0.11,
        ripple: sinceTap >= 0 ? clamp01(sinceTap / 0.38) : 0,
      };
    }

    if (ev.tapAt <= t) {
      prevTarget = { ev, pos };
    } else if (!nextTarget) {
      nextTarget = { ev, pos };
    }
  }

  // Handle gliding between previous tap and next tap, or fading in/out during idle beats
  if (nextTarget && t >= nextTarget.ev.arriveAt) {
    const startT = prevTarget && (!prevTarget.ev.leaveAt || prevTarget.ev.leaveAt > nextTarget.ev.arriveAt)
      ? prevTarget.ev.tapAt + 0.10
      : nextTarget.ev.arriveAt;
    const u = easeInOutCubic((t - startT) / Math.max(0.08, nextTarget.ev.tapAt - 0.05 - startT));
    const fromPos = prevTarget && (!prevTarget.ev.leaveAt || prevTarget.ev.leaveAt > nextTarget.ev.arriveAt)
      ? prevTarget.pos
      : { x: nextTarget.pos.x + 18, y: nextTarget.pos.y + 34 };
    const fadeIn = prevTarget && (!prevTarget.ev.leaveAt || prevTarget.ev.leaveAt > nextTarget.ev.arriveAt)
      ? 1
      : easeInOutCubic((t - nextTarget.ev.arriveAt) / 0.24);
    return {
      x: lerp(fromPos.x, nextTarget.pos.x, u),
      y: lerp(fromPos.y, nextTarget.pos.y, u),
      opacity: fadeIn,
      pressed: false,
      ripple: 0,
    };
  }

  if (prevTarget && prevTarget.ev.leaveAt && t <= prevTarget.ev.leaveAt) {
    const u = easeInOutCubic((t - (prevTarget.ev.tapAt + 0.12)) / Math.max(0.15, prevTarget.ev.leaveAt - (prevTarget.ev.tapAt + 0.12)));
    return {
      x: prevTarget.pos.x,
      y: prevTarget.pos.y,
      opacity: 1 - u,
      pressed: false,
      ripple: 0,
    };
  }

  // Stay gently resting on last tap if next tap is right away without leaveAt
  if (prevTarget && !prevTarget.ev.leaveAt && nextTarget && t < nextTarget.ev.arriveAt) {
    return {
      x: prevTarget.pos.x,
      y: prevTarget.pos.y,
      opacity: 1,
      pressed: false,
      ripple: 0,
    };
  }

  return active;
}

async function runFfprobe(filePath) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffprobeStatic.path, [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_name,width,height,r_frame_rate,pix_fmt,nb_frames',
      '-show_entries', 'format=duration,size',
      '-of', 'json',
      filePath,
    ]);
    let out = '';
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.on('close', (code) => {
      if (code === 0) resolve(JSON.parse(out));
      else reject(new Error(`ffprobe exited with code ${code}`));
    });
  });
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`Missing web/dist. Run "npm --prefix web run build" first.`);
  }

  const executablePath = findBrowserExecutable();
  console.log(`Using browser: ${executablePath}`);
  console.log(`Using ffmpeg: ${ffmpegPath}`);

  const { server, url } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--disable-gpu-vsync',
      '--font-render-hinting=none',
      '--hide-scrollbars',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1080, height: 1080 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();
  await page.addInitScript(VIRTUAL_CLOCK_SHIM);

  await page.goto(`${url}/?stage=video`, { waitUntil: 'networkidle' });

  // Wait for all images to decode cleanly
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? img.decode().catch(() => {})
          : new Promise((res) => {
              img.onload = () => img.decode().catch(() => {}).finally(res);
              img.onerror = res;
            })
      )
    );
  });

  // Step 2 warm-up frames so initial layout is settled
  await page.evaluate(() => {
    window.__vclock.step(16.6667);
    window.__vclock.step(16.6667);
  });

  const events = buildTapTimeline();
  const fired = new Set();
  const resolvedCoords = new Map();
  let loopResetDone = false;

  // Save a few inspection frames for visual verification
  const previewDir = path.join(__dirname, 'preview-frames');
  fs.mkdirSync(previewDir, { recursive: true });
  const previewFrameMarks = new Map([
    [0, '01-opening-chat.png'],
    [Math.round(3.3 * FPS), '02-recents-picker.png'],
    [Math.round(4.65 * FPS), '03-zoom-search-tap.png'],
    [Math.round(8.2 * FPS), '04-cake-search.png'],
    [Math.round(13.6 * FPS), '05-birthday-search.png'],
    [Math.round(18.5 * FPS), '06-three-selected.png'],
    [Math.round(24.0 * FPS), '07-album-and-reply.png'],
    [TOTAL_FRAMES - 1, '08-loop-end.png'],
  ]);

  // Spawn ffmpeg receiving 2x Retina (2160x2160) quality-99 frames and Lanczos-downscaling cleanly to 1080x1080
  const ffmpeg = spawn(ffmpegPath, [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
    '-vf', 'scale=1080:1080:flags=lanczos',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-level', '4.2',
    '-preset', 'slow',
    '-crf', '14',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-movflags', '+faststart',
    '-r', String(FPS),
    OUTPUT_MP4,
  ]);

  let ffmpegErr = '';
  ffmpeg.stderr.on('data', (chunk) => {
    ffmpegErr += chunk.toString();
  });

  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}:\n${ffmpegErr}`));
    });
  });

  const startTimeWall = Date.now();

  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;

    // Resolve selector coordinates right as an event approaches so layout is exact (e.g. after sheet opens or keyboard opens)
    for (const ev of events) {
      if (!resolvedCoords.has(ev.id) && t >= ev.arriveAt - 0.15) {
        const pt = await page.evaluate((sel) => window.__videoStage.getTargetCenter(sel), ev.selector);
        if (pt) resolvedCoords.set(ev.id, pt);
      }
    }

    // Fire actions at exact tap timestamps
    for (const ev of events) {
      if (!fired.has(ev.id) && t >= ev.tapAt) {
        fired.add(ev.id);
        // Re-measure right before tap for pixel-exact touch circle alignment
        const pt = await page.evaluate((sel) => window.__videoStage.getTargetCenter(sel), ev.selector);
        if (pt) resolvedCoords.set(ev.id, pt);

        await page.evaluate(({ fn, arg }) => {
          const demo = window.__tgDemo;
          if (!demo) return;
          if (fn === 'openPicker') demo.openPicker();
          else if (fn === 'openSearch') demo.openSearch();
          else if (fn === 'typeChar') demo.typeChar(arg);
          else if (fn === 'clearQuery') demo.setQuery('');
          else if (fn === 'dismissKb') demo.setKeyboardOpen(false);
          else if (fn === 'select') demo.toggleSelect(arg);
          else if (fn === 'send') demo.sendSelected();
        }, { fn: ev.fn, arg: ev.arg });
      }
    }

    // Seamless loop soft chat fade-reset near the end (27.3s -> 28.9s)
    if (t >= 27.3 && t < 28.05) {
      const fadeOut = 1 - easeInOutCubic((t - 27.3) / 0.75);
      await page.evaluate((op) => window.__videoStage.setChatTransitionFade(op), fadeOut);
    } else if (t >= 28.05 && !loopResetDone) {
      loopResetDone = true;
      await page.evaluate(() => {
        window.__tgDemo.reset();
        window.__videoStage.setChatTransitionFade(0);
      });
    } else if (t >= 28.05 && t <= 28.95) {
      const fadeIn = easeInOutCubic((t - 28.05) / 0.9);
      await page.evaluate((op) => window.__videoStage.setChatTransitionFade(op), fadeIn);
    } else if (t > 28.95) {
      await page.evaluate(() => window.__videoStage.setChatTransitionFade(1));
    }

    // Apply camera & touch cursor poses and advance virtual clock by exact 1/60s
    const cam = evaluateCamera(t);
    const touch = evaluateTouch(t, events, resolvedCoords);

    await page.evaluate(({ cam, touch, dtMs }) => {
      window.__videoStage.setCamera(cam);
      window.__videoStage.setTouch(touch);
      window.__vclock.step(dtMs);
    }, { cam, touch, dtMs: DT_MS });

    const frameBuf = await page.screenshot({ type: 'jpeg', quality: 99 });

    const previewName = previewFrameMarks.get(frame);
    if (previewName) {
      const pngBuf = await page.screenshot({ type: 'png' });
      fs.writeFileSync(path.join(previewDir, previewName), pngBuf);
    }

    if (!ffmpeg.stdin.write(frameBuf)) {
      await new Promise((res) => ffmpeg.stdin.once('drain', res));
    }

    if ((frame + 1) % 180 === 0 || frame === TOTAL_FRAMES - 1) {
      const pct = (((frame + 1) / TOTAL_FRAMES) * 100).toFixed(0);
      const elapsedSec = ((Date.now() - startTimeWall) / 1000).toFixed(1);
      console.log(`Rendered ${frame + 1}/${TOTAL_FRAMES} frames (${pct}%) in ${elapsedSec}s`);
    }
  }

  ffmpeg.stdin.end();
  await ffmpegDone;

  await browser.close();
  server.close();

  const probe = await runFfprobe(OUTPUT_MP4);
  console.log('\nFFprobe verification:');
  console.log(JSON.stringify(probe, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
