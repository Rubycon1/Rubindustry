(() => {
'use strict';
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const DIRS = [[1,0],[0,1],[-1,0],[0,-1]], ARR = ['→','↓','←','↑'];
const COST = {conv:{cu:1,pb:1}, drill:{cu:12}, duo:{cu:35,pb:6}, wall:{cu:6}};
const HP = {conv:45, drill:70, duo:110, wall:320, core:900};
const SW = {conv:'#c9a24a', drill:'#8a8fa8', duo:'#b57a43', wall:'#b4693a', erase:'#e05555'};
const LBL = {conv:'Pás', drill:'Vrták', duo:'Věž', wall:'Zeď', erase:'Bourat'};
const ORE = ['', '#e0914f', '#9b8fe0'];
const TOP = 50, BOT = 96;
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

function layout(){
  W = innerWidth; H = innerHeight;
  const d = Math.min(devicePixelRatio || 1, 2);
  cv.width = W * d; cv.height = H * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (cols){
    ox = Math.floor((W - cols * ts) / 2);
    oy = TOP + Math.floor((H - TOP - BOT - rows * ts) / 2);
  }
}
addEventListener('resize', layout);

/* ---------- mapa ---------- */
function newGame(){
  W = innerWidth; H = innerHeight;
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
  blds = [core]; ens = []; bul = []; fx = []; wave = 0; cd = 25; t = 0;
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
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++){
    const m = map[y][x], r = hs(x, y), px = x * ts, py = y * ts;
    g.fillStyle = m === 2 ? '#14141d' : m === 1 ? (r < .5 ? '#35603a' : '#3b6b40') : (r < .5 ? '#2b2e3f' : '#303348');
    g.fillRect(px, py, ts, ts);
    if (m === 2 && (!y || map[y - 1][x] !== 2)){
      g.fillStyle = '#262636'; g.fillRect(px, py, ts, 3);
    }
    if (m >= 3){
      g.fillStyle = ORE[m - 2];
      for (let k = 0; k < 4; k++){
        const s = Math.max(3, ts / 7) | 0;
        g.fillRect(
          px + 3 + (hs(x, y, k + 1) * (ts - s - 6) | 0),
          py + 3 + (hs(x, y, k + 9) * (ts - s - 6) | 0),
          s, s
        );
      }
    }
  }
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
  b.dataset.k = k;
  b.innerHTML = `<i style="background:${SW[k]}"></i>${LBL[k]}<small>${c ? c.cu + (c.pb ? '/' + c.pb : '') : ''}</small>`;
  b.onclick = () => sel(k); bar.appendChild(b);
});
const rot = document.createElement('button');
rot.id = 'rot';
rot.onclick = () => { dir = (dir + 1) % 4; setRot(); };
bar.appendChild(rot);
function setRot(){
  rot.innerHTML = `<i style="background:none;border:0;font-style:normal;font-size:1.2rem;line-height:18px">${ARR[dir]}</i>Směr<small></small>`;
}
function sel(k){
  tool = k;
  bar.querySelectorAll('button[data-k]').forEach(b => b.classList.toggle('sel', b.dataset.k === k));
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
  $('hp').textContent = Math.max(0, Math.ceil(core.hp / core.max * 100)) + '%';
  $('wv').textContent = `Vlna ${wave + 1} za ${Math.max(0, Math.ceil(cd))} s ▶`;
}

/* ---------- hra ---------- */
function start(){
  if (state === 'paused'){
    state = 'play';
    $('menu').hidden = true; $('hud').hidden = false; bar.hidden = false;
    beep(520, .1, 'triangle');
    return;
  }
  newGame();
  state = 'play';
  $('menu').querySelector('h1').innerHTML = MENU_TITLE;
  $('msg').textContent = MENU_MSG;
  $('play').textContent = 'Začít';
  $('menu').hidden = true; $('hud').hidden = false; bar.hidden = false;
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
function bar2(px, py, w, r){
  ctx.fillStyle = '#000'; ctx.fillRect(px, py - 5, w, 4);
  ctx.fillStyle = r > .5 ? '#6bd16b' : '#e05555';
  ctx.fillRect(px, py - 5, w * Math.max(0, Math.min(1, r)), 4);
}

function drawBld(b){
  const s = ts, px = b.x * s, py = b.y * s;
  if (b.t === 'conv'){
    ctx.fillStyle = '#3a3d4e'; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#4a4e63'; ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
    ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(b.d * Math.PI / 2);
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(2, s / 12);
    for (let k = 0; k < 2; k++){
      const o = (((t * 1.6 + k * .5) % 1) - .5) * s * .8;
      ctx.beginPath();
      ctx.moveTo(o - s * .1, -s * .22);
      ctx.lineTo(o + s * .1, 0);
      ctx.lineTo(o - s * .1, s * .22);
      ctx.stroke();
    }
    if (b.item){
      ctx.fillStyle = ORE[b.item];
      const o = (b.p - .5) * s * .8, q = s * .24;
      ctx.fillRect(o - q / 2, -q / 2, q, q);
    }
    ctx.restore();
  } else if (b.t === 'drill'){
    ctx.fillStyle = '#2e3040'; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#5a5f78'; ctx.fillRect(px + 3, py + 3, s - 6, s - 6);
    ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(t * 2.5);
    ctx.fillStyle = ORE[map[b.y][b.x] - 2];
    ctx.fillRect(-s * .2, -s * .2, s * .4, s * .4);
    ctx.fillStyle = '#2e3040'; ctx.fillRect(-s * .06, -s * .06, s * .12, s * .12);
    ctx.restore();
  } else if (b.t === 'duo'){
    ctx.fillStyle = '#6b4527'; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#b57a43'; ctx.fillRect(px + 3, py + 3, s - 6, s - 6);
    ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(b.ang);
    ctx.fillStyle = '#d5d8e3'; ctx.fillRect(0, -s * .09, s * .5, s * .18);
    ctx.fillStyle = '#8a8fa8'; ctx.fillRect(-s * .2, -s * .2, s * .4, s * .4);
    ctx.restore();
    if (b.ammo <= 0){ ctx.fillStyle = '#e05555'; ctx.fillRect(px + 3, py + 3, 5, 5); }
  } else if (b.t === 'wall'){
    ctx.fillStyle = '#7a3f1f'; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#b4693a'; ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
    ctx.fillStyle = '#8f4f28';
    ctx.fillRect(px + s / 2 - 1, py + 2, 2, s - 4);
    ctx.fillRect(px + 2, py + s / 2 - 1, s - 4, 2);
  } else {
    const x0 = (b.x - 1) * s, y0 = (b.y - 1) * s;
    ctx.fillStyle = '#2b2f45'; ctx.fillRect(x0, y0, s * 3, s * 3);
    ctx.fillStyle = '#4b5470'; ctx.fillRect(x0 + 3, y0 + 3, s * 3 - 6, s * 3 - 6);
    ctx.fillStyle = '#1f2235'; ctx.fillRect(x0 + s * .5, y0 + s * .5, s * 2, s * 2);
    ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f4a23b'; ctx.fillRect(-s * .38, -s * .38, s * .76, s * .76);
    ctx.restore();
    ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(b.ang);
    ctx.fillStyle = '#d5d8e3'; ctx.fillRect(0, -s * .06, s * .8, s * .12);
    ctx.restore();
  }
  if (b.fl > 0){
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    const m = b.t === 'core' ? 1 : 0;
    ctx.fillRect(px - m * s, py - m * s, s * (1 + 2 * m), s * (1 + 2 * m));
  }
  if (b.hp < b.max){
    b.t === 'core'
      ? bar2(px - s, py - s, s * 3, b.hp / b.max)
      : bar2(px, py, s, b.hp / b.max);
  }
}

function draw(){
  ctx.fillStyle = '#0d0c13'; ctx.fillRect(0, 0, W, H);
  if (!terr) return;
  ctx.save(); ctx.translate(ox, oy); ctx.drawImage(terr, 0, 0);
  for (const b of blds) drawBld(b);
  for (const e of ens){
    const px = e.x * ts, py = e.y * ts;
    if (e.sh > 0){
      ctx.strokeStyle = e.k === 'f' ? '#ffd166' : '#ff6b6b';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(e.tx * ts, e.ty * ts); ctx.stroke();
    }
    ctx.save(); ctx.translate(px, py); ctx.rotate(e.a);
    if (e.k === 'f'){
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(ts * .3, 0); ctx.lineTo(-ts * .25, -ts * .22);
      ctx.lineTo(-ts * .15, 0); ctx.lineTo(-ts * .25, ts * .22);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#9aa0b8'; ctx.fillRect(-ts * .3, -ts * .3, ts * .6, ts * .6);
      ctx.fillStyle = '#3a3d4e'; ctx.fillRect(-ts * .15, -ts * .15, ts * .3, ts * .3);
      ctx.fillStyle = '#e05555'; ctx.fillRect(ts * .12, -ts * .1, ts * .18, ts * .2);
    }
    ctx.restore();
    if (e.hp < e.max) bar2(px - ts * .3, py - ts * .3, ts * .6, e.hp / e.max);
  }
  ctx.fillStyle = '#ffd166';
  for (const q of bul) ctx.fillRect(q.x * ts - 2, q.y * ts - 2, 4, 4);
  for (const f of fx){
    ctx.globalAlpha = Math.min(1, f.l * 2);
    ctx.fillStyle = f.c;
    ctx.fillRect(f.x * ts, f.y * ts, 3, 3);
  }
  ctx.globalAlpha = 1;
  if (state === 'play' && hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < cols && hover[1] < rows){
    const [hx, hy] = hover;
    const targetBld = grid[hy][hx];
    const ok = tool === 'erase'
      ? (targetBld && targetBld.t !== 'core')
      : (can(hx, hy, tool) || (tool === 'conv' && targetBld && targetBld.t === 'conv'));
    ctx.globalAlpha = .5;
    ctx.fillStyle = ok ? SW[tool] : '#e05555';
    ctx.fillRect(hx * ts, hy * ts, ts, ts);
    ctx.globalAlpha = 1;
    if (tool === 'duo'){
      ctx.strokeStyle = 'rgba(255,255,255,.4)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc((hx + .5) * ts, (hy + .5) * ts, 5.5 * ts, 0, 6.28); ctx.stroke();
    }
  }
  ctx.restore();
}

let prev = performance.now();
function loop(now){
  const dt = Math.min(.05, (now - prev) / 1000); prev = now;
  if (state === 'play'){ update(dt); hud(); } else t += dt;
  draw(); requestAnimationFrame(loop);
}

$('play').addEventListener('click', start);
newGame(); requestAnimationFrame(loop);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')){
  addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
})();
