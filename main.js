/*
 * Anime Galaxy: your vault as an anime-style galaxy, in a tab.
 * Plain JavaScript on purpose: this file is the source, there is no build step.
 * It reads note names, links and dates. It never reads what is inside a note, and it never uses the network.
 */
'use strict';
const { Plugin, ItemView, PluginSettingTab, Setting, FuzzySuggestModal, Menu, Notice, Platform, TFile, Keymap, debounce, normalizePath } = require('obsidian');

const VIEW = 'anime-galaxy-view';
const KINDS_OF_FILE = ['md', 'canvas', 'base'];
const DAY = 86400000;
const DEFAULTS = {
  wander: true, wanderAfter: 10, follow: true, mine: true, agents: true,
  log: '.agent-pulse/events.jsonl', names: '', links: 12, open: 'tab', skip: ''
};
const SPRITES = {}, ART = {};      // pictures are painted once and shared by every open galaxy

// ---------------------------------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------------------------------
function createGalaxy(root, opt, on) {
  var win = root.win || window, doc = root.doc || document;
  var make = function (tag, cls) { var e = doc.createElement(tag); e.className = cls; root.appendChild(e); return e; };
  var bg = make('canvas', 'ag-bg'), cv = make('canvas', 'ag-cv'), cap = make('div', 'ag-cap'), cardEl = make('div', 'ag-card'), tip = make('div', 'ag-tip'), btnEl = make('button', 'ag-btn'), msg = make('div', 'ag-msg');
  cardEl.appendChild(doc.createElement('b')); cardEl.appendChild(doc.createElement('span'));
  btnEl.setAttribute('aria-label', 'Tour your notes by itself');
  var still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;    // the system asks for less movement
  var Q = Platform.isMobile ? 2 : 3;                                         // how finely the pictures are painted
  var PAL = ['#ffffff', '#5cc4ff', '#c493ff', '#46ecca', '#ffc25a', '#ff78b4', '#9cf784', '#fff07a', '#86dcff', '#f49cff'];
  var AGENT = { grok: ['Grok', '#ffffff'], cursor: ['Cursor', '#5ad1ff'], claude: ['Claude', '#ff8f66'], codex: ['Codex', '#3ddc97'],
    gemini: ['Gemini', '#a78bfa'], antigravity: ['Antigravity', '#4285f4'], human: ['You', '#ffd166'], other: ['Another app', '#9cf784'] };
  var OPS = { r: 'read', w: 'edited', c: 'created' }, LIFE = 9000, TRAVEL = 700, LINKGLOW = 0.24;
  var g = cv.getContext('2d'), W = 0, H = 0, dpr = 1, quality = 1;
  var N = 0, P = null, G = null, L = null, D = null, S = null, NAMES = [], ver = '', R = 1;
  var yaw = 0.6, pitch = 0.62, zoom = 1, touched = -1e9;
  var pulses = [], lastOf = {}, sprites = SPRITES, edges = [], TILT = 0.62, FIT = 1, MID = 0;
  var BD = 1, WANDER = opt.wander && !still, cam = [0, 0, 0, 3.1, 1, 0, 0], vel = [0, 0, 0, 0, 0, 0, 0], tour = null, at = {}, stop = null, lit = null, goal = -1, mode = '', since = 0, active = 0, been = [], visits = [], moving = false;
  var hover = -1, mouse = null, nudged = -1e9, dead = false, seen = true;

  function agent(a) { var own = opt.agentNames[a], d = AGENT[a]; return [own || (d ? d[0] : a.charAt(0).toUpperCase() + a.slice(1)), d ? d[1] : '#7ee0ff']; }
  function rgba(hex, al) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + al + ')'; }
  function sprite(c, hot) {
    var k = c + (hot ? 'h' : ''); if (sprites[k]) return sprites[k];
    var z = hot ? 96 : 32, s = canvas(z), x = s.getContext('2d');
    var r = x.createRadialGradient(z / 2, z / 2, 0, z / 2, z / 2, z / 2);
    r.addColorStop(0, '#fff'); r.addColorStop(hot ? 0.12 : 0.22, c); r.addColorStop(hot ? 0.3 : 0.42, rgba(c, 0.32)); r.addColorStop(1, rgba(c, 0));
    x.fillStyle = r; x.fillRect(0, 0, z, z); return sprites[k] = s;
  }
  function star(x, cx, cy, a, b) { x.beginPath(); for (var i = 0; i < 8; i++) { var q = i * 0.7854, l = i % 2 ? b : a; x.lineTo(cx + Math.cos(q) * l, cy + Math.sin(q) * l); } x.closePath(); x.fill(); }
  function twinkle(c) {
    var k = c + 't'; if (sprites[k]) return sprites[k];
    var s = canvas(64), x = s.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 26); q.addColorStop(0, rgba(c, 0.75)); q.addColorStop(0.45, rgba(c, 0.22)); q.addColorStop(1, rgba(c, 0)); x.fillStyle = q; x.fillRect(0, 0, 64, 64);
    x.fillStyle = c; star(x, 32, 32, 31, 6.5); x.fillStyle = '#fff'; star(x, 32, 32, 21, 5); return sprites[k] = s;
  }
  // ---- suns, planets and rings. Each kind is painted once and then only copied.
  var K = null, BODY = null, ORDER = [], NEW = {}, art = ART;
  function canvas(z) { var c = doc.createElement('canvas'); c.width = c.height = z * Q; c.getContext('2d').scale(Q, Q); return c; }
  function dice(n) { var v = n * 48271 % 2147483647 || 1; return function () { v = v * 48271 % 2147483647; return v / 2147483647; }; }
  function tone(hex, k) { var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); }; return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }
  // a planet lit from the right; it is turned so that this side faces its sun
  // twenty worlds, each in two colourings: [base, dark, light, accent]
  var WORLDS = [
    ['#f0a35a', '#b4532f', '#ffe3ad', '#fff4d8', '#6fd3e8', '#2b7fb8', '#d4fbff', '#ffffff'],     // 0 banded giant with a storm
    ['#3f8ef0', '#2157b8', '#4fd36a', '#ffffff', '#35b8c9', '#1b6e92', '#ffcf6b', '#ffffff'],     // 1 oceans, land, clouds
    ['#b9b3c9', '#7d7596', '#e9e4f4', '#5f587a', '#d9b48f', '#96704f', '#f6e2c6', '#7a583d'],     // 2 cratered moon
    ['#4a1f35', '#2a1024', '#ff7a2f', '#ffd84d', '#1f2b4d', '#121a33', '#38e0ff', '#c8fbff'],     // 3 lava / plasma cracks
    ['#c9f1ff', '#79c3ee', '#ffffff', '#4f9bd8', '#e6d9ff', '#a88be8', '#ffffff', '#7c5fd0'],     // 4 cracked ice with caps
    ['#f2b04c', '#c9752b', '#ffdd8e', '#8f4a1d', '#e8745a', '#a93d3f', '#ffb394', '#6f2530'],     // 5 desert dunes
    ['#ff8cc6', '#e0529b', '#ffffff', '#ffd1ea', '#8ff0c0', '#34b98a', '#ffffff', '#d8ffea'],     // 6 candy swirl
    ['#8ed04b', '#4b8f2c', '#d9ff7a', '#2f5f22', '#b06be0', '#6f35a8', '#f0b2ff', '#45206e'],     // 7 bubbling slime
    ['#a77bff', '#6b3fd6', '#e2ceff', '#ffffff', '#ff6f91', '#c22f62', '#ffc4d2', '#ffffff'],     // 8 cut crystal
    ['#3d52b0', '#2a3a86', '#ffe27a', '#ffa05c', '#7a45b8', '#56308c', '#8ff7ff', '#ff94dc'],     // 9 night side full of cities
    ['#f7f2e8', '#2c2a4a', '#ffffff', '#ff6b6b', '#ffe066', '#3b2f63', '#fff6c4', '#ff7eb6'],     // 10 bold stripes
    ['#5a3fd0', '#2f1f8a', '#ff8ae2', '#ffffff', '#17788f', '#0c4560', '#7dffcf', '#ffffff'],     // 11 a galaxy in a ball
    ['#d8482f', '#8c2324', '#ff9a6b', '#5a1420', '#c98a3a', '#7d4a1c', '#f5cd84', '#4f2c12'],     // 12 canyons
    ['#5fe0c5', '#2aa08f', '#ffffff', '#ff8fb8', '#ffb3c7', '#ec6f95', '#ffffff', '#7ac8ff'],     // 13 polka dots
    ['#33456e', '#1d2a4a', '#58f0ff', '#ffffff', '#5b3340', '#351c28', '#ffb347', '#ffffff'],     // 14 machine world, hexagons
    ['#ffcf4a', '#ff8b3d', '#6a4bd8', '#ffffff', '#5fd6ff', '#2f8fe0', '#ff6fa8', '#ffffff'],     // 15 two halves and a belt
    ['#3aa35a', '#1f6b45', '#9be86e', '#f7a8d8', '#d95f9c', '#94316f', '#ffc2e2', '#fff2a8'],     // 16 forests in bloom
    ['#c7c9d9', '#8a8db0', '#f5f6ff', '#6b6f9c', '#7a86c4', '#4a5492', '#c4d0ff', '#2f3870'],     // 17 marble
    ['#ff9a3d', '#e0611f', '#ffd08a', '#a83c10', '#7cc7ff', '#3f8fe0', '#d6efff', '#2560a8'],     // 18 ribbed gourd
    ['#2f9bd0', '#1a5f98', '#d6f6ff', '#ffffff', '#7b5bd6', '#4a2f9e', '#e6dcff', '#ffffff']      // 19 great whirlpool
  ];
  // lit from the right; it is turned so that this side faces its sun. halo: the colour of the note's folder
  function planet(model, tint, halo) {
    var key = 'p' + model + '_' + tint + halo; if (art[key]) return art[key];
    var pal = WORLDS[model].slice(tint * 4, tint * 4 + 4), col = pal[0], dark = pal[1], light = pal[2], extra = pal[3];
    var z = 112, m = z / 2, rad = 44, c = canvas(z), x = c.getContext('2d'), rnd = dice(model * 613 + tint * 89 + 17), i, y, q, k, a, late = null;
    var blob = function (bx, by, br, f, sx) { x.fillStyle = f; x.beginPath(); x.ellipse(bx, by, br * (sx || 1), br, 0, 0, 6.2832); x.fill(); };
    var line = function (f, w, pts) { x.strokeStyle = f; x.lineWidth = w; x.lineJoin = x.lineCap = 'round'; x.beginPath(); pts.forEach(function (p, n) { if (n) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.stroke(); };
    var band = function (y0, h0, f, bend) { x.fillStyle = f; x.beginPath(); x.moveTo(0, y0); x.quadraticCurveTo(m, y0 + bend, z, y0); x.lineTo(z, y0 + h0); x.quadraticCurveTo(m, y0 + h0 + bend, 0, y0 + h0); x.fill(); };
    var crack = function (f, w, n) { for (var u = 0; u < n; u++) { var px = m + (rnd() - 0.5) * 70, py = m + (rnd() - 0.5) * 70, d = rnd() * 6.28, pts = [[px, py]]; for (var v = 0; v < 5; v++) { d += (rnd() - 0.5) * 1.5; px += Math.cos(d) * 12; py += Math.sin(d) * 12; pts.push([px, py]); } line(f, w, pts); } };
    q = x.createRadialGradient(m, m, rad * 0.9, m, m, m); q.addColorStop(0, rgba(halo, 0.5)); q.addColorStop(0.5, rgba(halo, 0.16)); q.addColorStop(1, rgba(halo, 0)); x.fillStyle = q; x.fillRect(0, 0, z, z);   // air
    x.save(); x.beginPath(); x.arc(m, m, rad, 0, 6.2832); x.clip(); x.fillStyle = col; x.fillRect(0, 0, z, z);
    if (model === 0) { band(14, 8, light, 7); band(27, 6, dark, 7); band(38, 11, light, 7); band(55, 9, dark, 7); band(69, 5, light, 7); band(79, 9, dark, 7); blob(66, 66, 8, extra, 1.7); blob(66, 66, 4.6, dark, 1.8); }
    else if (model === 1) { [[38, 34, 13], [50, 42, 11], [44, 54, 8], [76, 66, 12], [66, 76, 9], [84, 52, 6], [30, 78, 7]].forEach(function (b) { blob(b[0], b[1], b[2] + 2, dark); }); [[38, 34, 13], [50, 42, 11], [44, 54, 8], [76, 66, 12], [66, 76, 9], [84, 52, 6], [30, 78, 7]].forEach(function (b) { blob(b[0], b[1], b[2], light); }); x.globalAlpha = 0.9; [[30, 25, 40], [56, 48, 34], [38, 88, 38]].forEach(function (b) { line(extra, 5, [[b[0], b[1]], [b[0] + b[2] / 2, b[1] + 3], [b[0] + b[2], b[1] - 1]]); }); x.globalAlpha = 1; }
    else if (model === 2) { [[42, 40, 12], [72, 34, 7], [66, 66, 14], [36, 74, 8], [86, 58, 6], [52, 90, 7], [54, 22, 5]].forEach(function (b) { blob(b[0] + 1.5, b[1] + 1.5, b[2] + 1.5, light); blob(b[0], b[1], b[2], dark); blob(b[0] + b[2] * 0.2, b[1] + b[2] * 0.2, b[2] * 0.6, extra); }); }
    else if (model === 3) { for (i = 0; i < 9; i++) blob(rnd() * z, rnd() * z, 7 + rnd() * 9, dark); late = function () { rnd = dice(77); crack(light, 5.5, 7); rnd = dice(77); crack(extra, 2, 7); blob(44, 62, 7, light); blob(44, 62, 4, extra); }; }
    else if (model === 4) { band(-6, 32, light, 14); band(88, 40, light, -12); crack(dark, 3, 7); crack(extra, 1.4, 6); }
    else if (model === 5) { for (i = 0; i < 7; i++) { y = 16 + i * 13; x.fillStyle = i % 2 ? dark : light; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(30, y - 15, 46, y + 15, 66, y); x.bezierCurveTo(82, y - 11, 98, y + 8, z, y - 3); x.lineTo(z, y + 5); x.bezierCurveTo(98, y + 14, 82, y - 3, 66, y + 6); x.bezierCurveTo(46, y + 20, 30, y - 6, 0, y + 7); x.fill(); } blob(36, 82, 4, extra, 2); blob(76, 31, 3, extra, 2); }
    else if (model === 6) { for (i = 0; i < 6; i++) { x.fillStyle = i % 2 ? light : dark; x.beginPath(); x.moveTo(m, m); for (k = 0; k <= 20; k++) { a = i * 1.0472 + k * 0.12; x.lineTo(m + Math.cos(a) * k * 2.6, m + Math.sin(a) * k * 2.6); } for (k = 20; k >= 0; k--) { a = i * 1.0472 + 0.55 + k * 0.12; x.lineTo(m + Math.cos(a) * k * 2.6, m + Math.sin(a) * k * 2.6); } x.fill(); } blob(m, m, 6, extra); }
    else if (model === 7) { [[40, 38, 14], [70, 50, 17], [46, 74, 12], [78, 82, 9], [68, 24, 8], [26, 58, 7]].forEach(function (b) { blob(b[0], b[1], b[2], dark); blob(b[0] - 1, b[1] - 1.5, b[2] * 0.76, light); blob(b[0] + b[2] * 0.2, b[1] - b[2] * 0.3, b[2] * 0.2, '#ffffff'); }); }
    else if (model === 8) { k = [[56, 10], [92, 32], [100, 66], [72, 98], [34, 98], [12, 64], [20, 30]]; q = [[60, 38], [76, 60], [52, 74], [36, 52]]; for (i = 0; i < 7; i++) { y = q[Math.floor(i * 4 / 7)]; a = k[(i + 1) % 7]; x.fillStyle = [light, col, dark, dark, col, light, extra][i]; x.beginPath(); x.moveTo(k[i][0], k[i][1]); x.lineTo(a[0], a[1]); x.lineTo(y[0], y[1]); x.fill(); } x.fillStyle = light; x.beginPath(); q.forEach(function (p) { x.lineTo(p[0], p[1]); }); x.fill(); k.forEach(function (p, n) { var e = q[Math.floor(n * 4 / 7)]; line(extra, 1.4, [p, e]); }); line(extra, 1.6, q.concat([q[0]])); }
    else if (model === 9) { for (i = 0; i < 7; i++) blob(rnd() * z, rnd() * z, 8 + rnd() * 9, dark, 1.4); late = function () { rnd = dice(31); var hub = [[38, 44], [70, 36], [60, 70], [34, 78], [82, 64]]; line(extra, 1, hub); hub.forEach(function (h) { for (i = 0; i < 13; i++) { a = rnd() * 6.28; k = rnd() * rnd() * 15; blob(h[0] + Math.cos(a) * k, h[1] + Math.sin(a) * k, 1.3 + rnd() * 1.6, light); } blob(h[0], h[1], 4, extra); }); }; }
    else if (model === 10) { x.save(); x.translate(m, m); x.rotate(-0.7); x.translate(-m, -m); for (i = 0; i < 5; i++) band(12 + i * 19, 9, i === 2 ? extra : dark, 8); x.restore(); }
    else if (model === 11) { q = x.createRadialGradient(m, m, 0, m, m, rad); q.addColorStop(0, light); q.addColorStop(0.5, col); q.addColorStop(1, dark); x.fillStyle = q; x.fillRect(0, 0, z, z); late = function () { rnd = dice(9); for (i = 0; i < 90; i++) { k = rnd(); a = (i % 2) * 3.1416 + k * 5; blob(m + Math.cos(a) * k * 40 + (rnd() - 0.5) * 6, m + Math.sin(a) * k * 26 + (rnd() - 0.5) * 6, 0.7 + rnd() * 1.3, i % 3 ? light : extra); } blob(m, m, 5, extra, 1.5); }; }
    else if (model === 12) { for (i = 0; i < 6; i++) blob(rnd() * z, rnd() * z, 9 + rnd() * 9, light, 1.7); for (i = 0; i < 4; i++) { y = 26 + i * 20; k = [[4, y], [28, y + 7], [44, y - 5], [64, y + 6], [84, y - 3], [110, y + 5]]; line(dark, 7 - i, k); line(extra, 2.6, k); } }
    else if (model === 13) { for (i = 0; i < 6; i++) for (k = 0; k < 6; k++) blob(14 + i * 18 + (k % 2) * 9, 14 + k * 17, 5.6, (i + k) % 3 ? light : extra); band(50, 3, dark, 8); band(60, 3, dark, 8); }
    else if (model === 14) { for (i = -1; i < 7; i++) for (k = -1; k < 8; k++) { var hx = 8 + i * 19 + (k % 2 ? 9.5 : 0), hy = 8 + k * 16.4; x.fillStyle = rnd() < 0.35 ? dark : rnd() < 0.2 ? extra === light ? light : tone(col, 0.25) : col; x.strokeStyle = light; x.lineWidth = 1.2; x.beginPath(); for (a = 0; a < 6; a++) x.lineTo(hx + Math.sin(a * 1.0472) * 9.8, hy + Math.cos(a * 1.0472) * 9.8); x.closePath(); x.fill(); x.stroke(); } late = function () { [[46, 41], [65, 74], [84, 41]].forEach(function (p) { blob(p[0], p[1], 4.5, light); blob(p[0], p[1], 2, extra); }); line(light, 2, [[46, 41], [55.5, 57.5], [65, 74]]); }; }
    else if (model === 15) { x.fillStyle = dark; x.fillRect(0, m, z, m); band(47, 15, light, 9); band(51, 3, extra, 9); for (i = 0; i < 5; i++) blob(24 + i * 17, 62 + (i % 2), 2, extra); blob(44, 28, 8, dark, 1.5); blob(74, 88, 7, col, 1.6); }
    else if (model === 16) { for (i = 0; i < 26; i++) { y = [rnd() * z, rnd() * z, 6 + rnd() * 6]; blob(y[0], y[1] + 2, y[2], dark); blob(y[0], y[1], y[2] * 0.85, i % 3 ? col : light); } for (i = 0; i < 17; i++) blob(rnd() * z, rnd() * z, 2 + rnd() * 2.2, extra); }
    else if (model === 17) { for (i = 0; i < 9; i++) { y = i * 14 - 4; k = [[-4, y]]; for (a = 0; a < 8; a++) k.push([a * 17, y + Math.sin(a * 1.1 + i * 1.7) * 10 + a * 2]); line(i % 3 === 0 ? extra : i % 3 === 1 ? light : dark, 2 + (i % 4) * 2, k); } }
    else if (model === 18) { for (i = 0; i < 7; i++) { a = (i - 3) / 3.4; x.strokeStyle = i % 2 ? light : dark; x.lineWidth = i % 2 ? 4 : 6; x.beginPath(); x.ellipse(m, m, Math.abs(a) * rad, rad + 2, 0, a < 0 ? 1.5708 : -1.5708, a < 0 ? 4.7124 : 1.5708); x.stroke(); } blob(m, 13, 5, extra, 2.4); blob(m, 99, 5, extra, 2.4); }
    else { for (i = 9; i > 0; i--) { x.strokeStyle = i % 2 ? light : dark; x.lineWidth = i % 2 ? 2.6 : 4.4; x.beginPath(); x.ellipse(50 + i * 0.7, 58, i * 6, i * 4.3, -0.35, 0.3 * i, 0.3 * i + 5.1); x.stroke(); } blob(50, 58, 4.4, extra, 1.3); }
    x.globalAlpha = 1;                                  // cel shading: flat steps of shade, a clean highlight, an ink line
    [[0.66, 0.26], [0.30, 0.5]].forEach(function (k) { x.fillStyle = 'rgba(38,16,104,' + k[1] + ')'; x.beginPath(); x.arc(m, m, rad + 3, 0, 6.2832); x.arc(m + rad * k[0], m, rad * 1.12, 0, 6.2832, true); x.fill('evenodd'); });
    if (late) late();
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.ellipse(m + rad * 0.52, m - rad * 0.38, 9, 5, 0.9, 0, 6.2832); x.fill(); x.beginPath(); x.arc(m + rad * 0.72, m - rad * 0.08, 2.6, 0, 6.2832); x.fill();
    x.restore(); x.strokeStyle = '#1b1145'; x.lineWidth = 7; x.beginPath(); x.arc(m, m, rad, 0, 6.2832); x.stroke();
    x.strokeStyle = tone(halo, 0.3); x.lineWidth = 2; x.beginPath(); x.arc(m, m, rad + 4.5, -1.1, 1.1); x.stroke(); return art[key] = c;
  }
  function sun() {
    if (art.sun) return art.sun;
    var z = 128, m = 64, c = canvas(z), x = c.getContext('2d');
    [[62, '#ff8a4c'], [56, '#ffc23d'], [46, '#ffe36b'], [34, '#fff6c2'], [22, '#ffffff']].forEach(function (k) { x.fillStyle = k[1]; x.beginPath(); x.arc(m, m, k[0], 0, 6.2832); x.fill(); });
    return art.sun = c;
  }
  function corona(n) {   // two of these turn against each other, which makes the light shimmer
    var key = 'c' + n; if (art[key]) return art[key];
    var z = 256, m = 128, c = canvas(z), x = c.getContext('2d'), rnd = dice(n * 71 + 5), q, i;
    if (!n) { q = x.createRadialGradient(m, m, 0, m, m, m); q.addColorStop(0, 'rgba(255,220,140,.8)'); q.addColorStop(0.38, 'rgba(255,170,90,.5)'); q.addColorStop(0.39, 'rgba(255,130,120,.3)'); q.addColorStop(0.6, 'rgba(255,110,150,.2)'); q.addColorStop(0.61, 'rgba(255,110,170,.1)'); q.addColorStop(1, 'rgba(255,110,190,0)'); x.fillStyle = q; x.fillRect(0, 0, z, z); return art[key] = c; }
    x.translate(m, m); var rays = n === 1 ? 12 : 8; for (i = 0; i < rays; i++) { var a = i * 6.2832 / rays, l = (i % 2 ? 74 : 116) * (n === 1 ? 1 : 0.86), w = n === 1 ? 0.085 : 0.12; x.fillStyle = n === 1 ? 'rgba(255,226,140,.5)' : 'rgba(255,150,170,.34)'; x.beginPath(); x.moveTo(Math.cos(a - w) * 36, Math.sin(a - w) * 36); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.lineTo(Math.cos(a + w) * 36, Math.sin(a + w) * 36); x.fill(); }
    return art[key] = c;
  }
  function bodies() {   // the best linked notes are suns, the next ones planets; a note edited in the last day wears a ring
    if (!N) return;
    var by = [], i, suns; for (i = 0; i < N; i++) by.push(i);
    by.sort(function (a, b) { return D[b] - D[a]; }); BODY = {}; ORDER = []; var worlds = [], used = [], most, w;
    suns = by.slice(0, 6).filter(function (i) { return D[i] >= 12; });
    suns.forEach(function (i, n) { BODY[i] = { i: i, sun: 1, r: 6.5 + Math.min(Math.sqrt(D[i]), 16) * 0.5, seed: n }; });
    by.slice(suns.length, 90).forEach(function (i) { if (D[i] >= 5) BODY[i] = { i: i, r: 2.3 + Math.min(Math.sqrt(D[i]), 9) * 0.42 }; });
    for (i in NEW) if (+i < N) { i = +i; if (!BODY[i]) BODY[i] = { i: i, r: 2.7 + Math.min(Math.sqrt(D[i]), 6) * 0.3 }; BODY[i].ring = 1; }
    for (i in BODY) {
      var b = BODY[i], best = 1e18; b.tilt = (b.i * 37 % 100) / 100 - 0.75; ORDER.push(b); if (b.sun) continue;
      worlds.push(b); b.h = K ? K[b.i] : b.i * 151 % 256; b.r *= 1.08 + (b.h >> 3 & 7) * 0.07; b.moon = b.h % 5 === 2 && !b.ring;

      suns.forEach(function (q) { var a = P[q * 3] - P[b.i * 3], c = P[q * 3 + 1] - P[b.i * 3 + 1], d = P[q * 3 + 2] - P[b.i * 3 + 2], e = a * a + c * c + d * d; if (e < best) { best = e; b.lit = q; } });
    }
    prepare(); most = Math.ceil(worlds.length / WORLDS.length); worlds.sort(function (a, b) { return a.h - b.h || a.i - b.i; }).forEach(function (b) {
      w = b.h % WORLDS.length; while ((used[w] || 0) >= most) w = (w + 7) % WORLDS.length;
      used[w] = (used[w] || 0) + 1; b.pic = planet(w, used[w] % 2, PAL[G[b.i] % PAL.length]);
    });
  }
  function ring(x, y, r, tilt, front) {
    g.lineCap = 'butt';
    [[1.55, 0.20, 0.85], [1.86, 0.30, 0.6], [2.2, 0.16, 0.4]].forEach(function (q) {
      g.globalAlpha = q[2]; g.strokeStyle = q[0] === 1.86 ? '#fff0b8' : '#ff9ecb'; g.lineWidth = Math.max(0.7, r * q[1]);
      g.beginPath(); g.ellipse(x, y, r * q[0], r * q[0] * 0.3, tilt, front ? 0 : Math.PI, front ? Math.PI : 6.2832); g.stroke();
    });
  }
  var flare = null, lastBorn = -1e9;
  function sky(now, u, lens) {
    flare = null;
    ORDER.sort(function (a, b) { return S[a.i * 3 + 2] - S[b.i * 3 + 2]; });
    ORDER.forEach(function (b) {
      var k = S[b.i * 3 + 2], x = S[b.i * 3], y = S[b.i * 3 + 1]; if (!k || k > 30) return;
      var r = b.r * u * (k > 1 ? Math.pow(k, 0.8) : k), m = r * 5; if (x < -m || y < -m || x > W + m || y > H + m) return;
      var fade = lit && !lit[b.i] ? 1 - 0.4 * lens : 1;
      b.at = r;
      if (b.sun) {
        var hot = 0; pulses.forEach(function (p) { if (p.i === b.i && now > p.t) hot = Math.max(hot, 1 - (now - p.t) / LIFE); });   // it flares when an agent opens it
        var c = r * (3.1 + 0.18 * Math.sin(now / 1700 + b.seed) + hot * 1.3);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8 * fade; g.drawImage(corona(0), x - c, y - c, c * 2, c * 2);
        if (r > 5) for (m = 1; m < 3; m++) { g.save(); g.translate(x, y); g.rotate(now / (m === 1 ? 23000 : -31000) + b.seed); g.globalAlpha = 0.75 * fade; g.drawImage(corona(m), -c * 0.95, -c * 0.95, c * 1.9, c * 1.9); g.restore(); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; if (b.ring) ring(x, y, r, b.tilt, 0);
        g.globalAlpha = 1; g.drawImage(sun(), x - r, y - r, r * 2, r * 2); if (r > 9 && (!flare || r > flare.r) && x > 0 && x < W && y > 0 && y < H) flare = { x: x, y: y, r: r };
      } else {
        g.globalCompositeOperation = 'source-over'; if (b.ring) ring(x, y, r, b.tilt, 0);
        var z = r * 112 / 88, a = b.lit === undefined ? 0 : Math.atan2(S[b.lit * 3 + 1] - y, S[b.lit * 3] - x);
        g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = 0.55 + 0.45 * fade; g.drawImage(b.pic, -z, -z, z * 2, z * 2); g.restore();
        if (b.moon && r > 4) {
          var mt = now / (2600 + b.h * 12) + b.h, mx = x + Math.cos(mt) * r * 1.75, my = y + Math.sin(mt) * r * 0.55, mr = r * 0.24, back = Math.sin(mt) < 0;
          if (!back || Math.abs(mx - x) > r * 0.9) { g.globalAlpha = 1; g.fillStyle = '#1b1145'; g.beginPath(); g.arc(mx, my, mr * 1.3, 0, 6.2832); g.fill(); g.fillStyle = b.h & 1 ? '#ffe9b8' : '#cfe0ff'; g.beginPath(); g.arc(mx, my, mr, 0, 6.2832); g.fill(); }
        }
      }
      if (b.ring) ring(x, y, r, b.tilt, 1);
    });
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1;
    if (flare) [[0.45, 9, '#ffb0dc'], [0.8, 20, '#8fd8ff'], [1.25, 12, '#ffe08a'], [1.6, 30, '#c9a0ff'], [1.9, 14, '#8fffe0']].forEach(function (q) {
      var x = flare.x + (W / 2 - flare.x) * q[0], y = flare.y + (H / 2 - flare.y) * q[0], far = Math.min(1, (Math.abs(flare.x - W / 2) + Math.abs(flare.y - H / 2)) / 90), n;
      g.globalAlpha = 0.17 * far; g.fillStyle = q[2]; g.beginPath(); for (n = 0; n < 6; n++) g.lineTo(x + Math.cos(n * 1.0472 + 0.3) * q[1] * u, y + Math.sin(n * 1.0472 + 0.3) * q[1] * u); g.fill();
    });
    g.globalAlpha = 1;
  }
  // speed lines while the camera dashes to a note, twinkling stars, and a shooting star now and then
  function mood(now, u) {
    var v = Math.sqrt(vel[0] * vel[0] + vel[1] * vel[1] + vel[2] * vel[2]) / R + Math.abs(vel[3]) * 0.35, n, a, q = mode === 'agent' && !still ? Math.min(1, (v - 0.35) * 1.3) : 0, far = Math.sqrt(W * W + H * H) / 2;
    if (q > 0) {
      g.globalAlpha = 0.55 * q; g.fillStyle = '#fff'; g.beginPath();
      for (n = 0; n < 34; n++) { a = Math.random() * 6.2832; var l = far * (0.56 + Math.random() * 0.3), w = 0.004 + Math.random() * 0.011; g.moveTo(W / 2 + Math.cos(a) * l, H / 2 + Math.sin(a) * l); g.lineTo(W / 2 + Math.cos(a - w) * far * 1.1, H / 2 + Math.sin(a - w) * far * 1.1); g.lineTo(W / 2 + Math.cos(a + w) * far * 1.1, H / 2 + Math.sin(a + w) * far * 1.1); }
      g.fill();
    }
    g.fillStyle = '#fff';
    for (n = 0; n < 12; n++) { a = Math.sin(now / (900 + n * 130) + n * 2.1); if (a > 0.2) { g.globalAlpha = (a - 0.2) * 0.8; star(g, (n * 0.618 + 0.07) % 1 * W, (n * 0.377 + 0.05) % 0.62 * H, (3 + n % 4 * 1.7) * a * u, 0.9 * u); } }
    a = now % 11000; if (a < 900) { n = Math.floor(now / 11000) * 0.37 % 1; q = a / 900; var x = W * (0.25 + n * 0.7) - q * W * 0.3, y = H * 0.06 + n * H * 0.12 + q * H * 0.26, k = g.createLinearGradient(x, y, x + W * 0.13, y - H * 0.113); k.addColorStop(0, '#fff'); k.addColorStop(1, 'rgba(255,170,220,0)'); g.strokeStyle = k; g.lineWidth = 2.2 * u; g.globalAlpha = Math.sin(q * 3.14); g.beginPath(); g.moveTo(x, y); g.lineTo(x + W * 0.13, y - H * 0.113); g.stroke(); star(g, x, y, 8 * u, 2 * u); }
    g.globalAlpha = 1;
  }
  function sharp() { dpr = Math.min(win.devicePixelRatio || 1, quality > 2 ? 1 : quality > 1 ? 1.4 : 2); cv.width = W * dpr; cv.height = H * dpr; g.imageSmoothingQuality = 'high'; }
  function size() {
    W = root.clientWidth; H = root.clientHeight; if (!W || !H) return; cardW = 0; sharp(); BD = Math.min(win.devicePixelRatio || 1, 2); bg.width = W * BD; bg.height = H * BD;
    var f = Math.min(W, H) * 0.03;
    edges = [edge(0, 0, 0, f, 0, 0, W, f), edge(0, H, 0, H - f, 0, H - f, W, f), edge(0, 0, f, 0, 0, 0, f, H), edge(W, 0, W - f, 0, W - f, 0, f, H)];
    fit();
    // the painted sky is drawn once: twilight, a milky way, stars and cel clouds with a lit rim
    var x = bg.getContext('2d'), rnd = dice(23), q, i, n, m, more = Math.max(1, Math.min(5, W * H / 300000)); x.setTransform(BD, 0, 0, BD, 0, 0); x.clearRect(0, 0, W, H); q = x.createLinearGradient(0, 0, 0, H);
    [[0, '#09092f'], [0.15, '#0e0d3f'], [0.3, '#15114f'], [0.44, '#1f1560'], [0.56, '#301b70'], [0.67, '#48217f'], [0.77, '#66298a'], [0.86, '#8b3390'], [0.93, '#b04392'], [1, '#d45a90']].forEach(function (c) { q.addColorStop(c[0], c[1]); }); x.fillStyle = q; x.fillRect(0, 0, W, H);
    x.save(); x.translate(W * 0.6, H * 1.02); x.scale(1, Math.min(0.5, H / W)); q = x.createRadialGradient(0, 0, 0, 0, 0, W * 0.7); q.addColorStop(0, 'rgba(255,120,96,.42)'); q.addColorStop(0.4, 'rgba(255,76,140,.18)'); q.addColorStop(1, 'rgba(170,40,210,0)'); x.fillStyle = q; x.beginPath(); x.arc(0, 0, W * 0.7, 0, 6.2832); x.fill(); x.restore();
    x.save(); x.translate(W * 0.5, H * 0.36); x.rotate(-0.42); for (i = 0; i < 70; i++) { var bx = (rnd() - 0.5) * W * 1.4, by = (rnd() + rnd() - 1) * H * 0.2, br = H * (0.06 + rnd() * 0.16); q = x.createRadialGradient(bx, by, 0, bx, by, br); n = rnd(); q.addColorStop(0, n < 0.4 ? 'rgba(110,130,255,.10)' : n < 0.75 ? 'rgba(200,110,240,.09)' : 'rgba(110,230,255,.07)'); q.addColorStop(1, 'rgba(120,100,255,0)'); x.fillStyle = q; x.fillRect(bx - br, by - br, br * 2, br * 2); }
    for (i = 0; i < 260 * more; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.15 + rnd() * 0.5) + ')'; x.fillRect((rnd() - 0.5) * W * 1.4, (rnd() + rnd() + rnd() - 1.5) * H * 0.3, 1, 1); } x.restore();
    for (i = 0; i < 170 * more; i++) { x.fillStyle = 'rgba(255,240,255,' + (0.15 + rnd() * 0.55) + ')'; n = rnd() < 0.12 ? 2 : 1; x.fillRect(rnd() * W, rnd() * H * 0.85, n, n); }
    [['#7b3799', '#d873b4', 0.20, '#561f82'], ['#562a8c', '#ff9cc4', 0.13, '#371873'], ['#331970', '#cf80ea', 0.065, '#190d4a']].forEach(function (c) {   // far, middle, near
      var puffs = []; for (n = -0.04; n < 1.06; n += 0.05 + rnd() * 0.05) {     // heaps: wide at the foot, narrower towards the top
        var tall = H * c[2] * (0.3 + Math.pow(rnd(), 1.7) * 1.05), size = H * (0.045 + rnd() * 0.03), up = 0, t;
        while (up < tall) { t = up / tall; for (m = -1; m < 2; m++) puffs.push([W * n + m * size * (1.25 - t * 0.95) + (rnd() - 0.5) * size * 0.5, H - up - (m ? 0 : size * 0.35), size * (1.05 - t * 0.3) * (0.85 + rnd() * 0.3)]); up += size * 0.75; }
      }
      var cg = x.createLinearGradient(0, H * (1 - c[2] * 1.3), 0, H); cg.addColorStop(0, c[0]); cg.addColorStop(1, c[3]);
      [[c[1], 0], [cg, 2.2]].forEach(function (k) { x.fillStyle = k[0]; x.beginPath(); puffs.forEach(function (p) { x.moveTo(p[0] + p[2], p[1] + k[1]); x.arc(p[0], p[1] + k[1], p[2], 0, 6.2832); }); x.fill(); x.fillRect(0, H * (1 - c[2] * 0.12) + k[1], W, H); });
    });
  }
  function edge(x0, y0, x1, y1, x, y, w, h) { var q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); return [q, x, y, w, h]; }
  // the size and height at which the whole galaxy fits the screen, whichever way it is turned
  function fit() {
    if (!N) return;
    var xs = [], ys = [], sp = Math.sin(TILT), cp = Math.cos(TILT), step = Math.max(1, Math.floor(N / 600)), i, a;
    for (a = 0; a < 6; a++) for (i = 0; i < N; i += step) {
      var t = a * 1.0472, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], z1 = z * Math.cos(t) - x * Math.sin(t), k = 3.1 / Math.max(3.1 - (z1 * cp + y * sp) / R, 0.25);
      xs.push(Math.abs(x * Math.cos(t) + z * Math.sin(t)) * k); ys.push((z1 * sp - y * cp) * k);
    }
    var num = function (a, b) { return a - b; }; xs.sort(num); ys.sort(num);
    var top = ys[Math.floor(ys.length * 0.005)], low = ys[Math.floor(ys.length * 0.995)], wide = xs[Math.floor(xs.length * 0.995)];
    FIT = Math.min(W * 0.47 / (wide || 1), H * 0.9 / ((low - top) || 1)); MID = (top + low) / 2 * FIT;
  }
  // The notes and links changed, or arrived for the first time. Whatever is on the screen stays where it is.
  function graph(d) {
    if (!d || d.v === ver) return;
    var old = NAMES, was = {}, to = function (i) { return i >= 0 && was[old[i]] !== undefined ? was[old[i]] : -1; }, i, p = d.p, m = [0, 0, 0], r = [];
    N = d.names.length; NAMES = d.names; K = d.h; G = d.g; L = d.l; P = new Float32Array(N * 3); D = new Uint32Array(N); S = new Float32Array(N * 3);
    for (i = 0; i < N; i++) { was[NAMES[i]] = i; m[0] += p[i * 3] / N; m[1] += p[i * 3 + 1] / N; m[2] += p[i * 3 + 2] / N; }
    for (i = 0; i < N; i++) { var a = P[i * 3] = p[i * 3] - m[0], b = P[i * 3 + 1] = p[i * 3 + 1] - m[1], c = P[i * 3 + 2] = p[i * 3 + 2] - m[2]; r.push(Math.sqrt(a * a + b * b + c * c)); }
    r.sort(function (a, b) { return a - b; }); R = r[Math.floor(N * 0.97)] || 1;   // a few far notes do not shrink the rest
    for (i = 0; i < L.length; i++) D[L[i]]++;
    if (!ver) active = performance.now();                // first a look at the whole galaxy, then Wander
    if (ver) {
      pulses.forEach(function (q) { q.i = to(q.i); q.from = to(q.from); }); pulses = pulses.filter(function (q) { q.to = q.i < 0 ? [] : near(q.i); return q.i >= 0; });
      visits.forEach(function (q) { q.i = to(q.i); }); visits = visits.filter(function (q) { return q.i >= 0; });
      for (i in lastOf) { lastOf[i] = to(lastOf[i]); if (lastOf[i] < 0) delete lastOf[i]; }
      been = been.map(to).filter(function (q) { return q >= 0; }); goal = to(goal);
      if (stop) { stop.i = to(stop.i); stop.names = []; if (stop.i < 0) { stop = null; lit = LIT = null; idle(performance.now()); } else light(stop.i); }
    }
    hover = -1; NEW = {}; ver = d.v; fit(); fresh(); say(N ? '' : 'This vault has no notes yet. Each one you write becomes a star.'); wake();
  }
  function say(text) { msg.textContent = text; msg.style.display = text ? '' : 'none'; }
  // what does not change from frame to frame: each note's picture and size, grouped by picture so they can be drawn in one go
  var SPR = [], SIZE = null, PLAIN = null, LIT = null;
  function prepare() {
    var by = {}, i, c, n = 0; SIZE = new Float32Array(N); PLAIN = new Uint16Array(N); SPR = [];
    for (i = 0; i < N; i++) { SIZE[i] = 3.4 + Math.min(Math.sqrt(D[i]), 9) * 1.5; if (BODY && BODY[i]) continue; c = G[i] % PAL.length; (by[c] = by[c] || []).push(i); }
    for (c in by) { SPR.push({ pic: twinkle(PAL[c]), from: n, to: n + by[c].length }); PLAIN.set(by[c], n); n += by[c].length; }
  }
  function fresh() { if (tour && tour.v === ver) (tour.n || []).forEach(function (i) { NEW[i] = 1; }); bodies(); }
  function setTour(t) { tour = t; NEW = {}; fresh(); wake(); }
  // something was opened, edited or created: [who, r | w | c, note]
  function activity(list) {
    if (!ver || !seen || !W) return;
    var now = performance.now();
    list.slice(-8).forEach(function (e, n) {
      var i = NAMES.indexOf(e[2]), t = now + Math.min(n * 260, 2000), prev = lastOf[e[0]], a = agent(e[0]); if (i < 0) return;
      pulses.push({ i: i, to: near(i), from: prev !== undefined && prev !== i ? prev : -1, c: a[1], op: e[1], t: t });
      lastOf[e[0]] = i; if (opt.follow && !still) visits.push({ i: i, t: t }); if (e[1] !== 'r' && !NEW[i]) { NEW[i] = 1; bodies(); }
      win.setTimeout(function () { if (!dead) caption(a, e[0] === 'human' && e[1] === 'r' ? 'opened' : e[1], label(e[2])); }, t - now);
    });
    pulses = pulses.slice(-24); wake();
  }
  function caption(a, op, name) {
    var key = a[0] + op + name, last = cap.lastChild, el;
    if (last && last.k === key) { win.clearTimeout(last.t); last.style.opacity = 1; el = last; }   // the same note again: keep one line
    else {
      el = doc.createElement('div'); el.className = 'c'; el.k = key;
      ['i', 'b', 'span', 'em'].forEach(function (t) { el.appendChild(doc.createElement(t)); });
      el.children[0].style.background = a[1]; el.children[1].textContent = a[0]; el.children[1].style.color = a[1];
      el.children[2].textContent = OPS[op] || op; el.children[3].textContent = name; cap.appendChild(el);
      while (cap.children.length > 3) { win.clearTimeout(cap.firstChild.t); cap.removeChild(cap.firstChild); }
    }
    el.t = win.setTimeout(function () { el.style.opacity = 0; el.t = win.setTimeout(function () { if (el.parentNode) cap.removeChild(el); }, 700); }, LIFE);
  }

  var raised = -1e9, calmSince = 0, patience = 30000;
  var lastT = 0, slow = 0, busyRun = false, timer = 0, raf = 0;
  function draw(stamp) {
    raf = 0; if (dead || !seen || !W || !ver) return;
    var now = win === window ? stamp : performance.now();   // another window keeps its own clock
    var gapT = now - lastT, dt = Math.min(gapT, 100), t0 = performance.now(); lastT = now;
    if (now - touched > 2500 && hover < 0) yaw += dt * (0.00006 + 0.00007 * cam[5]);
    if (now - touched > 30000) { zoom += (1 - zoom) * dt * 0.0015; zooming = zoom; pitch += (TILT - pitch) * dt * 0.0015; }
    var sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pitch - cam[6]), cp = Math.cos(pitch - cam[6]);
    if (Math.abs(zooming - zoom) > 0.002) zoom += (zooming - zoom) * Math.min(1, dt / 70); else zoom = zooming;     // the wheel zooms softly
    camera(now, dt);
    var eye = cam[3], unit = FIT * zoom, my0 = H / 2 - MID * zoom * cam[4], lens = Math.max(0, Math.min(1, cam[5])), i, j;
    for (i = 0; i < N; i++) {
      var x = P[i * 3] - cam[0], y = P[i * 3 + 1] - cam[1], z = P[i * 3 + 2] - cam[2], x1 = x * cyw + z * sy, z1 = z * cyw - x * sy, y1 = y * cp - z1 * sp, z2 = z1 * cp + y * sp;
      var deep = eye - z2 / R, k = 3.1 / Math.max(deep, 0.05);
      S[i * 3] = W / 2 + x1 * unit * k; S[i * 3 + 1] = my0 - y1 * unit * k; S[i * 3 + 2] = deep < 0.08 ? 0 : k;   // 0: behind the camera
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (L && quality < 3 && ver) {   // the links: each drawn solid by itself (one shape made of thousands is very slow to paint), then all faded together
      g.strokeStyle = 'rgb(196,176,255)'; g.lineWidth = 0.7;
      for (i = 0; i < L.length; i += 2 * quality) {
        j = L[i] * 3; var q = L[i + 1] * 3; if (!S[j + 2] || !S[q + 2]) continue;
        var ax = S[j], ay = S[j + 1], ex = S[q], ey = S[q + 1]; if ((ax < -2 && ex < -2) || (ay < -2 && ey < -2) || (ax > W + 2 && ex > W + 2) || (ay > H + 2 && ey > H + 2)) continue;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
      }
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,' + (opt.links / 100 * (1 - 0.25 * lens)).toFixed(3) + ')'; g.fillRect(0, 0, W, H);
    }
    g.globalCompositeOperation = 'lighter';
    var u = Math.max(0.75, Math.min(W, H) / 420) * Math.sqrt(zoom);
    var crowd = N > 2000 ? Math.pow(2000 / N, 0.62) : 1;       // a very big vault: smaller, softer stars, until you are close
    for (var f = 0; f < SPR.length; f++) for (var pic = SPR[f].pic, n = SPR[f].from, end = SPR[f].to; n < end; n++) {
      i = PLAIN[n]; j = i * 3; var kk = S[j + 2]; if (!kk) continue;
      var s = SIZE[i] * (kk > 1 ? Math.sqrt(kk) : kk) * u, room = crowd + (1 - crowd) * Math.max(0, Math.min(1, (kk - 1.2) / 3)), px = S[j], py = S[j + 1];
      if (px < -s || py < -s || px > W + s || py > H + s) continue;
      g.globalAlpha = Math.min(1, 0.45 + (kk - 0.75) * 0.9) * (kk > 9 ? Math.max(0, 1 - (kk - 9) / 28) : 1) * (LIT && !LIT[i] ? 1 - 0.45 * lens : 1) * room;
      s *= Math.max(room, 0.55);
      s *= 1.35; g.drawImage(pic, px - s / 2, py - s / 2, s, s);
    }
    g.globalAlpha = 1;
    if (BODY) sky(now, u, lens);
    if (lens > 0.02 && lit) spot(lens, u);
    var show = lit && stop && stop.i === goal && way0(now) ? lens : 0; if (Math.abs(show - shownCard) > 0.02 || (!show && shownCard)) { shownCard = show; cardEl.style.opacity = show.toFixed(2); }
    mood(now, u);
    pulses = pulses.filter(function (p) { return now - p.t < LIFE; });
    for (i = 0; i < pulses.length; i++) pulse(pulses[i], now, u);
    if (mouse && now - touched > 60) point(now);
    if (hover >= 0) mark(u);
    // fade out at the edges instead of a hard cut
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
    for (i = 0; i < edges.length; i++) { g.fillStyle = edges[i][0]; g.fillRect(edges[i][1], edges[i][2], edges[i][3], edges[i][4]); }
    g.globalCompositeOperation = 'source-over';
    // an old phone: draw less when a frame takes too long
    var cost = performance.now() - t0; if (busyRun && gapT > 55 && gapT < 1000) cost = Math.max(cost, gapT);
    cost = Math.min(cost, 120);                          // one hiccup says nothing about the phone
    slow = slow * 0.93 + cost * 0.07;
    if (slow > 30 && quality < 3) { if (now - raised < 600000) patience = Math.min(patience * 2, 1800000); quality++; slow = 12; calmSince = now; sharp(); }
    else if (slow > 10) calmSince = now;
    else if (quality > 1 && now - calmSince > patience) { quality--; raised = calmSince = now; sharp(); }      // it keeps up: back to full quality
    wake();
  }
  // The camera. An agent's note: glide to it, zoom in a bit, then on to the next one. Nothing going on: wander from note
  // to linked note, with a look at the whole galaxy now and then. A touch on the screen always comes first.
  function glide(k, to, time, dt) {   // a spring without overshoot: starts and stops softly
    var o = 2 / time, x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = cam[k] - to, t = (vel[k] + o * d) * dt;
    vel[k] = (vel[k] - o * t) * e; cam[k] = to + (d + t) * e;
  }
  function near(i) { var a = [], m; for (m = 0; m < L.length; m += 2) { if (L[m] === i) a.push(L[m + 1]); else if (L[m + 1] === i) a.push(L[m]); } return a; }
  function anyNote() {   // as Mindscape picks: of 64 random notes, the best linked one, with some luck
    var best = -1, top = -1, i;
    for (i = 0; i < 64; i++) { var q = Math.floor(Math.random() * N), w = (D[q] + 1) * (0.5 + Math.random()); if (been.indexOf(q) < 0 && w > top) { top = w; best = q; } }
    been.push(best); been = been.slice(-40); return best;
  }
  var KINDS = ['r', 'm', 'h', 'f'];
  function ago(t) { var m = Math.max(1, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : m < 86400 ? Math.round(m / 1440) + ' days ago' : Math.round(m / 43800) + ' months ago'; }
  function nextStop() {   // recent, most touched, hub, forgotten, and round again with other notes
    for (var i = 0; tour && tour.v === ver && i < 40; i++) {
      var k = KINDS[turn++ % 4], list = tour.s[k] || [];
      if (!list.length) continue;
      if (at[k] === undefined) at[k] = 0;
      var e = list[at[k]++ % list.length]; if (!(e[0] < N) || been.indexOf(e[0]) >= 0) continue;   // not one it has just shown
      been.push(e[0]);
      stop = { i: e[0], name: e[1], names: e[3] || [], text: k === 'r' ? 'Recent · changed ' + ago(e[2]) : k === 'm' ? 'Most touched · ' + e[2] + (e[2] === 1 ? ' time' : ' times') : k === 'h' ? 'Hub · ' + e[2] + ' links' : 'Forgotten · changed ' + ago(e[2]) };
      return e[0];
    }
    var q = anyNote(); stop = { i: q, name: '', names: [], text: '' }; return q;
  }
  function way0(now) { return (mode === 'wander' || mode === 'look') && now - since > 700; }
  function light(i) { lit = {}; LIT = new Uint8Array(N); lit[i] = LIT[i] = 1; near(i).forEach(function (j) { lit[j] = LIT[j] = 1; }); }
  function idle(now) { mode = ''; goal = -1; since = now; active = now; }
  function camera(now, dt) {
    if (mode === 'wander' && (hover >= 0 || now - nudged < 1500)) since += dt;      // it waits while you point at something
    if (mode === 'look') { visits = []; if (now - Math.max(since, touched) > 60000) idle(now); else asked = false; }
    if (now - touched < 8000) { visits = []; if (mode === 'wander') idle(now); }
    while (visits.length > 5) visits.shift();          // a burst: skip ahead, do not lag behind
    if (visits.length && now >= visits[0].t && (mode !== 'agent' || now - since > 1100)) { goal = visits.shift().i; mode = 'agent'; since = now; }
    else if (mode === 'agent' && !visits.length && now - since > 6000) idle(now);
    else if (WANDER && N && mode !== 'agent' && mode !== 'look' && (mode === 'wander' || asked || (now - active > opt.wanderAfter * 1000 && now - touched > Math.max(8000, opt.wanderAfter * 1000)))) {
      var first = mode !== 'wander';
      if (first) { mode = 'wander'; beat = -1; asked = false; }
      if (first || now - since > (beat % 7 === 6 ? 7000 : beat % 7 > 3 ? 2300 : 8500)) {
        beat++; since = now;                           // four notes, a flight past three more, then the whole galaxy
        if (beat % 7 === 6) goal = -1; else if (beat % 7 > 3) goal = anyNote(); else { goal = nextStop(); light(goal); card(); }
      }
    }
    var on = goal >= 0 && goal < N, fly = mode === 'wander' && beat % 7 > 3, x = on ? P[goal * 3] : 0, y = on ? P[goal * 3 + 1] : 0, z = on ? P[goal * 3 + 2] : 0;
    var way = Math.sqrt((x - cam[0]) * (x - cam[0]) + (y - cam[1]) * (y - cam[1]) + (z - cam[2]) * (z - cam[2])) / R, time = mode === 'agent' ? 0.55 : fly ? 1.3 : 1.05, s = dt / 1000;
    glide(0, x, time, s); glide(1, y, time, s); glide(2, z, time, s);
    // up close at the note; a little further out while it is still far, so the way there can be seen
    glide(3, !on ? 3.1 : mode === 'agent' ? 0.8 + Math.min(way * 0.6, 0.7) : fly ? 0.75 : 0.55 + Math.min(way * 0.8, 1), time * 0.8, s);
    glide(4, on ? 0 : 1, time, s); glide(5, (mode === 'wander' || mode === 'look') && on && !fly ? 1 : 0, 0.7, s); glide(6, fly ? 0.38 : 0, 1.4, s);
    moving = Math.abs(vel[0]) + Math.abs(vel[1]) + Math.abs(vel[2]) > R * 0.01 || Math.abs(vel[3]) > 0.01 || cam[5] > 0.05;
    var el = btnEl; if (el.on !== WANDER) { el.on = WANDER; el.className = 'ag-btn' + (WANDER ? ' is-on' : ''); el.textContent = WANDER ? '❚❚ Wander' : '▶ Wander'; }
  }
  var turn = 0, beat = -1, asked = false, shownCard = 0;
  var cardW = 0, cardAt = '';
  function card() { cardW = 0; cardEl.children[0].textContent = stop.name; cardEl.children[1].textContent = stop.text; }
  // the note Wander stopped at: its links, its neighbours' names and its own name beside it
  function spot(lens, u) {
    if (!stop) return;
    var i = stop.i, x = S[i * 3], y = S[i * 3 + 1], c = PAL[G[i] % PAL.length], j, m = 0;
    if (S[i * 3 + 2]) {
      g.strokeStyle = c; g.lineWidth = 1.1 * u; g.globalAlpha = 0.4 * lens; g.beginPath();
      for (j in lit) { if (+j !== i) { var dx = S[j * 3] - x, dy = S[j * 3 + 1] - y, dl = Math.sqrt(dx * dx + dy * dy) || 1, r0 = BODY && BODY[i] && BODY[i].at || 0; if (dl <= r0) continue; g.moveTo(x + dx / dl * r0, y + dy / dl * r0); g.lineTo(S[j * 3], S[j * 3 + 1]); if (++m > 60) break; } }
      g.stroke();
      var s = 34 * u, bd = BODY && BODY[i]; if (!bd) { g.globalAlpha = 0.85 * lens; g.drawImage(sprite(c, 1), x - s, y - s, s * 2, s * 2); }
      else if (!bd.sun) { g.globalAlpha = 0.8 * lens; g.strokeStyle = '#dfe8ff'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, bd.at * (bd.ring ? 2.6 : 1.7), 0, 6.2832); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; g.font = '600 13px Roboto, Inter, system-ui, sans-serif'; g.fillStyle = '#dcd6ff'; g.globalAlpha = 0.85 * lens;
      stop.names.forEach(function (n) { var a = n[0] * 3; if (S[a + 2] && (Math.abs(S[a] - x) > 40 || Math.abs(S[a + 1] - y) > 34)) g.fillText(n[1], S[a] + 9 + (BODY && BODY[n[0]] ? (BODY[n[0]].at || 0) * (BODY[n[0]].ring ? 2.5 : 1.1) : 0), S[a + 1] + 4); });
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1;
    }
    var left = x > W * 0.62, off = Math.max(26, BODY && BODY[i] ? BODY[i].at * (BODY[i].sun ? 1.5 : BODY[i].ring ? 2.6 : 1.7) + 10 : 0);
    var cw = cardW || (cardW = cardEl.offsetWidth), cx = left ? x - off - cw : x + off, cy = y - 20;
    if (cx < 6 || cx + cw > W - 6) { cx = Math.max(6, Math.min(W - 6 - cw, x - cw / 2)); cy = y + off; }   // no room beside the note: under it
    var put = 'translate(' + Math.round(cx) + 'px,' + Math.round(Math.max(6, Math.min(H - 60, cy))) + 'px)'; if (put !== cardAt) cardEl.style.transform = cardAt = put;
  }
  function pulse(p, now, u) {
    var a = now - p.t, x = S[p.i * 3], y = S[p.i * 3 + 1], k = Math.min(S[p.i * 3 + 2], 1.5), arrive = p.op === 'c' ? 1150 : p.from >= 0 ? TRAVEL : 0, m, e;
    if (a < 0 || !k) return;
    if (p.from >= 0 && a < TRAVEL * 2.4) {            // a comet from the agent's last note
      var fx = S[p.from * 3], fy = S[p.from * 3 + 1], mx = (fx + x) / 2 - (y - fy) * 0.18, my = (fy + y) / 2 + (x - fx) * 0.18;
      e = Math.min(a / TRAVEL, 1); e = e * e * (3 - 2 * e);
      var on = a < TRAVEL ? 1 : 1 - (a - TRAVEL) / (TRAVEL * 1.4), back = Math.min(0.62, 0.62 * on), px, py; g.lineCap = 'butt'; g.strokeStyle = p.c;
      for (m = 0; m <= 18; m++) {                       // the tail: thin and faint far behind, bright and wide at the head
        var q = Math.max(0, e - back * (1 - m / 18)), w = 1 - q, bx = w * w * fx + 2 * w * q * mx + q * q * x, by = w * w * fy + 2 * w * q * my + q * q * y;
        if (m) { g.globalAlpha = 0.75 * on * m * m / 324; g.lineWidth = (0.6 + 5.2 * m / 18) * u; g.beginPath(); g.moveTo(px, py); g.lineTo(bx, by); g.stroke(); }
        px = bx; py = by;
      }
      if (a < TRAVEL) { g.globalAlpha = 1; g.drawImage(sprite(p.c, 1), px - 17 * u, py - 17 * u, 34 * u, 34 * u); g.drawImage(sprite('#ffffff', 1), px - 8 * u, py - 8 * u, 16 * u, 16 * u); }
    }
    a -= arrive; if (a < 0) return;
    var life = Math.max(0, 1 - a / (LIFE - arrive));
    g.strokeStyle = p.c; g.lineWidth = 0.9 * u; g.globalAlpha = LINKGLOW * life; g.beginPath();   // its links glow faintly
    for (m = 0; m < p.to.length; m++) { g.moveTo(x, y); g.lineTo(S[p.to[m] * 3], S[p.to[m] * 3 + 1]); }
    g.stroke();
    var s = (46 + 14 * Math.sin(a / 260)) * u * k * (0.55 + 0.45 * life);
    g.globalAlpha = Math.min(1, life * 1.4); g.drawImage(sprite(p.c, 1), x - s, y - s, s * 2, s * 2);
    if (p.op === 'c') {                                // a new note is born: a supernova
      var f = Math.min(a / 160, 1) * Math.max(0, 1 - a / 1500), n;
      if (a < 1100) {
        f = Math.max(0, 1 - a / 1100); e = 1 - Math.pow(1 - Math.min(a / 260, 1), 3); g.globalCompositeOperation = 'source-over';
        [['#1b1145', 1.1], ['#ff6fb5', 1], ['#ffd84d', 0.78], ['#ffffff', 0.5]].forEach(function (c) { g.globalAlpha = Math.min(1, f * 2); g.fillStyle = c[0]; g.beginPath(); for (n = 0; n < 28; n++) { s = (n % 2 ? 34 : 66 + n * 37 % 30) * c[1] * e * u; g.lineTo(x + Math.cos(n * 0.2244 + 0.1) * s, y + Math.sin(n * 0.2244 + 0.1) * s); } g.closePath(); g.fill(); });
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * f; g.fillStyle = '#fff'; g.beginPath(); for (n = 0; n < 40; n++) { s = n * 2.399; var l0 = (120 + n * 29 % 50) * u; g.moveTo(x + Math.cos(s) * l0, y + Math.sin(s) * l0); g.lineTo(x + Math.cos(s - 0.012) * W, y + Math.sin(s - 0.012) * W); g.lineTo(x + Math.cos(s + 0.012) * W, y + Math.sin(s + 0.012) * W); } g.fill();
        f = 0;
      }
      if (f > 0) { s = (60 + a * 0.12) * u; g.globalAlpha = f; g.drawImage(sprite('#cfe4ff', 1), x - s, y - s, s * 2, s * 2); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 1.6 * u; s *= 1.25; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s * 0.7); g.lineTo(x, y + s * 0.7); g.stroke(); }
      for (m = 0; m < 2; m++) { r = (a - m * 240) / 2600; if (r > 0 && r < 1) { e = 1 - (1 - r) * (1 - r); g.globalAlpha = (1 - r) * (m ? 0.4 : 0.9); g.strokeStyle = m ? '#ff9d5c' : '#a9d0ff'; g.lineWidth = (7 * (1 - r) + 0.8) * u; g.beginPath(); g.arc(x, y, (6 + e * 135) * u, 0, 6.2832); g.stroke(); } }
      for (n = 0; n < 26; n++) { r = a / (2600 + n * 97 % 1900); if (r < 1) { e = (1 - (1 - r) * (1 - r)) * (45 + n * 53 % 90) * u; var ang = n * 2.399; g.globalAlpha = (1 - r) * 0.95; s = (5 - 3 * r) * u; g.drawImage(sprite(n % 3 ? '#ffb978' : '#9cc8ff'), x + Math.cos(ang) * e - s, y + Math.sin(ang) * e - s, s * 2, s * 2); } }
      return;
    }
    var rings = p.op === 'r' ? 1 : 3;                  // one ring for a read, three for an edit
    for (m = 0; m < rings; m++) { var r = (a - m * 260) / 1300; if (r > 0 && r < 1) { g.globalAlpha = 1 - r; g.lineWidth = 2.2 * u; g.beginPath(); g.arc(x, y, (8 + r * 62) * u, 0, 6.2832); g.stroke(); } }
  }
  function wake() {
    if (raf || dead || !seen || !W || !ver) return;
    var now = performance.now(), busy = pulses.length || (moving && mode === 'agent') || now - touched < 2500;
    busyRun = !!busy;
    if (busy || moving || zooming !== zoom) { win.clearTimeout(timer); timer = 0; raf = win.requestAnimationFrame(draw); }
    else if (!timer) timer = win.setTimeout(function () { timer = 0; if (!raf && !dead) raf = win.requestAnimationFrame(draw); }, 26);   // calm: about 30 frames a second
  }

  // ---- mouse, trackpad and touch
  var pts = {}, gap = 0, tap = 0, press = null, zooming = 1;
  function ids() { return Object.keys(pts); }
  function dist() { var k = ids(), a = pts[k[0]], b = pts[k[1]]; return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)) || 1; }
  function spotOf(e) { var b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  function noteAt(x, y, room) {       // the note under the pointer: the nearest one, planets and suns by their size
    var best = -1, near0 = 1e9, u = Math.max(0.75, Math.min(W, H) / 420) * Math.sqrt(zoom);
    for (var i = 0; i < N; i++) {
      var k = S[i * 3 + 2]; if (!k) continue;
      var dx = S[i * 3] - x, dy = S[i * 3 + 1] - y, b = BODY && BODY[i], r = b ? b.at || 0 : Math.min(SIZE[i] * (k > 1 ? Math.sqrt(k) : k) * u * 0.4, 14), d = Math.sqrt(dx * dx + dy * dy);
      if (d > r + room) continue;
      d = d / (r + room) - (b ? 0.15 : 0); if (d < near0) { near0 = d; best = i; }
    }
    return best;
  }
  function point(now) {               // the galaxy also moves under a resting pointer
    var i = mouse && !press ? noteAt(mouse.x, mouse.y, 7) : -1;
    if (i !== hover) {
      hover = i; cv.style.cursor = i >= 0 ? 'pointer' : 'grab';
      if (i >= 0) { tip.textContent = ''; var b = doc.createElement('b'), s = doc.createElement('span'); b.textContent = label(NAMES[i]); s.textContent = (D[i] === 1 ? '1 link' : D[i] + ' links') + (NAMES[i].indexOf('/') > 0 ? ' · ' + NAMES[i].split('/')[0] : ''); tip.appendChild(b); tip.appendChild(s); }
      tip.classList.toggle('is-on', i >= 0);
    }
    if (i < 0) return;
    var w = tip.offsetWidth, h = tip.offsetHeight, x = S[i * 3] + 18, y = S[i * 3 + 1] - h - 12;
    if (x + w > W - 8) x = S[i * 3] - w - 18; if (y < 8) y = S[i * 3 + 1] + 18;
    tip.style.transform = 'translate(' + Math.round(Math.max(8, x)) + 'px,' + Math.round(y) + 'px)';
  }
  function mark(u) {                  // the note under the pointer: a ring, and its links
    var i = hover, x = S[i * 3], y = S[i * 3 + 1], b = BODY && BODY[i], r = Math.max(9, b ? (b.at || 0) * (b.ring ? 2.5 : 1.45) : 11), m, a;
    if (!S[i * 3 + 2]) return;
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = PAL[G[i] % PAL.length]; g.lineWidth = 1.2; g.globalAlpha = 0.6; g.beginPath();
    for (m = 0; m < L.length; m += 2) { a = L[m] === i ? L[m + 1] : L[m + 1] === i ? L[m] : -1; if (a >= 0 && S[a * 3 + 2]) { var dx = S[a * 3] - x, dy = S[a * 3 + 1] - y, d = Math.sqrt(dx * dx + dy * dy); if (d > r) { g.moveTo(x + dx / d * r, y + dy / d * r); g.lineTo(S[a * 3], S[a * 3 + 1]); } } }
    g.stroke(); g.globalAlpha = 1; g.strokeStyle = '#1b1145'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.stroke(); g.strokeStyle = '#ffe6a8'; g.lineWidth = 2.2; g.stroke();
  }
  function whole() { zoom = zooming = 1; pitch = TILT; goal = -1; idle(performance.now()); asked = false; touched = -1e9; wake(); }
  function look(i) {                  // fly to one note and stay there
    if (i < 0) return; var now = performance.now();
    stop = { i: i, name: label(NAMES[i]), text: D[i] === 1 ? '1 link' : D[i] + ' links', names: near(i).sort(function (a, b) { return D[b] - D[a]; }).slice(0, 7).map(function (j) { return [j, label(NAMES[j]).slice(0, 34)]; }) };
    light(i); card(); mode = 'look'; goal = i; since = now; active = now; touched = -1e9; zoom = zooming = 1; hover = -1; tip.classList.remove('is-on'); wake();
  }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    pts[e.pointerId] = spotOf(e); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is gone already */ }
    if (e.pointerType !== 'mouse') { mouse = pts[e.pointerId]; point(); }
    press = ids().length === 1 ? { x: pts[e.pointerId].x, y: pts[e.pointerId].y, i: noteAt(pts[e.pointerId].x, pts[e.pointerId].y, e.pointerType === 'mouse' ? 7 : 16), far: false } : null;
    gap = ids().length === 2 ? dist() : 0; wake();
  });
  cv.addEventListener('pointermove', function (e) {
    var q = spotOf(e), p = pts[e.pointerId]; if (e.pointerType === 'mouse') { mouse = q; nudged = performance.now(); }
    if (!p) { if (raf || timer) return; wake(); return; }
    var dx = q.x - p.x, dy = q.y - p.y, n = ids().length; p.x = q.x; p.y = q.y;
    if (press && !press.far) { if (Math.abs(q.x - press.x) + Math.abs(q.y - press.y) < 6) return; press.far = true; hover = -1; tip.classList.remove('is-on'); cv.style.cursor = 'grabbing'; }
    if (mode === 'wander') idle(performance.now());
    touched = performance.now();
    if (n === 1) { yaw += dx * 0.006; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.005)); }
    else if (n === 2) { var d = dist(); if (gap) zoom = zooming = Math.max(0.5, Math.min(8, zoom * d / gap)); gap = d; }
    wake();
  });
  function lift(e, open) {
    if (!pts[e.pointerId]) return; delete pts[e.pointerId]; gap = 0; var p = press; press = null; cv.style.cursor = 'grab';
    if (e.pointerType !== 'mouse') { mouse = null; hover = -1; tip.classList.remove('is-on'); }
    if (!open || !p || p.far) return;
    if (p.i >= 0) { on.open(NAMES[p.i], e); return; }
    var now = performance.now(); if (now - tap < 350) whole(); tap = now;    // twice on empty sky: the whole galaxy again
  }
  cv.addEventListener('pointerup', function (e) { lift(e, true); });
  cv.addEventListener('pointercancel', function (e) { lift(e, false); });
  cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !press) { mouse = null; hover = -1; tip.classList.remove('is-on'); } });
  cv.addEventListener('auxclick', function (e) { if (e.button === 1) { var q = spotOf(e), i = noteAt(q.x, q.y, 7); if (i >= 0) on.open(NAMES[i], e); } });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); var q = spotOf(e), i = noteAt(q.x, q.y, 7); if (i >= 0) on.menu(NAMES[i], e, function () { look(i); }); });
  cv.addEventListener('wheel', function (e) {
    e.preventDefault(); if (mode === 'wander') idle(performance.now());
    zooming = Math.max(0.5, Math.min(8, zooming * Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? 0.012 : 0.0022)))); touched = performance.now(); wake();
  }, { passive: false });
  btnEl.addEventListener('click', function () { api.wander(!WANDER); });

  var waiting = 0, watch = new win.ResizeObserver(function () {
    seen = root.clientWidth > 0 && root.clientHeight > 0; if (!seen || (root.clientWidth === W && root.clientHeight === H)) { wake(); return; }
    if (!waiting) waiting = win.requestAnimationFrame(function () { waiting = 0; if (dead) return; size(); if (ver) { if (raf) win.cancelAnimationFrame(raf); raf = 0; draw(performance.now()); } });
  });
  watch.observe(root);
  function woke() { lastT = performance.now(); wake(); }
  doc.addEventListener('visibilitychange', woke);
  size();

  var api = {
    graph: graph, tour: setTour, activity: activity, say: say, whole: whole,
    fly: function (path) { look(NAMES.indexOf(path)); },
    wander: function (yes) { var now = performance.now(); WANDER = yes; touched = -1e9; zoom = zooming = 1; pitch = TILT; if (yes) { idle(now); asked = true; } else if (mode === 'wander') idle(now); wake(); },
    wandering: function () { return WANDER; },
    redraw: function () { wake(); },
    state: function () { return { notes: N, links: L ? L.length / 2 : 0, mode: mode, goal: goal >= 0 ? NAMES[goal] : '', hover: hover >= 0 ? NAMES[hover] : '', quality: quality, wide: cv.width, at: function (p) { var i = NAMES.indexOf(p); return [S[i * 3], S[i * 3 + 1], S[i * 3 + 2]]; }, zoom: zoom }; },
    destroy: function () { dead = true; watch.disconnect(); doc.removeEventListener('visibilitychange', woke); win.clearTimeout(timer); if (raf) win.cancelAnimationFrame(raf); while (root.firstChild) root.removeChild(root.firstChild); }
  };
  return api;
}

function label(path) { const n = path.slice(path.lastIndexOf('/') + 1); return n.toLowerCase().endsWith('.md') ? n.slice(0, -3) : n; }
function hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }
function chance(text, n) { return hash(text + '#' + n) / 4294967296 * 2 - 1; }

// ---------------------------------------------------------------------------------------------------------------------
// Where each note sits, for vaults that have no saved places yet. Runs in a worker, so Obsidian stays quick.
// Linked notes pull together, all notes push apart (Barnes-Hut), folders keep loosely together, and the whole is a flat disc.
// ---------------------------------------------------------------------------------------------------------------------
function placeNotes(job) {
  const n = job.n, links = job.links, group = job.group, p = Float64Array.from(job.start), v = new Float64Array(n * 3), deg = new Float64Array(n);
  for (let i = 0; i < links.length; i++) deg[links[i]]++;
  const REST = 42, PUSH = 1500, TICKS = n > 8000 ? 110 : n > 3000 ? 170 : 260;
  let heat = 1;
  const cool = Math.pow(0.02, 1 / TICKS), size = Math.max(64, n * 4);
  const kid = new Int32Array(size * 8), mass = new Float64Array(size), cx = new Float64Array(size), cy = new Float64Array(size), cz = new Float64Array(size), one = new Int32Array(size), wide = new Float64Array(size), stack = new Int32Array(1024);
  for (let t = 0; t < TICKS; t++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n * 3; i++) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; }
    // the tree
    let used = 1; const span = Math.max(1, hi - lo) * 1.001;
    kid.fill(-1, 0, 8); mass[0] = cx[0] = cy[0] = cz[0] = 0; one[0] = -1; wide[0] = span;
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let c = 0, x0 = lo, y0 = lo, z0 = lo, w = span, deep = 0, carry = -1;
      for (;;) {
        if (mass[c] === 0) { one[c] = i; mass[c] = 1; cx[c] = x; cy[c] = y; cz[c] = z; break; }
        if (one[c] >= 0) { carry = one[c]; one[c] = -1; if (deep < 24 && used < size - 9) { const q = child(c, carry); one[q] = carry; mass[q] = 1; cx[q] = p[carry * 3]; cy[q] = p[carry * 3 + 1]; cz[q] = p[carry * 3 + 2]; } }
        const m = mass[c]; cx[c] = (cx[c] * m + x) / (m + 1); cy[c] = (cy[c] * m + y) / (m + 1); cz[c] = (cz[c] * m + z) / (m + 1); mass[c] = m + 1;
        if (deep >= 24 || used >= size - 9) break;
        const h = w / 2, o = (x >= x0 + h ? 1 : 0) | (y >= y0 + h ? 2 : 0) | (z >= z0 + h ? 4 : 0);
        const next = open(c, o, h); if (o & 1) x0 += h; if (o & 2) y0 += h; if (o & 4) z0 += h; w = h; c = next; deep++;
      }
      function child(c, j) { const h = w / 2; return open(c, (p[j * 3] >= x0 + h ? 1 : 0) | (p[j * 3 + 1] >= y0 + h ? 2 : 0) | (p[j * 3 + 2] >= z0 + h ? 4 : 0), h); }
      function open(c, o, h) { let k = kid[c * 8 + o]; if (k < 0) { k = kid[c * 8 + o] = used++; kid.fill(-1, k * 8, k * 8 + 8); mass[k] = cx[k] = cy[k] = cz[k] = 0; one[k] = -1; wide[k] = h; } return k; }
    }
    // push
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let fx = 0, fy = 0, fz = 0, top = 0; stack[top++] = 0;
      while (top) {
        const c = stack[--top]; if (!mass[c] || one[c] === i) continue;
        const dx = x - cx[c], dy = y - cy[c], dz = z - cz[c], d2 = dx * dx + dy * dy + dz * dz + 30;
        if (one[c] >= 0 || wide[c] * wide[c] < 0.8 * d2) { const f = PUSH * mass[c] / d2 / Math.sqrt(d2); fx += dx * f; fy += dy * f; fz += dz * f; }
        else for (let k = 0; k < 8; k++) if (kid[c * 8 + k] >= 0 && top < 1023) stack[top++] = kid[c * 8 + k];
      }
      v[i * 3] += fx * heat; v[i * 3 + 1] += fy * heat; v[i * 3 + 2] += fz * heat;
    }
    // links pull
    for (let l = 0; l < links.length; l += 2) {
      const a = links[l] * 3, b = links[l + 1] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const da = deg[links[l]], db = deg[links[l + 1]], f = (d - REST) / d * 0.7 * heat / Math.min(da, db), s = da / (da + db);
      v[b] -= dx * f * s; v[b + 1] -= dy * f * s; v[b + 2] -= dz * f * s; v[a] += dx * f * (1 - s); v[a + 1] += dy * f * (1 - s); v[a + 2] += dz * f * (1 - s);
    }
    // folders keep loosely together, everything to the middle, and flat
    const gx = {}; for (let i = 0; i < n; i++) { const q = gx[group[i]] || (gx[group[i]] = [0, 0, 0, 0]); q[0] += p[i * 3]; q[1] += p[i * 3 + 1]; q[2] += p[i * 3 + 2]; q[3]++; }
    for (let i = 0; i < n; i++) {
      const q = gx[group[i]], own = group[i] ? 0.022 * heat : 0, mid = 0.018 * heat;
      v[i * 3] += (q[0] / q[3] - p[i * 3]) * own - p[i * 3] * mid; v[i * 3 + 1] += (q[1] / q[3] - p[i * 3 + 1]) * own - p[i * 3 + 1] * mid * 4; v[i * 3 + 2] += (q[2] / q[3] - p[i * 3 + 2]) * own - p[i * 3 + 2] * mid;
      for (let k = i * 3; k < i * 3 + 3; k++) { v[k] *= 0.62; const s = Math.max(-60, Math.min(60, v[k])); p[k] += s; }
    }
    heat *= cool;
  }
  return Float32Array.from(p);
}
function place(job) {
  return new Promise(function (done) {
    const here = function () { done(placeNotes(job)); };
    try {
      const url = URL.createObjectURL(new Blob([placeNotes.toString() + '\nonmessage=function(e){postMessage(placeNotes(e.data))}'], { type: 'text/javascript' })), w = new Worker(url);
      w.onmessage = function (e) { w.terminate(); URL.revokeObjectURL(url); done(e.data); };
      w.onerror = function () { w.terminate(); URL.revokeObjectURL(url); here(); };
      w.postMessage(job);
    } catch (e) { here(); }
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// The tab
// ---------------------------------------------------------------------------------------------------------------------
class GalaxyView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.galaxy = null; this.navigation = false; }
  getViewType() { return VIEW; }
  getDisplayText() { return 'Anime Galaxy'; }
  getIcon() { return 'orbit'; }
  async onOpen() {
    this.contentEl.addClass('anime-galaxy');
    this.addAction('maximize', 'Full screen', () => this.fullScreen());
    this.addAction('search', 'Fly to a note', () => this.plugin.pickNote(this));
    this.addAction('home', 'Whole galaxy', () => this.galaxy && this.galaxy.whole());
    this.start();
    this.contentEl.onWindowMigrated(() => this.start());     // dragged out into a window of its own
  }
  start() {
    if (this.galaxy) this.galaxy.destroy();
    const plugin = this.plugin;
    this.galaxy = createGalaxy(this.contentEl, plugin.options, {
      open: (path, e) => plugin.openNote(path, e, this),
      menu: (path, e, fly) => plugin.noteMenu(path, e, fly, this)
    });
    if (plugin.data) { this.galaxy.graph(plugin.data); this.galaxy.tour(plugin.tour); } else this.galaxy.say('Placing your notes…');
  }
  fullScreen() { const d = this.contentEl.doc; if (d.fullscreenElement) d.exitFullscreen(); else this.contentEl.requestFullscreen(); }
  async onClose() { if (this.galaxy) this.galaxy.destroy(); this.galaxy = null; }
}

class NotePicker extends FuzzySuggestModal {
  constructor(app, files, done) { super(app); this.files = files; this.done = done; this.setPlaceholder('Fly to a note…'); }
  getItems() { return this.files; }
  getItemText(path) { return path.replace(/\.md$/i, ''); }
  onChooseItem(path) { this.done(path); }
}

// ---------------------------------------------------------------------------------------------------------------------
// The plugin
// ---------------------------------------------------------------------------------------------------------------------
module.exports = class AnimeGalaxy extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.options = {}; this.readOptions();
    this.data = null; this.tour = null; this.places = {}; this.touches = { last: 0, notes: {} }; this.folders = []; this.told = {}; this.mineAt = {};
    this.registerView(VIEW, (leaf) => new GalaxyView(leaf, this));
    this.addRibbonIcon('orbit', 'Open Anime Galaxy', () => this.openTab());
    this.addSettingTab(new GalaxySettings(this.app, this));
    this.addCommand({ id: 'open', name: 'Open the galaxy', callback: () => this.openTab() });
    if (Platform.isDesktopApp) this.addCommand({ id: 'open-window', name: 'Open the galaxy in its own window', callback: () => this.openTab('window') });
    this.addCommand({ id: 'fly', name: 'Fly to a note', callback: async () => this.pickNote(await this.openTab()) });
    this.addCommand({ id: 'show-note', name: 'Show the open note in the galaxy', checkCallback: (check) => {
      const f = this.app.workspace.getActiveFile(); if (!f || !this.data || !this.data.at.has(f.path)) return false;
      if (!check) this.openTab().then((v) => window.setTimeout(() => v.galaxy && v.galaxy.fly(f.path), 300));
      return true;
    } });
    this.addCommand({ id: 'wander', name: 'Start or stop Wander', callback: async () => { const v = await this.openTab(); v.galaxy.wander(!v.galaxy.wandering()); } });
    this.addCommand({ id: 'demo', name: 'Play a short demo', callback: async () => { await this.openTab(); this.demo(); } });
    this.addCommand({ id: 'shape', name: 'Work out the shape of the galaxy again', callback: () => this.reshape() });
    this.app.workspace.onLayoutReady(() => this.begin());
  }

  async begin() {
    const saved = await this.readOwn('places.json'), counts = await this.readOwn('touches.json');
    if (saved && saved.places) this.places = saved.places; else this.places = await this.borrowPlaces();
    if (counts && counts.notes) this.touches = counts;
    const soon = debounce(() => this.refresh(), 2500, false), app = this.app;
    this.saveSoon = debounce(() => this.writeOwn('touches.json', this.touches), 20000, false);
    await this.linksRead();
    await this.refresh();
    this.registerEvent(app.metadataCache.on('resolved', soon));
    this.registerEvent(app.vault.on('create', (f) => { soon(); this.changed(f, 'c'); }));
    this.registerEvent(app.vault.on('modify', (f) => this.changed(f, 'w')));
    this.registerEvent(app.vault.on('delete', () => soon()));
    this.registerEvent(app.vault.on('rename', (f, old) => { if (this.places[old]) { this.places[f.path] = this.places[old]; delete this.places[old]; this.moved = true; } if (this.touches.notes[old]) { this.touches.notes[f.path] = this.touches.notes[old]; delete this.touches.notes[old]; } soon(); }));
    this.registerEvent(app.workspace.on('file-open', (f) => { if (f && this.data && this.data.at.has(f.path)) { this.touch(f.path, Date.now()); if (this.settings.mine) this.show([['human', 'r', f.path]]); } }));
    this.registerInterval(window.setInterval(() => { this.makeTour(); this.send('tour', this.tour); }, 120000));
    this.followLog();
  }
  onunload() { this.gone = true; if (this.touches) this.writeOwn('touches.json', this.touches); }

  // ---- its own files, next to this plugin
  own(name) { return normalizePath(this.manifest.dir + '/' + name); }
  async readOwn(name) { try { return JSON.parse(await this.app.vault.adapter.read(this.own(name))); } catch (e) { return null; } }
  async writeOwn(name, v) { try { await this.app.vault.adapter.write(this.own(name), JSON.stringify(v)); } catch (e) { console.error('Anime Galaxy: could not save ' + name, e); } }
  async borrowPlaces() {      // the Mindscape plugin has already placed the notes: start from the same shape
    try {
      const d = JSON.parse(await this.app.vault.adapter.read(this.app.vault.configDir + '/plugins/mindscape/data.json')), out = {};
      for (const [k, p] of Object.entries(d.positionCache || {})) if (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) out[k] = p.map((c) => Math.round(c * 10) / 10);
      return out;
    } catch (e) { return {}; }
  }

  // ---- the notes and their links
  linksRead() {               // just after a vault is opened for the first time Obsidian is still reading it; the shape depends on the links
    const cache = this.app.metadataCache, ready = () => this.gone || this.app.vault.getMarkdownFiles().filter((f) => !cache.resolvedLinks[f.path]).length <= this.app.vault.getMarkdownFiles().length * 0.02;
    if (ready()) return Promise.resolve();
    this.send('say', 'Waiting for Obsidian to finish reading your notes…');
    return new Promise((done) => { const began = Date.now(), t = window.setInterval(() => { if (ready() || Date.now() - began > 180000) { window.clearInterval(t); done(); } }, 500); });
  }
  files() {
    const skip = this.settings.skip.split(/[\n,]/).map((s) => s.trim().replace(/^\/+|\/+$/g, '')).filter(Boolean), hidden = this.app.metadataCache;
    return this.app.vault.getFiles().filter((f) => KINDS_OF_FILE.includes(f.extension) && !skip.some((s) => f.path.startsWith(s + '/')) && !(hidden.isUserIgnored && hidden.isUserIgnored(f.path)))
      .sort((a, b) => (a.path < b.path ? -1 : 1));
  }
  refresh() { this.queue = (this.queue || Promise.resolve()).then(() => this.build()).catch((e) => { console.error('Anime Galaxy', e); this.send('say', 'The galaxy could not be built. The developer console has the details.'); }); return this.queue; }
  async build() {
    const files = this.files(), at = new Map(files.map((f, i) => [f.path, i])), n = files.length, links = [], seen = new Set(), near = files.map(() => []);
    for (const [from, to] of Object.entries(this.app.metadataCache.resolvedLinks)) {
      const a = at.get(from); if (a === undefined) continue;
      for (const t of Object.keys(to)) {
        const b = at.get(t); if (b === undefined || a === b) continue;
        const key = a < b ? a * n + b : b * n + a; if (seen.has(key)) continue;
        seen.add(key); links.push(Math.min(a, b), Math.max(a, b)); near[a].push(b); near[b].push(a);
      }
    }
    const count = {}, top = (f) => (f.path.includes('/') ? f.path.split('/')[0] : '');
    files.forEach((f) => { const t = top(f); if (t) count[t] = (count[t] || 0) + 1; });
    Object.keys(count).sort((a, b) => count[b] - count[a] || (a < b ? -1 : 1)).forEach((t) => { if (!this.folders.includes(t)) this.folders.push(t); });
    const group = Int32Array.from(files, (f) => this.folders.indexOf(top(f)) + 1);
    await this.settle(files, near, links, group);
    const p = new Float32Array(n * 3); files.forEach((f, i) => p.set(this.places[f.path], i * 3));
    let v = n + ':' + links.length; files.forEach((f) => { v = hash(v + f.path); }); for (let i = 0; i < links.length; i++) v = Math.imul(v ^ links[i], 16777619) >>> 0;
    v += ':' + (this.shape || 0);
    this.near = near; this.list = files;
    if (!this.data || this.data.v !== v) this.data = { v: v, names: files.map((f) => f.path), at: at, p: p, g: group, l: Uint32Array.from(links), h: Uint8Array.from(files, (f) => hash(f.path) & 255) };
    this.makeTour(); this.send('graph', this.data); this.send('tour', this.tour);
  }
  async settle(files, near, links, group) {     // every note gets a place; most have one already
    const have = files.filter((f) => this.places[f.path]).length, missing = files.length - have; if (!missing) { if (this.moved) await this.savePlaces(); return; }
    if (have < files.length * 0.6) {
      this.send('say', this.data ? '' : 'Placing your notes…');
      const start = new Float32Array(files.length * 3), wide = 60 * Math.cbrt(files.length + 1), many = this.folders.length + 1;
      files.forEach((f, i) => { const a = group[i] / many * 6.2832, d = group[i] ? wide * 1.2 : 0; for (let k = 0; k < 3; k++) start[i * 3 + k] = [Math.cos(a) * d, 0, Math.sin(a) * d][k] + chance(f.path, k) * wide * (k === 1 ? 0.3 : 0.8); });
      const p = await place({ n: files.length, links: Uint32Array.from(links), group: group, start: start });
      files.forEach((f, i) => { this.places[f.path] = [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 10) / 10); });
    } else {
      const was = Object.assign({}, this.places); let big = 1; const folder = {};
      files.forEach((f, i) => { const q = was[f.path]; if (q) { q.forEach((c) => { big = Math.max(big, Math.abs(c)); }); (folder[f.parent ? f.parent.path : ''] = folder[f.parent ? f.parent.path : ''] || []).push(q); } });
      files.forEach((f, i) => {
        if (was[f.path]) return;               // new notes go next to what they link to, else into their folder's area
        let round = near[i].map((j) => was[files[j].path]).filter(Boolean); if (!round.length) round = folder[f.parent ? f.parent.path : ''] || [];
        const spread = big * (round.length ? 0.05 : 0.6);
        this.places[f.path] = [0, 1, 2].map((k) => Math.round(((round.length ? round.reduce((s, q) => s + q[k], 0) / round.length : 0) + chance(f.path, k) * spread * (k === 1 ? 0.5 : 1)) * 10) / 10);
      });
    }
    await this.savePlaces();
  }
  async savePlaces() {        // only for notes that still exist; left-out folders keep theirs
    const keep = {}; for (const k in this.places) if (this.app.vault.getAbstractFileByPath(k)) keep[k] = this.places[k];
    this.places = keep; this.moved = false; await this.writeOwn('places.json', { version: 1, places: keep });
  }
  async reshape() { this.places = {}; this.shape = (this.shape || 0) + 1; await this.openTab(); new Notice('Working out the shape of the galaxy…'); this.refresh(); }

  // ---- where Wander stops
  makeTour() {
    if (!this.data) return; const files = this.list, near = this.near, at = this.data.at, t = this.touches.notes, EACH = 16, deg = (i) => near[i].length;
    const real = files.map((f, i) => i).filter((i) => files[i].extension === 'md' && files[i].stat.size > 80);
    const stop = (i, value) => [i, label(files[i].path), value, near[i].slice().sort((a, b) => deg(b) - deg(a) || a - b).slice(0, 7).map((j) => [j, label(files[j].path).slice(0, 34)])];
    const by = (f) => { const m = new Map(real.map((i) => [i, f(i)])); return (a, b) => m.get(a) - m.get(b) || a - b; };
    const time = (i) => files[i].stat.mtime, recent = real.slice().sort(by((i) => -time(i))).slice(0, EACH), shown = new Set(recent);
    const old = real.filter((i) => !shown.has(i)).sort(by((i) => Math.floor(Math.max(time(i), (t[files[i].path] || [0, 0])[1]) / DAY) + (chance(files[i].path, 9) + 1) / 2.01)).slice(0, EACH);
    const most = Object.keys(t).filter((p) => at.has(p)).sort((a, b) => t[b][0] - t[a][0] || (a < b ? -1 : 1)).slice(0, EACH).map((p) => at.get(p));
    this.tour = { v: this.data.v, n: real.filter((i) => time(i) > Date.now() - 7 * DAY).sort(by((i) => -time(i))).slice(0, 60), s: {
      r: recent.map((i) => stop(i, time(i) / 1000)), m: most.map((i) => stop(i, t[files[i].path][0])),
      h: real.filter((i) => deg(i) > 2).sort(by((i) => -deg(i))).slice(0, EACH).map((i) => stop(i, deg(i))), f: old.map((i) => stop(i, time(i) / 1000)) } };
  }

  // ---- activity
  views() { return this.app.workspace.getLeavesOfType(VIEW).map((l) => l.view).filter((v) => v instanceof GalaxyView && v.galaxy); }
  send(what, value) { this.views().forEach((v) => v.galaxy[what](value)); }
  show(list) { this.send('activity', list); }
  touch(path, ts) { const n = this.touches.notes[path] || (this.touches.notes[path] = [0, 0]); n[0]++; n[1] = Math.max(n[1], ts); if (this.saveSoon) this.saveSoon(); }
  changed(f, op) {            // told by Obsidian. Agents tell their own story in the log, so wait a moment and do not say it twice
    if (!(f instanceof TFile) || !KINDS_OF_FILE.includes(f.extension)) return;
    const now = Date.now(), me = this.app.workspace.getActiveFile() === f && document.hasFocus();
    if (now - (this.mineAt[f.path] || 0) < 30000) return; this.mineAt[f.path] = now;      // typing saves every few seconds
    window.setTimeout(() => {
      if (!this.settings.mine || Date.now() - (this.told[f.path] || 0) < 8000 || !this.data) return;
      if (me) this.touch(f.path, now);
      if (this.data.at.has(f.path)) this.show([[me ? 'human' : 'other', op, f.path]]);
      else window.setTimeout(() => this.show([[me ? 'human' : 'other', op, f.path]]), 3000);     // brand new: once it has its place
    }, 1500);
  }
  // Agent Pulse (or any tool that writes the same lines) adds one line per note an agent opens. Only new lines are read.
  followLog() {
    if (!Platform.isDesktopApp || !this.app.vault.adapter.getFullPath) return;
    let fs = null; try { fs = require('fs'); } catch (e) { /* no files here */ } if (!fs || !fs.promises) return;
    let pos = -1, rest = '', busy = false, file = '';
    const look = async () => {
      if (busy || !this.settings.agents || !this.data) return; busy = true;
      try {
        const full = this.app.vault.adapter.getFullPath(normalizePath(this.settings.log)); if (full !== file) { file = full; pos = -1; rest = ''; }
        const s = await fs.promises.stat(full).catch(() => null); if (!s) { pos = 0; return; }
        if (pos < 0) { pos = s.size; await this.catchUp(fs, full); return; }
        if (s.size < pos) { pos = 0; rest = ''; } if (s.size === pos) return;
        const h = await fs.promises.open(full, 'r'), buf = Buffer.alloc(Math.min(s.size - pos, 1 << 20)); let got;
        try { got = (await h.read(buf, 0, buf.length, pos)).bytesRead; } finally { await h.close(); }
        pos += got; const lines = (rest + buf.toString('latin1', 0, got)).split('\n'); rest = lines.pop().slice(-65536);
        this.agentLines(lines.map((l) => Buffer.from(l, 'latin1').toString('utf8')), true);
      } catch (e) { console.error('Anime Galaxy: activity log', e); } finally { busy = false; }
    };
    this.registerInterval(window.setInterval(look, 400)); look();
  }
  async catchUp(fs, full) { const text = await fs.promises.readFile(full, 'utf8'); this.agentLines(text.split('\n'), false); this.makeTour(); this.send('tour', this.tour); }
  agentLines(lines, live) {
    const out = [], last = this.touches.last;
    for (const line of lines) {
      let e; try { e = JSON.parse(line); } catch (_) { continue; }
      if (!e || typeof e.path !== 'string' || typeof e.agent !== 'string' || !e.agent || e.agent === 'human' || !['read', 'write', 'create'].includes(e.op)) continue;
      const path = normalizePath(e.path), ts = Number.isFinite(e.ts) ? e.ts : Date.now();
      if (live) this.told[path] = Date.now(); else if (ts <= last) continue;
      this.touches.last = Math.max(this.touches.last, ts); if (this.data.at.has(path)) this.touch(path, ts);
      if (live) out.push([e.agent.slice(0, 24), e.op[0], path]);
    }
    if (!out.length) return;
    const known = out.filter((e) => this.data.at.has(e[2])), fresh = out.filter((e) => !this.data.at.has(e[2]));
    if (known.length) this.show(known);
    if (fresh.length) window.setTimeout(() => this.show(fresh), 4500);        // brand new: once it has its place
  }
  demo() {
    if (!this.data || !this.data.names.length) return;
    const names = this.data.names, hubs = this.tour.s.h.map((s) => names[s[0]]), pick = () => (hubs.length && Math.random() < 0.4 ? hubs[Math.floor(Math.random() * hubs.length)] : names[Math.floor(Math.random() * names.length)]);
    this.send('whole'); new Notice('A 30-second demo. No note is opened or changed.');
    ['claude', 'claude', 'codex', 'claude', 'gemini', 'codex', 'claude', 'cursor', 'gemini', 'claude'].forEach((who, i) => window.setTimeout(() => this.show([[who, i % 5 === 4 ? 'c' : i % 3 === 2 ? 'w' : 'r', pick()]]), 800 + i * 2900));
  }

  // ---- opening things
  async openTab(kind) {
    const ws = this.app.workspace; let leaf = kind ? null : ws.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = kind === 'window' ? ws.openPopoutLeaf() : ws.getLeaf('tab'); await leaf.setViewState({ type: VIEW, active: true }); }
    await ws.revealLeaf(leaf); if (leaf.loadIfDeferred) await leaf.loadIfDeferred(); return leaf.view;
  }
  pickNote(view) { if (this.data) new NotePicker(this.app, this.data.names, (path) => view.galaxy && view.galaxy.fly(path)).open(); }
  async openNote(path, e, view) {
    const file = this.app.vault.getAbstractFileByPath(path), ws = this.app.workspace; if (!(file instanceof TFile)) return;
    const wants = Keymap.isModEvent(e); let leaf = null;
    if (!wants) ws.iterateAllLeaves((l) => { if (!leaf && l !== view.leaf && l.view.file === file) leaf = l; });
    if (leaf) { ws.setActiveLeaf(leaf, { focus: true }); ws.revealLeaf(leaf); return; }
    if (this.settings.open === 'split' && !wants) {
      leaf = this.beside && this.beside.parent && ws.getLeavesOfType('markdown').includes(this.beside) ? this.beside : ws.createLeafBySplit(view.leaf, 'vertical'); this.beside = leaf;
    } else leaf = ws.getLeaf(wants && wants !== true ? wants : 'tab');
    await leaf.openFile(file);
  }
  noteMenu(path, e, fly, view) {
    const file = this.app.vault.getAbstractFileByPath(path), menu = new Menu(); if (!file) return;
    menu.addItem((i) => i.setSection('open').setTitle('Fly here').setIcon('orbit').onClick(fly));
    menu.addItem((i) => i.setSection('open').setTitle('Open in new tab').setIcon('file-plus').onClick(() => this.app.workspace.getLeaf('tab').openFile(file)));
    menu.addItem((i) => i.setSection('open').setTitle('Open to the side').setIcon('separator-vertical').onClick(() => this.app.workspace.createLeafBySplit(view.leaf, 'vertical').openFile(file)));
    menu.addSeparator(); this.app.workspace.trigger('file-menu', menu, file, 'anime-galaxy', view.leaf);
    menu.showAtMouseEvent(e);
  }

  readOptions() {
    const names = {}; this.settings.names.split('\n').forEach((l) => { const k = l.indexOf('='); if (k > 0 && l.slice(k + 1).trim()) names[l.slice(0, k).trim().toLowerCase()] = l.slice(k + 1).trim(); });
    Object.assign(this.options, { wander: this.settings.wander, wanderAfter: this.settings.wanderAfter, follow: this.settings.follow, links: this.settings.links, agentNames: names });
  }
  async save() { this.readOptions(); await this.saveData(this.settings); this.send('redraw'); }
};

class GalaxySettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl: box, plugin } = this, s = plugin.settings; box.empty();
    const row = (name, desc) => new Setting(box).setName(name).setDesc(desc), toggle = (name, desc, key, then) => row(name, desc).addToggle((t) => t.setValue(s[key]).onChange(async (v) => { s[key] = v; await plugin.save(); if (then) then(v); }));
    toggle('Wander', 'When nothing happens, fly from note to note: recent, most touched, hubs and forgotten ones.', 'wander', (v) => plugin.views().forEach((x) => { if (x.galaxy.wandering() !== v) x.galaxy.wander(v); }));
    row('Start wandering after', 'Seconds without activity.').addSlider((x) => x.setLimits(5, 120, 5).setValue(s.wanderAfter).setDynamicTooltip().onChange(async (v) => { s.wanderAfter = v; await plugin.save(); }));
    row('Link brightness', 'How strongly the lines between notes show. 0 hides them.').addSlider((x) => x.setLimits(0, 50, 1).setValue(s.links).setDynamicTooltip().onChange(async (v) => { s.links = v; await plugin.save(); }));
    row('Open a clicked note', 'Hold Cmd or Ctrl for a new tab either way.').addDropdown((d) => d.addOptions({ tab: 'In a new tab', split: 'Beside the galaxy' }).setValue(s.open).onChange(async (v) => { s.open = v; await plugin.save(); }));
    row('Folders to leave out', 'One per line. Obsidian\'s own excluded files are left out already.').addTextArea((t) => t.setPlaceholder('Templates\nArchive/Old').setValue(s.skip).onChange(async (v) => { s.skip = v; await plugin.save(); plugin.later = plugin.later || debounce(() => plugin.refresh(), 1200, true); plugin.later(); }));
    new Setting(box).setName('Activity').setHeading();
    toggle('Fly to activity', 'The camera glides to each note as it is opened or changed.', 'follow');
    toggle('Show what I do', 'Notes you open and edit light up, and so do changes made by sync or other apps.', 'mine');
    if (!Platform.isDesktopApp) return;
    toggle('Show AI agents', 'Notes that Claude, Codex, Gemini and others read or write light up. Needs the Agent Pulse plugin, or any tool that writes the same log.', 'agents');
    row('Agent log', 'Path inside this vault.').addText((t) => t.setPlaceholder(DEFAULTS.log).setValue(s.log).onChange(async (v) => { s.log = v.trim() || DEFAULTS.log; await plugin.save(); }));
    row('Agent names', 'Show an agent under another name. One per line, like: claude = My helper').addTextArea((t) => t.setValue(s.names).onChange(async (v) => { s.names = v; await plugin.save(); }));
  }
}
