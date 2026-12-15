(() => {
'use strict';
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const hudEl = $('hud'), hpBox = $('hpBox');
const DIRS = [[1,0],[0,1],[-1,0],[0,-1]], ARR = ['→','↓','←','↑'];
const COST = {conv:{cu:1,pb:1}, drill:{cu:12}, duo:{cu:35,pb:6}, wall:{cu:6}};
const HP = {conv:45, drill:70, duo:110, wall:320, core:900};
const SW = {conv:'#c9a24a', drill:'#8a8fa8', duo:'#b57a43', wall:'#b4693a', erase:'#e05555'};
const LBL = {conv:'Pás', drill:'Vrták', duo:'Věž', wall:'Zeď', erase:'Bourat'};
const ORE = ['', '#e0914f', '#9b8fe0'];
const BOT = 96, TOP_MENU = 56;
let TOP = TOP_MENU;
const rnd = a => Math.random() * a;
const hs = (x, y, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 1274126177) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const MENU_TITLE = '<b>❮</b>RUBINDUSTRY<b>❯</b>';
const MENU_MSG = 'Těž měď a olovo vrtáky, veď je pásy do jádra a do věží. Brání jádro před vlnami nepřátel.';

let W, H, ts, cols, rows, ox, oy, map, grid, blds, ens, bul, fx, terr, core, wave, cd;
let state = 'menu', tool = 'conv', dir = 0, t = 0, best = 0, hover = null, last = null, down = false;
let hurtT = 0;
const shakeOn = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
try { best = +localStorage.getItem('ri-best') || 0; } catch (e) {}

let ac;
function beep(f, d = .06, type = 'square', v = .02){
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f, n);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f * .5), n + d);
    g.gain.setValueAtTime(v, n);
    g.gain.exponentialRampToValueAtTime(.0001, n + d);
    o.connect(g); g.connect(ac.destination);
    o.start(n); o.stop(n + d);
  } catch (e) {}
}

// horní okraj plochy: v menu malý, ve hře podle skutečné výšky HUD (i když se na mobilu zalomí na dva řádky)
function topSpace(){
  if (!hudEl.hidden){
    const r = hudEl.getBoundingClientRect();
    if (r.height) return Math.ceil(r.bottom) + 6;
  }
  return innerWidth <= 620 ? 96 : TOP_MENU;
}

function layout(){
  W = innerWidth; H = innerHeight;
  const d = Math.min(devicePixelRatio || 1, 2), cw = W * d | 0, ch = H * d | 0;
  if (cv.width !== cw || cv.height !== ch){ cv.width = cw; cv.height = ch; }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.imageSmoothingEnabled = false;
  TOP = topSpace();
  if (cols){
    ox = Math.floor((W - cols * ts) / 2);
    oy = TOP + Math.max(0, Math.floor((H - TOP - BOT - rows * ts) / 2));
  }
}
addEventListener('resize', layout);

/* ---------- mapa ---------- */
function newGame(){
  W = innerWidth; H = innerHeight;
  TOP = topSpace();
  ts = Math.max(24, Math.min(44, Math.floor(Math.min(W / 12, (H - TOP - BOT) / 11))));
  cols = Math.max(8, Math.floor(W / ts));
  rows = Math.max(8, Math.floor((H - TOP - BOT) / ts));
  layout();
  map = Array.from({length: rows}, () => Array(cols).fill(0));
  grid = Array.from({length: rows}, () => Array(cols).fill(null));
  const cx = Math.min(cols - 2, Math.max(1, cols >> 1));
  const cy = Math.min(rows - 2, Math.max(1, rows - 3));
  const blob = (v, x, y, r) => {
    for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++){
      const X = Math.round(x + i), Y = Math.round(y + j);
      if (X >= 0 && Y >= 0 && X < cols && Y < rows && i * i + j * j <= r * r * (.7 + Math.random() * .6)) map[Y][X] = v;
    }
  };
  for (let i = 0; i < cols * rows / 40; i++) blob(1, rnd(cols), rnd(rows), 2 + rnd(3));
  for (let i = 0; i < cols * rows / 55; i++) blob(2, rnd(cols), Math.max(1, rnd(rows - 5)), 1 + rnd(2));
  for (let i = 0; i < 3; i++){
    blob(3, rnd(cols), Math.max(1, rnd(rows - 7)), 1.5 + rnd(1.5));
    blob(4, rnd(cols), Math.max(1, rnd(rows - 7)), 1.5 + rnd(1.5));
  }
  blob(3, cx - 4, cy - 4, 2); blob(4, cx + 4, cy - 4, 2);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++){
    const Y = cy + j, X = cx + i;
    if (Y >= 0 && Y < rows && X >= 0 && X < cols) map[Y][X] = 0;
  }
  core = {t:'core', x:cx, y:cy, hp:HP.core, max:HP.core, cu:150, pb:40, cd:0, ang:0, fl:0, dead:false};
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++){
    const Y = cy + j, X = cx + i;
    if (Y >= 0 && Y < rows && X >= 0 && X < cols) grid[Y][X] = core;
  }
  blds = [core]; ens = []; bul = []; fx = []; wave = 0; cd = 25; t = 0; hurtT = 0;
  if (cx + 2 < cols && cy - 2 >= 0){
    const d = mk('duo', cx + 2, cy - 2, 0);
    d.ammo = 15;
  }
  paintTerrain();
}

function paintTerrain(){
  terr = document.createElement('canvas');
  terr.width = cols * ts; terr.height = rows * ts;
  const g = terr.getContext('2d');
  const dot = (style, x, y, w, h) => { g.fillStyle = style; g.fillRect(Math.round(x), Math.round(y), w, h); };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++){
    const m = map[y][x], r = hs(x, y), r2 = hs(x, y, 5), px = x * ts, py = y * ts;
    if (m === 1){
      // tráva
      dot(r < .5 ? '#2f5c3c' : '#33643f', px, py, ts, ts);
      dot('rgba(110,190,120,.22)', px, py, ts, 1.5);
      for (let k = 0; k < 2; k++){
        const gx = px + 2 + (hs(x, y, k + 1) * (ts - 6) | 0), gy = py + 3 + (hs(x, y, k + 7) * (ts - 10) | 0);
        dot('#4d8a55', gx, gy, 2, Math.max(2, ts * .1));
        dot('#22442c', gx + 2, gy + 2, 2, Math.max(2, ts * .07));
      }
    } else {
      // zem / skála
      dot(r < .5 ? '#2a2d40' : '#2e3147', px, py, ts, ts);
      if (r2 < .3) dot('rgba(0,0,0,.13)', px + 2 + (hs(x, y, 3) * (ts - 8) | 0), py + 2 + (hs(x, y, 4) * (ts - 8) | 0), Math.max(2, ts * .12), Math.max(2, ts * .08));
      for (let k = 0; k < 2; k++){
        const sx = px + 3 + (hs(x, y, k + 11) * (ts - 8) | 0), sy = py + 3 + (hs(x, y, k + 17) * (ts - 8) | 0), sl = Math.max(2, ts * .12);
        dot('rgba(255,255,255,.055)', sx, sy, sl, 2);
        dot('rgba(0,0,0,.2)', sx + 1, sy + 2, sl, 1.5);
      }
    }
    // jemná mřížka
    dot('rgba(255,255,255,.03)', px, py, ts, 1);
    dot('rgba(255,255,255,.03)', px, py, 1, ts);
    if (m === 2){
      // neprostupná skála
      dot('#13131d', px, py, ts, ts);
      dot('#1e1f2f', px + 1, py + 1, ts - 1, ts - 1);
      dot('rgba(0,0,0,.25)', px, py + ts - 4, ts, 4);
      const top = !y || map[y - 1][x] !== 2, left = !x || map[y][x - 1] !== 2;
      if (top){ dot('#3c4166', px, py, ts, 3); dot('#565d8c', px, py, ts, 1.2); }
      if (left) dot('#34385a', px, py, 2.5, ts);
      dot('rgba(0,0,0,.35)', px + 4 + (hs(x, y, 6) * (ts - ts * .4) | 0), py + ts * .35, ts * .22, 2);
      dot('rgba(0,0,0,.3)', px + ts * .2, py + ts * .62, ts * .16, 2);
    }
    if (m >= 3){
      // ruda = tmavší kámen + barevné nugety
      const o = m - 2, hi = ORE_HI[o], lo = ORE_LO[o], base = ORE[o];
      dot(o === 1 ? '#2a2530' : '#25243a', px, py, ts, ts);
      dot('rgba(255,255,255,.035)', px, py, ts, 1);
      const cs = Math.max(4, Math.round(ts * .24));
      const spots = [[.18, .16], [.56, .3], [.26, .58], [.62, .64]];
      for (let k = 0; k < 4; k++){
        const nx = px + ts * spots[k][0] + (hs(x, y, k + 21) - .5) * ts * .08;
        const ny = py + ts * spots[k][1] + (hs(x, y, k + 31) - .5) * ts * .08;
        dot('rgba(0,0,0,.4)', nx - 1, ny - 1, cs + 2, cs + 2);
        dot(base, nx, ny, cs, cs);
        dot(hi, nx + 1, ny + 1, Math.max(2, cs * .38), Math.max(2, cs * .3));
        dot(lo, nx + 1, ny + cs - Math.max(2, cs * .28) - 1, cs - 2, Math.max(2, cs * .28));
      }
    }
  }
  // statická vinětace plochy (kreslí se jen jednou)
  const cw = cols * ts, ch = rows * ts;
  const vg = g.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .35, cw / 2, ch / 2, Math.max(cw, ch) * .72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.34)');
  g.fillStyle = vg; g.fillRect(0, 0, cw, ch);
}

function mk(type, x, y, d){
  const b = {t:type, x, y, hp:HP[type], max:HP[type], d, item:0, p:0, ammo:0, cd:0, tm:0, ang:0, rr:0, fl:0, dead:false};
  grid[y][x] = b; blds.push(b); return b;
}
const at = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows) ? grid[y][x] : null;

/* ---------- stavění ---------- */
function can(x, y, type){
  if (x < 0 || y < 0 || x >= cols || y >= rows || grid[y][x] || map[y][x] === 2) return false;
  if (type === 'drill' && map[y][x] < 3) return false;
  const c = COST[type];
  return core.cu >= (c.cu || 0) && core.pb >= (c.pb || 0);
}

function apply(x, y){
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  const b = grid[y][x];
  if (tool === 'erase'){
    if (b && b.t !== 'core'){
      const c = COST[b.t];
      core.cu = Math.min(9999, core.cu + ((c.cu || 0) >> 1));
      core.pb = Math.min(9999, core.pb + ((c.pb || 0) >> 1));
      remove(b); beep(300, .06);
    }
    return;
  }
  if (b){
    if (tool === 'conv' && b.t === 'conv' && b.d !== dir){
      b.d = dir; beep(520, .03, 'triangle', .015);
    }
    return;
  }
  if (can(x, y, tool)){
    const c = COST[tool];
    core.cu -= c.cu || 0; core.pb -= c.pb || 0;
    mk(tool, x, y, dir); beep(660, .05);
  } else if (map[y][x] !== 2 && !(tool === 'drill' && map[y][x] < 3)){
    beep(190, .05, 'sawtooth', .015);
  }
}

function remove(b){
  if (!b || b.t === 'core' || b.dead) return;
  grid[b.y][b.x] = null;
  const idx = blds.indexOf(b);
  if (idx >= 0) blds.splice(idx, 1);
  b.dead = true;
}

function dragTo(gx, gy){
  if (!last){ last = [gx, gy]; apply(gx, gy); return; }
  let [lx, ly] = last, guard = 0;
  while ((lx !== gx || ly !== gy) && guard++ < 60){
    const dx = gx - lx, dy = gy - ly;
    let sx = 0, sy = 0;
    if (Math.abs(dx) >= Math.abs(dy)) sx = Math.sign(dx); else sy = Math.sign(dy);
    const nd = DIRS.findIndex(d => d[0] === sx && d[1] === sy);
    if (nd >= 0){
      if (tool === 'conv'){ const b = at(lx, ly); if (b && b.t === 'conv') b.d = nd; }
      dir = nd; setRot();
    }
    lx += sx; ly += sy; apply(lx, ly);
  }
  last = [gx, gy];
}

const tile = e => [Math.floor((e.clientX - ox) / ts), Math.floor((e.clientY - oy) / ts)];
cv.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  down = true; last = null;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  const [x, y] = tile(e); hover = [x, y]; dragTo(x, y);
});
cv.addEventListener('pointermove', e => {
  const [x, y] = tile(e); hover = [x, y];
  if (down && state === 'play') dragTo(x, y);
});
const up = () => { down = false; last = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

/* ---------- nástroje / HUD ---------- */
const bar = $('bar');
['conv', 'drill', 'duo', 'wall', 'erase'].forEach(k => {
  const b = document.createElement('button'), c = COST[k];
  b.dataset.k = k; b.type = 'button'; b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<i style="background:${SW[k]}"></i>${LBL[k]}<small>${c ? c.cu + (c.pb ? '/' + c.pb : '') : ''}</small>`;
  b.onclick = () => sel(k); bar.appendChild(b);
});
const rot = document.createElement('button');
rot.id = 'rot'; rot.type = 'button';
rot.setAttribute('aria-label', 'Otočit směr');
rot.onclick = () => { dir = (dir + 1) % 4; setRot(); };
bar.appendChild(rot);
function setRot(){
  rot.innerHTML = `<i style="background:none;border:0;font-style:normal;font-size:1.15rem;line-height:18px;color:var(--orange-hi);text-shadow:none">${ARR[dir]}</i>Směr<small></small>`;
}
function sel(k){
  tool = k;
  bar.querySelectorAll('button[data-k]').forEach(b => {
    const on = b.dataset.k === k;
    b.classList.toggle('sel', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
setRot(); sel('conv');

addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'r'){ dir = (dir + 1) % 4; setRot(); }
  const i = '12345'.indexOf(k);
  if (i >= 0) sel(['conv', 'drill', 'duo', 'wall', 'erase'][i]);
  if (e.key === 'Escape' && state === 'play'){
    state = 'paused';
    $('menu').querySelector('h1').innerHTML = MENU_TITLE;
    $('msg').textContent = `Aktuální vlna: ${wave}. Nejlepší výsledek: ${Math.max(best - 1, 0)}.`;
    $('play').textContent = 'Pokračovat';
    $('menu').hidden = false; $('hud').hidden = true; bar.hidden = true;
  }
});

$('wv').onclick = () => { if (state === 'play') cd = 0; };
function hud(){
  $('cu').textContent = core.cu; $('pb').textContent = core.pb;
  const hp = Math.max(0, Math.ceil(core.hp / core.max * 100));
  $('hp').textContent = hp + '%';
  hpBox.classList.toggle('low', hp <= 35);
  $('wv').textContent = `Vlna ${wave + 1} za ${Math.max(0, Math.ceil(cd))} s ▶`;
}

/* ---------- hra ---------- */
function start(){
  if (state === 'paused'){
    state = 'play';
    $('menu').hidden = true; $('hud').hidden = false; bar.hidden = false;
    layout();
    beep(520, .1, 'triangle');
    return;
  }
  state = 'play';
  $('menu').querySelector('h1').innerHTML = MENU_TITLE;
  $('msg').textContent = MENU_MSG;
  $('play').textContent = 'Začít';
  $('menu').hidden = true; $('hud').hidden = false; bar.hidden = false;
  newGame();
  beep(520, .15, 'triangle');
}

function over(){
  if (state === 'over') return;
  state = 'over';
  if (wave > best){
    best = wave;
    try { localStorage.setItem('ri-best', best); } catch (e) {}
  }
  const survived = Math.max(wave - 1, 0);
  $('menu').querySelector('h1').innerHTML = '<b>❮</b>JÁDRO PADLO<b>❯</b>';
  $('msg').textContent = `Přežil jsi ${survived} vln. Nejlepší výsledek: ${Math.max(best - 1, 0)}.`;
  $('play').textContent = 'Zkusit znovu';
  $('menu').hidden = false; $('hud').hidden = true; bar.hidden = true;
  beep(90, .6, 'sawtooth', .06);
}

function burst(x, y, c, n){
  for (let i = 0; i < n; i++){
    const a = rnd(6.28), s = 1 + rnd(4);
    fx.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .5 + rnd(.4), c});
  }
}

function hurt(b, d){
  if (!b || b.dead) return;
  b.hp -= d; b.fl = .1;
  if (b === core && d > .05) hurtT = .22;
  if (b.hp <= 0){
    burst(b.x + .5, b.y + .5, '#ffd166', b.t === 'core' ? 28 : 10);
    if (b === core) over(); else remove(b);
  }
}

function accept(n, item, from){
  if (!n || n.dead) return false;
  if (n === core) return true;
  if (n.t === 'conv'){
    const nx = n.x + DIRS[n.d][0], ny = n.y + DIRS[n.d][1];
    const pointsToFrom = from && from.t === 'core'
      ? (nx >= from.x - 1 && nx <= from.x + 1 && ny >= from.y - 1 && ny <= from.y + 1)
      : (from && nx === from.x && ny === from.y);
    return !n.item && !pointsToFrom;
  }
  if (n.t === 'duo') return item === 1 && n.ammo <= 14;
  return false;
}

function give(n, item){
  if (n === core){
    if (item === 1) core.cu = Math.min(core.cu + 1, 9999);
    else core.pb = Math.min(core.pb + 1, 9999);
  } else if (n.t === 'conv'){
    n.item = item; n.p = 0;
  } else if (n.t === 'duo'){
    n.ammo = Math.min(20, n.ammo + 5);
  }
}

function turret(b, cx, cy, R, rl, dm, ammo, dt){
  b.cd -= dt;
  let tg = null, bd = R * R;
  for (const e of ens){
    if (e.dead || e.hp <= 0) continue;
    const dx = e.x - cx, dy = e.y - cy, d = dx * dx + dy * dy;
    if (d < bd){ bd = d; tg = e; }
  }
  if (!tg) return;
  b.ang = Math.atan2(tg.y - cy, tg.x - cx);
  if (b.cd <= 0 && (!ammo || b.ammo > 0)){
    b.cd = rl; if (ammo) b.ammo--;
    bul.push({x: cx + Math.cos(b.ang) * .5, y: cy + Math.sin(b.ang) * .5, tg, d: dm, l: 1.5});
    beep(900, .04, 'square', .01);
  }
}

function spawnWave(){
  wave++;
  const nf = Math.min(16, 2 + wave), nd = Math.floor(wave * .85), k = 1 + wave * .06;
  const mkE = (kind, i) => {
    const side = wave >= 3 ? Math.floor(rnd(3)) : 0;
    let x, y;
    if (side === 0){ x = rnd(cols); y = -1 - rnd(4) - i * .6; }
    else if (side === 1){ x = -1 - rnd(3) - i * .6; y = rnd(rows * .6); }
    else { x = cols + 1 + rnd(3) + i * .6; y = rnd(rows * .6); }
    const f = kind === 'f';
    ens.push({
      k: kind, x, y,
      hp: (f ? 22 : 90) * k, max: (f ? 22 : 90) * k,
      sp: f ? 2.4 : .8, rng: f ? .7 : 3.2, dmg: f ? 9 : 14,
      a: 0, sh: 0, dead: false
    });
  };
  for (let i = 0; i < nf; i++) mkE('f', i);
  for (let i = 0; i < nd; i++) mkE('d', i);
  beep(140, .4, 'sawtooth', .05);
}

function update(dt){
  t += dt; cd -= dt;
  if (cd <= 0){ spawnWave(); cd = Math.max(22, 38 - wave); }

  for (const b of [...blds]){
    if (b.dead) continue;
    b.fl = Math.max(0, b.fl - dt);
    if (b.t === 'conv' && b.item){
      b.p = Math.min(1, b.p + dt * 4);
      if (b.p >= 1){
        const n = at(b.x + DIRS[b.d][0], b.y + DIRS[b.d][1]);
        if (n && accept(n, b.item, b)){ give(n, b.item); b.item = 0; b.p = 0; }
      }
    } else if (b.t === 'drill'){
      b.tm = Math.min(1.3, b.tm + dt);
      if (b.tm >= 1.3){
        const it = map[b.y][b.x] - 2;
        for (let i = 0; i < 4; i++){
          const d = DIRS[(b.rr + i) % 4], n = at(b.x + d[0], b.y + d[1]);
          if (n && accept(n, it, b)){ give(n, it); b.rr = (b.rr + i + 1) % 4; b.tm = 0; break; }
        }
      }
    } else if (b.t === 'duo'){
      turret(b, b.x + .5, b.y + .5, 5.5, .3, 9, true, dt);
    } else if (b.t === 'core'){
      turret(b, b.x + .5, b.y + .5, 5, .5, 6, false, dt);
    }
  }

  for (const q of bul){
    q.l -= dt;
    if (!q.tg || q.tg.dead || q.tg.hp <= 0){ q.l = 0; continue; }
    const dx = q.tg.x - q.x, dy = q.tg.y - q.y, d = Math.hypot(dx, dy);
    if (d < .45){
      q.tg.hp -= q.d; q.l = 0;
      burst(q.x, q.y, '#ffd166', 2);
      if (q.tg.hp <= 0 && !q.tg.dead){
        q.tg.dead = true;
        burst(q.tg.x, q.tg.y, q.tg.k === 'f' ? '#ffd166' : '#c0c4d6', 12);
        beep(200 + rnd(100), .1, 'sawtooth', .03);
      }
    } else {
      q.x += dx / d * 17 * dt; q.y += dy / d * 17 * dt;
    }
  }
  bul = bul.filter(q => q.l > 0);

  const cxp = core.x + .5, cyp = core.y + .5;
  for (const e of ens){
    if (e.dead) continue;
    if (e.hp <= 0){
      e.dead = true;
      burst(e.x, e.y, e.k === 'f' ? '#ffd166' : '#c0c4d6', 12);
      beep(200 + rnd(100), .1, 'sawtooth', .03);
      continue;
    }
    let tg = null, bd = 1e9;
    for (const b of blds){
      if (b.dead) continue;
      const d = Math.hypot(b.x + .5 - e.x, b.y + .5 - e.y) - (b === core ? 1.3 : 0);
      if (d < bd){ bd = d; tg = b; }
    }
    e.sh = Math.max(0, e.sh - dt);
    if (tg && bd <= e.rng){
      e.sh = .1; e.tx = tg.x + .5; e.ty = tg.y + .5;
      e.a = Math.atan2(e.ty - e.y, e.tx - e.x);
      hurt(tg, e.dmg * dt);
    } else {
      const gx = e.k === 'f' && tg ? tg.x + .5 : cxp;
      const gy = e.k === 'f' && tg ? tg.y + .5 : cyp;
      const d = Math.hypot(gx - e.x, gy - e.y) || 1;
      e.a = Math.atan2(gy - e.y, gx - e.x);
      e.x += (gx - e.x) / d * e.sp * dt;
      e.y += (gy - e.y) / d * e.sp * dt;
    }
  }
  ens = ens.filter(e => !e.dead);

  for (const f of fx){ f.x += f.vx * dt; f.y += f.vy * dt; f.l -= dt; }
  fx = fx.filter(f => f.l > 0);
}

/* ---------- kreslení ---------- */
const ORE_HI = ['', '#ffc592', '#d3caff'], ORE_LO = ['', '#a35c28', '#5e51b5'];
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
function rr(x, y, w, h, r){
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, c){ rr(x, y, w, h, r); ctx.fillStyle = c; ctx.fill(); }

// základová deska budovy: tmavý rám, tělo a světlý horní / tmavý spodní odlesk
function plate(px, py, s, fill, lo, hi){
  const r = Math.max(3, s * .17);
  fillRR(px + .5, py + .5, s - 1, s - 1, r, '#0b0a11');
  fillRR(px + 2.5, py + 2.5, s - 5, s - 5, r - 1.5, fill);
  ctx.fillStyle = hi; ctx.fillRect(px + s * .24, py + 4.5, s * .52, 2);
  ctx.fillStyle = lo; ctx.fillRect(px + s * .24, py + s - 6.5, s * .52, 2);
}

function bar2(x, y, w, ratio){
  const h = Math.max(4, Math.round(ts * .11)), r = Math.max(0, Math.min(1, ratio));
  fillRR(x, y - h - 2, w, h, h / 2, 'rgba(8,7,13,.82)');
  if (r > 0){
    const fw = Math.max(h - 2, (w - 2) * r);
    fillRR(x + 1, y - h - 1, fw, h - 2, (h - 2) / 2, r > .5 ? '#63d67d' : r > .25 ? '#f0b546' : '#e05555');
  }
}

function drawBld(b){
  const s = ts, px = b.x * s, py = b.y * s, mid = px + s / 2;
  if (b.t === 'conv'){
    plate(px, py, s, '#3a4059', '#272b3e', '#596185');
    const L = s * .78, T = s * .46, span = L - s * .18;
    ctx.save(); ctx.translate(mid, mid); ctx.rotate(b.d * Math.PI / 2);
    fillRR(-L / 2, -T / 2, L, T, s * .09, '#141726');
    ctx.fillStyle = '#2b3049';
    ctx.fillRect(-L / 2 + 3, -T / 2, L - 6, 2);
    ctx.fillRect(-L / 2 + 3, T / 2 - 2, L - 6, 2);
    ctx.strokeStyle = '#eeb04b'; ctx.lineWidth = Math.max(2, s * .075); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++){
      const p = (t * 1.25 + k / 3) % 1, o = -span / 2 + p * span;
      ctx.globalAlpha = .2 + .8 * Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.moveTo(o - s * .06, -T * .2); ctx.lineTo(o + s * .07, 0); ctx.lineTo(o - s * .06, T * .2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (b.item){
      const i = b.item, q = s * .3, o = (b.p - .5) * span;
      fillRR(o - q / 2 - 2, -q / 2 - 2, q + 4, q + 4, s * .07, '#0b0a11');
      fillRR(o - q / 2, -q / 2, q, q, s * .05, ORE[i]);
      ctx.fillStyle = ORE_HI[i]; ctx.fillRect(o - q / 2 + 2, -q / 2 + 2, q * .38, Math.max(2, q * .22));
      ctx.fillStyle = ORE_LO[i]; ctx.fillRect(o - q / 2 + 1, q / 2 - Math.max(2, q * .16) - 1, q - 2, Math.max(2, q * .16));
    }
    ctx.restore();
  } else if (b.t === 'drill'){
    plate(px, py, s, '#474d69', '#2c3046', '#6c7497');
    ctx.fillStyle = '#181b29';
    for (const [ax, ay] of [[.22,.22],[.78,.22],[.22,.78],[.78,.78]]){
      ctx.beginPath(); ctx.arc(px + s * ax, py + s * ay, Math.max(1.2, s * .04), 0, 6.283); ctx.fill();
    }
    const i = map[b.y][b.x] - 2;
    ctx.save(); ctx.translate(mid, mid); ctx.rotate(t * 1.8);
    fillRR(-s * .25, -s * .25, s * .5, s * .5, s * .1, '#11131f');
    fillRR(-s * .21, -s * .21, s * .42, s * .42, s * .08, ORE[i]);
    fillRR(-s * .21, -s * .21, s * .42, s * .15, s * .07, ORE_HI[i]);
    fillRR(-s * .21, s * .08, s * .42, s * .13, s * .06, ORE_LO[i]);
    ctx.fillStyle = '#11131f'; ctx.beginPath(); ctx.arc(0, 0, s * .09, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#dfe3f2'; ctx.beginPath(); ctx.arc(-s * .02, -s * .02, s * .032, 0, 6.283); ctx.fill();
    ctx.restore();
  } else if (b.t === 'duo'){
    plate(px, py, s, '#6b4526', '#432a15', '#9a6a41');
    fillRR(px + s * .17, py + s * .17, s * .66, s * .66, s * .12, '#8f5c33');
    fillRR(px + s * .21, py + s * .21, s * .58, s * .58, s * .1, '#c68a52');
    ctx.save(); ctx.translate(mid, mid); ctx.rotate(b.ang);
    fillRR(-s * .08, -s * .17, s * .6, s * .34, s * .07, '#141622');
    ctx.fillStyle = '#e2e5f1'; ctx.fillRect(s * .02, -s * .1, s * .38, s * .2);
    ctx.fillStyle = '#aab1cc'; ctx.fillRect(s * .02, s * .02, s * .38, s * .08);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(s * .04, -s * .09, s * .34, s * .035);
    ctx.fillStyle = '#141622'; ctx.fillRect(s * .38, -s * .13, s * .1, s * .26);
    ctx.fillStyle = '#e2e5f1'; ctx.fillRect(s * .41, -s * .07, s * .035, s * .14);
    ctx.fillStyle = '#141622'; ctx.beginPath(); ctx.arc(0, 0, s * .23, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#c68a52'; ctx.beginPath(); ctx.arc(0, 0, s * .16, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#141622'; ctx.beginPath(); ctx.arc(0, 0, s * .06, 0, 6.283); ctx.fill();
    ctx.restore();
    if (b.ammo <= 0){
      ctx.globalAlpha = .55 + .45 * Math.sin(t * 9);
      fillRR(mid - s * .09, py + s * .06, s * .18, s * .09, s * .045, '#ff5d5d');
      ctx.globalAlpha = 1;
    }
  } else if (b.t === 'wall'){
    plate(px, py, s, '#7b4323', '#4a2613', '#a65e35');
    const p = s * .17, bw = s - p * 2, rh = bw / 3, br = Math.max(1, s * .03);
    fillRR(px + p, py + p, bw, bw, s * .07, '#4d2814');
    for (let row = 0; row < 3; row++){
      const yy = py + p + row * rh + 1, off = row % 2 ? bw / 4 : -bw / 4;
      const tone = row === 2 ? '#94532e' : row === 0 ? '#a86138' : '#a05a32';
      for (let k = -1; k < 3; k++){
        const bx = px + p + off + k * (bw / 2) + 1;
        // cihly u okraje se nesmí vylít mimo zaoblený rám
        const x0 = Math.max(bx, px + p + 1), x1 = Math.min(bx + bw / 2 - 2, px + p + bw - 1);
        if (x1 - x0 > 1) fillRR(x0, yy, x1 - x0, rh - 2, br, tone);
      }
    }
    rr(px + p, py + p, bw, bw, s * .07);
    ctx.strokeStyle = '#0b0a11'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(px + p + 3, py + p + 2, bw - 6, 2);
  } else {
    // jádro 3x3
    const x0 = (b.x - 1) * s, y0 = (b.y - 1) * s, S = s * 3, R = s * .22, cy = py + s * 1.5;
    fillRR(x0 + 1.5, y0 + 1.5, S - 3, S - 3, R, '#0b0a11');
    fillRR(x0 + 4, y0 + 4, S - 8, S - 8, R - 2, '#39405e');
    ctx.fillStyle = '#56608a'; ctx.fillRect(x0 + s * .5, y0 + 6, S - s, 2);
    ctx.fillStyle = '#262b41'; ctx.fillRect(x0 + s * .5, y0 + S - 8, S - s, 2);
    const lp = .55 + .45 * Math.sin(t * 3);
    for (const [ax, ay] of [[.16,.16],[.84,.16],[.16,.84],[.84,.84]]){
      ctx.fillStyle = `rgba(244,162,59,${.3 + .55 * lp})`;
      ctx.beginPath(); ctx.arc(x0 + S * ax, y0 + S * ay, Math.max(2, s * .06), 0, 6.283); ctx.fill();
    }
    fillRR(x0 + s * .42, y0 + s * .42, S - s * .84, S - s * .84, s * .13, '#1a1d30');
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x0 + s * .62, y0 + s * .45, S - s * 1.24, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x0 + s * .62, y0 + S - s * .47, S - s * 1.24, 2);
    // záře pod diamantem
    const gr = ctx.createRadialGradient(mid, cy, 0, mid, cy, s * 1.45);
    gr.addColorStop(0, 'rgba(244,162,59,.36)');
    gr.addColorStop(.55, 'rgba(244,162,59,.11)');
    gr.addColorStop(1, 'rgba(244,162,59,0)');
    ctx.fillStyle = gr; ctx.fillRect(x0 + s * .1, y0 + s * .1, S - s * .2, S - s * .2);
    // diamant
    ctx.save(); ctx.translate(mid, cy); ctx.rotate(Math.PI / 4);
    const d = s * .5 * (1 + Math.sin(t * 2.4) * .035);
    fillRR(-d, -d, d * 2, d * 2, s * .12, '#7c4410');
    fillRR(-d + s * .07, -d + s * .07, (d - s * .07) * 2, (d - s * .07) * 2, s * .1, '#f4a23b');
    fillRR(-d + s * .09, -d + s * .09, d * 1.1, s * .15, s * .06, 'rgba(255,240,200,.6)');
    fillRR(-d + s * .09, d - s * .23, (d - s * .07) * 2, s * .14, s * .06, 'rgba(0,0,0,.22)');
    fillRR(-d * .3, -d * .3, d * .6, d * .6, s * .05, '#8a4a10');
    fillRR(-d * .17, -d * .17, d * .34, d * .34, s * .04, '#ffd27a');
    ctx.restore();
    // hlaveň
    ctx.save(); ctx.translate(mid, cy); ctx.rotate(b.ang);
    fillRR(-s * .18, -s * .15, s * 1.1, s * .3, s * .09, '#11131f');
    ctx.fillStyle = '#e6e9f4'; ctx.fillRect(s * .02, -s * .085, s * .78, s * .17);
    ctx.fillStyle = '#a8afcb'; ctx.fillRect(s * .02, s * .02, s * .78, s * .065);
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(s * .05, -s * .075, s * .72, s * .03);
    ctx.fillStyle = '#11131f'; ctx.fillRect(s * .78, -s * .115, s * .12, s * .23);
    ctx.fillStyle = '#ffb14a'; ctx.fillRect(s * .83, -s * .05, s * .04, s * .1);
    ctx.fillStyle = '#11131f'; ctx.beginPath(); ctx.arc(0, 0, s * .28, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#454c6b'; ctx.beginPath(); ctx.arc(0, 0, s * .19, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffbf66'; ctx.beginPath(); ctx.arc(0, 0, s * .07, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  if (b.fl > 0){
    const m = b.t === 'core' ? 1 : 0;
    ctx.globalAlpha = .38;
    fillRR(px - m * s, py - m * s, s * (1 + 2 * m), s * (1 + 2 * m), Math.max(3, s * (m ? .2 : .15)), '#fff');
    ctx.globalAlpha = 1;
  }
  if (b.hp < b.max){
    b.t === 'core'
      ? bar2(px - s, py - s, s * 3, b.hp / b.max)
      : bar2(px, py, s, b.hp / b.max);
  }
}

function drawEnemy(e){
  const px = e.x * ts, py = e.y * ts, s = ts;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(px, py + s * .24, s * .3, s * .13, 0, 0, 6.283); ctx.fill();
  if (e.sh > 0){
    ctx.strokeStyle = e.k === 'f' ? 'rgba(255,209,102,.75)' : 'rgba(255,107,107,.8)';
    ctx.lineWidth = Math.max(2, s * .055); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(e.tx * ts, e.ty * ts); ctx.stroke();
  }
  ctx.save(); ctx.translate(px, py); ctx.rotate(e.a);
  if (e.k === 'f'){
    ctx.fillStyle = '#7a4c10';
    ctx.beginPath();
    ctx.moveTo(s * .36, 0); ctx.lineTo(-s * .26, -s * .27); ctx.lineTo(-s * .14, 0); ctx.lineTo(-s * .26, s * .27);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(s * .27, 0); ctx.lineTo(-s * .18, -s * .19); ctx.lineTo(-s * .09, 0); ctx.lineTo(-s * .18, s * .19);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3c9';
    ctx.beginPath();
    ctx.moveTo(s * .17, 0); ctx.lineTo(-s * .02, -s * .075); ctx.lineTo(-s * .02, s * .075);
    ctx.closePath(); ctx.fill();
  } else {
    fillRR(-s * .32, -s * .32, s * .64, s * .64, s * .13, '#171a28');
    fillRR(-s * .27, -s * .27, s * .54, s * .54, s * .1, '#9aa1bc');
    fillRR(-s * .27, -s * .27, s * .54, s * .16, s * .08, '#c3c9e0');
    fillRR(-s * .27, s * .12, s * .54, s * .15, s * .07, '#727896');
    ctx.fillStyle = '#22263a'; ctx.beginPath(); ctx.arc(0, 0, s * .17, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(s * .05, 0, s * .08, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffd0d0'; ctx.beginPath(); ctx.arc(s * .07, -s * .02, s * .03, 0, 6.283); ctx.fill();
  }
  ctx.restore();
  if (e.hp < e.max) bar2(px - s * .32, py - s * .3, s * .64, e.hp / e.max);
}

function draw(){
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#08070d'; ctx.fillRect(0, 0, W, H);
  if (!terr) return;
  const sh = shakeOn && hurtT > 0 ? hurtT / .22 * 2.5 : 0;
  const sx = sh ? (Math.random() - .5) * 2 * sh : 0, sy = sh ? (Math.random() - .5) * 2 * sh : 0;
  ctx.save();
  ctx.translate(ox + sx, oy + sy);
  // rám plochy
  const bw = cols * ts, bh = rows * ts;
  ctx.fillStyle = '#05040a'; ctx.fillRect(-5, -5, bw + 10, bh + 10);
  ctx.fillStyle = '#2f3552';
  ctx.fillRect(-2, -3, bw + 4, 2); ctx.fillRect(-3, -2, 2, bh + 4);
  ctx.fillRect(-2, bh + 1, bw + 4, 2); ctx.fillRect(bw + 1, -2, 2, bh + 4);
  ctx.drawImage(terr, 0, 0);
  for (const b of blds) drawBld(b);
  for (const e of ens) drawEnemy(e);
  // střely
  for (const q of bul){
    const bx = q.x * ts, by = q.y * ts;
    ctx.fillStyle = 'rgba(255,209,102,.28)';
    ctx.beginPath(); ctx.arc(bx, by, Math.max(4, ts * .13), 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff1c2';
    ctx.beginPath(); ctx.arc(bx, by, Math.max(1.8, ts * .055), 0, 6.283); ctx.fill();
  }
  // částice
  for (const f of fx){
    const sz = Math.max(2, ts * .075 * (.5 + f.l));
    ctx.globalAlpha = Math.min(1, f.l * 2.2); ctx.fillStyle = f.c;
    ctx.fillRect(f.x * ts - sz / 2, f.y * ts - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
  // náhled nástroje
  if (state === 'play' && hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < cols && hover[1] < rows){
    const [hx, hy] = hover, targetBld = grid[hy][hx];
    const ok = tool === 'erase'
      ? (targetBld && targetBld.t !== 'core')
      : (can(hx, hy, tool) || (tool === 'conv' && targetBld && targetBld.t === 'conv'));
    const col = ok ? SW[tool] : '#ff5d5d', r = Math.max(3, ts * .16);
    fillRR(hx * ts + 2, hy * ts + 2, ts - 4, ts - 4, r, rgba(col, .26));
    rr(hx * ts + 2, hy * ts + 2, ts - 4, ts - 4, r);
    ctx.strokeStyle = rgba(col, .95); ctx.lineWidth = 2; ctx.stroke();
    if (ok && tool === 'conv'){
      ctx.save(); ctx.translate((hx + .5) * ts, (hy + .5) * ts); ctx.rotate(dir * Math.PI / 2);
      ctx.strokeStyle = rgba(col, .95); ctx.lineWidth = Math.max(2, ts * .07); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-ts * .14, -ts * .14); ctx.lineTo(ts * .1, 0); ctx.lineTo(-ts * .14, ts * .14); ctx.stroke();
      ctx.restore();
    }
    if (tool === 'duo' && ok){
      ctx.save(); ctx.setLineDash([7, 7]); ctx.lineDashOffset = -t * 14;
      ctx.strokeStyle = 'rgba(255,255,255,.38)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc((hx + .5) * ts, (hy + .5) * ts, 5.5 * ts, 0, 6.283); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  if (hurtT > 0){
    ctx.fillStyle = `rgba(224,85,85,${(hurtT / .22) * .14})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let prev = performance.now();
function loop(now){
  const dt = Math.min(.05, (now - prev) / 1000); prev = now;
  hurtT = Math.max(0, hurtT - dt);
  if (state === 'play'){ update(dt); hud(); } else t += dt;
  draw(); requestAnimationFrame(loop);
}

$('play').addEventListener('click', start);
newGame(); requestAnimationFrame(loop);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')){
  addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
})();
