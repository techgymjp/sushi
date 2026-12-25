// 回転寿司へいお待ち
(() => {
  'use strict';

  // ===== 基本設定 =====
  const GAME_TIME = 90;      // 秒
  const ANGRY_LIMIT = 5;     // 怒って帰った人数の上限

  // 文言は lang/<言語>.js（15言語）から。足りない項目は英語で補う
  const LANGS = window.SUSHI_LANGS || {};
  const LANG = (window.SushiLang && LANGS[window.SushiLang.lang]) ? window.SushiLang.lang : 'en';
  const D = Object.assign({}, LANGS.en, LANGS[LANG]);
  D.html = Object.assign({}, (LANGS.en || {}).html, (LANGS[LANG] || {}).html);
  D.sushi = Object.assign({}, (LANGS.en || {}).sushi, (LANGS[LANG] || {}).sushi);
  const fmt = (str, o) => String(str).replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : ''));
  const yen = p => fmt(D.yen, { p: Number(p).toLocaleString('en-US') });
  // シェアで共有する URL：Web 版のゲーム（GitHub Pages）。日本語以外の端末で開くと英語のページへ案内される
  const SHARE_URL = 'https://techgymjp.github.io/sushi/';
  const TX = {
    full: D.full, wrong: D.wrong, waste: D.waste, leave: D.leave, thanks: D.thanks,
    combo: n => fmt(D.combo, { n }), shout: D.shout, yen,
    score: n => fmt(D.score, { y: yen(n) }), time: n => fmt(D.time, { n }), angry: D.angry,
    closed: D.closed, done: D.done,
    detail: (a, b, c, d) => fmt(D.detail, { a, b, c, d }),
    rank: t => fmt(D.rank, { t }), best: n => fmt(D.best, { y: yen(n) }),
    shareText: (n, t, r) => fmt(D.shareText, { y: yen(n), t, app: D.appName, r: r ? fmt(D.shareRevive, { n: r }) : '' }),
    copied: D.copied, copyFail: D.copyFail, title: D.pageTitle,
    bgm: on => (on ? D.bgmOn : D.bgmOff),
    reviveNote: n => fmt(D.reviveNote, { n }), reviveWatch: D.reviveWatch, reviveLoading: D.reviveLoading,
    reviveFail: D.reviveFail, reviveSkip: s => fmt(D.reviveSkip, { s }), revived: D.revived,
    revives: n => fmt(D.revives, { n }), shareDialog: D.shareDialog, newrec: n => fmt(D.newrec, { n }),
  };
  // ランキング（ranking.js）にも同じ言語の文言を渡す
  window.SUSHI_TX = { rankTitles: D.rankTitles, rankHead: D.rankHead, rankEmpty: D.rankEmpty, anon: D.anon, yen };
  if (D.dir === 'rtl') document.documentElement.dir = 'rtl';

  const SUSHI = [
    { id: 'maguro',     price: 150, plate: '#c0392b', key: '1' },
    { id: 'hamachi',    price: 150, plate: '#2e86c1', key: '2' },
    { id: 'salmon',     price: 120, plate: '#27ae60', key: '3' },
    { id: 'ikura',      price: 250, plate: '#d4ac0d', key: '4' },
    { id: 'uni',        price: 300, plate: '#1c1c1c', key: '5' },
    { id: 'kazunoko',   price: 200, plate: '#e67e22', key: '6' },
    { id: 'iwashi',     price: 120, plate: '#95a5a6', key: '7' },
    { id: 'miso',       price: 180, plate: '#8e44ad', key: '8' },
    { id: 'california', price: 200, plate: '#e84393', key: '9' },
    { id: 'anago',      price: 200, plate: '#6d4c41', key: '0' },
  ].map(s => Object.assign(s, { name: D.sushi[s.id], lines: (D.lines || {})[s.id] || null }));

  // ===== レイアウト =====
  // 横長画面（PC）用と、縦長画面（スマホ）用の2種類。縦長では全体を細長くして各要素を大きく表示する
  let W, H, PORTRAIT, TRACK, SEGS, L, SLOT_COUNT, SP, MAX_DIST, BOTTOM_START;
  let SEATS = [], SEAT_COUNT, CHEF, BTN, buttons, FLOOR_BOTTOM, BGM_BTN, DECO;
  const FLY_TIME = 0.28;
  const mod = (a, m) => ((a % m) + m) % m;
  let layoutReady = false;
  const TOUCH = window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const wantPortrait = () => window.innerWidth / window.innerHeight < 0.8;

  function buildLayout(portrait) {
    PORTRAIT = portrait;
    if (portrait) {
      W = 540; H = 1000;
      TRACK = { x1: 75, x2: 465, yTop: 240, yBot: 530, r: 36 };
    } else {
      W = 960; H = 1040;
      TRACK = { x1: 150, x2: 810, yTop: 240, yBot: 530, r: 70 };
    }
    const { x1, x2, yTop, yBot, r } = TRACK;
    const P = Math.PI;
    // 上の直線は左→右、下の直線は右→左に流れる
    SEGS = [
      { type: 'line', ax: x1, ay: yTop, bx: x2, by: yTop },
      { type: 'arc', cx: x2, cy: yTop + r, a0: -P / 2 },
      { type: 'line', ax: x2 + r, ay: yTop + r, bx: x2 + r, by: yBot - r },
      { type: 'arc', cx: x2, cy: yBot - r, a0: 0 },
      { type: 'line', ax: x2, ay: yBot, bx: x1, by: yBot },
      { type: 'arc', cx: x1, cy: yBot - r, a0: P / 2 },
      { type: 'line', ax: x1 - r, ay: yBot - r, bx: x1 - r, by: yTop + r },
      { type: 'arc', cx: x1, cy: yTop + r, a0: P },
    ].map(g => ({ ...g, len: g.type === 'line' ? Math.hypot(g.bx - g.ax, g.by - g.ay) : P / 2 * r }));
    L = SEGS.reduce((acc, g) => acc + g.len, 0);
    SLOT_COUNT = Math.floor(L / 66);
    SP = L / SLOT_COUNT;
    MAX_DIST = L * 2;    // 2周で廃棄

    // 席：奥（上の直線）に5席、手前（下の直線）に5席
    BOTTOM_START = SEGS.slice(0, 4).reduce((acc, g) => acc + g.len, 0);
    const seatX = i => portrait ? 80 + i * 95 : 200 + i * 140;
    SEATS = [];
    for (let i = 0; i < 5; i++) SEATS.push({ x: seatX(i), s: seatX(i) - x1, side: 'top', customer: null });
    for (let i = 0; i < 5; i++) SEATS.push({ x: seatX(i), s: BOTTOM_START + (x2 - seatX(i)), side: 'bottom', customer: null });
    SEAT_COUNT = SEATS.length;

    // 具材ボタン（5個×2段）
    BTN = portrait
      ? { y: 676, h: 150, w: 98, gap: 7, rowGap: 9, plate: 1.25, plateY: 58, nameY: 106, priceY: 133, font: 20, priceFont: 15, key: 10 }
      : { y: 676, h: 168, w: 172, gap: 14, rowGap: 12, plate: 1.55, plateY: 74, nameY: 126, priceY: 151, font: 24, priceFont: 17, key: 12 };
    const x0 = (W - (BTN.w * 5 + BTN.gap * 4)) / 2;
    buttons = SUSHI.map((sushi, i) => ({
      sushi, w: BTN.w, h: BTN.h, press: 0,
      x: x0 + (i % 5) * (BTN.w + BTN.gap),
      y: BTN.y + Math.floor(i / 5) * (BTN.h + BTN.rowGap),
    }));
    FLOOR_BOTTOM = BTN.y - 10;

    CHEF = portrait ? { x: 270, y: 330 } : { x: 410, y: 345 };
    BGM_BTN = portrait ? { x: 328, y: 8, w: 58, h: 30 } : { x: 668, y: 7, w: 64, h: 32 };
    // 板場の飾り（シャリ桶・ネタケース）
    DECO = portrait
      ? { okeX: 150, okeY: 335, oke: 0.6, caseX: 330, caseY: 296, caseW: 128, caseH: 76, netaX: 343, netaDX: 25.5, netaY: 320, netaDY: 32, neta: 0.4 }
      : { okeX: 230, okeY: 345, oke: 1, caseX: 510, caseY: 300, caseW: 320, caseH: 82, netaX: 542, netaDX: 64, netaY: 330, netaDY: 34, neta: 0.55 };
  }
  buildLayout(wantPortrait());

  function posAt(s) {
    s = mod(s, L);
    for (const g of SEGS) {
      if (s < g.len) {
        if (g.type === 'line') { const t = s / g.len; return { x: g.ax + (g.bx - g.ax) * t, y: g.ay + (g.by - g.ay) * t }; }
        const a = g.a0 + s / TRACK.r;
        return { x: g.cx + TRACK.r * Math.cos(a), y: g.cy + TRACK.r * Math.sin(a) };
      }
      s -= g.len;
    }
    return { x: TRACK.x1, y: TRACK.yTop };
  }

  // ===== キャンバス =====
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let ratio = 1;
  function resize() {
    // 遊んでいない時だけ縦横のレイアウトを切り替える
    if (layoutReady && state !== 'playing' && wantPortrait() !== PORTRAIT) {
      buildLayout(wantPortrait());
      if (state === 'title') setupTitleDeco();
      else slots = new Array(SLOT_COUNT).fill(null);
    }
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = (W * scale) + 'px';
    canvas.style.height = (H * scale) + 'px';
    ratio = scale * dpr;
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
  }
  window.addEventListener('resize', resize);
  resize();

  // ===== サウンド =====
  let actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, dur, type = 'sine', vol = 0.15, delay = 0) {
    const a = actx; if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  const sfx = {
    tap() { tone(660, 0.08, 'triangle', 0.12); },
    serve() { tone(880, 0.12, 'sine', 0.15); tone(1320, 0.18, 'sine', 0.13, 0.08); },
    wrong() { tone(200, 0.2, 'square', 0.07); },
    angry() { tone(300, 0.2, 'sawtooth', 0.08); tone(180, 0.3, 'sawtooth', 0.08, 0.15); },
    waste() { tone(150, 0.15, 'triangle', 0.1); },
    full() { tone(120, 0.25, 'square', 0.06); },
  };

  // ===== BGM（コミカルなオリジナル曲を WebAudio で生成） =====
  const BGM = (() => {
    const midi = n => 440 * Math.pow(2, (n - 69) / 12);
    // メロディ: 1小節 = 8分音符×8、0は休符
    const MEL = [
      79, 0, 76, 0, 79, 0, 76, 0,
      77, 76, 75, 76, 72, 0, 0, 0,
      74, 0, 77, 0, 74, 0, 77, 0,
      79, 78, 79, 81, 79, 0, 0, 0,
      79, 0, 76, 0, 79, 0, 84, 0,
      83, 81, 79, 77, 76, 0, 72, 0,
      74, 0, 77, 76, 74, 0, 71, 0,
      72, 0, 79, 0, 72, 0, 0, 0,
    ];
    // 各小節のコード [ルート, 3度, 5度]
    const CHORDS = [
      [48, 52, 55], [48, 52, 55], [43, 50, 53], [43, 47, 50],
      [48, 52, 55], [41, 45, 48], [43, 47, 53], [48, 52, 55],
    ];
    const STEPS = MEL.length;
    let master = null, noise = null, timer = null, step = 0, nextTime = 0, tempoFn = () => 140;
    let enabled = true;
    try { enabled = localStorage.getItem('sushi-bgm') !== 'off'; } catch (e) { /* ignore */ }

    function setup() {
      const a = actx;
      if (!a || master) return;
      master = a.createGain();
      master.gain.value = enabled ? 0.55 : 0;
      master.connect(a.destination);
      noise = a.createBuffer(1, a.sampleRate * 0.2, a.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    function osc(type, freq, t, dur, vol, { slideTo, filter } = {}) {
      const a = actx;
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = o;
      if (filter) {
        const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter;
        o.connect(f); node = f;
      }
      node.connect(g).connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    }
    function woodblock(t, vol) {
      const a = actx;
      const s = a.createBufferSource(); s.buffer = noise;
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 8;
      const g = a.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s.connect(f).connect(g).connect(master);
      s.start(t); s.stop(t + 0.06);
    }
    function scheduleStep(i, t, sd) {
      const bar = Math.floor(i / 8), beat = i % 8;
      const ch = CHORDS[bar];
      // メロディ（ピコピコ木琴風・スタッカート）
      const n = MEL[i];
      if (n) {
        osc('square', midi(n), t, sd * 0.9, 0.07, { filter: 2600 });
        osc('triangle', midi(n + 12), t, sd * 0.6, 0.04);
      }
      // ブンチャッ（オンパ）ベース
      if (beat === 0) osc('triangle', midi(ch[0]), t, sd * 1.6, 0.22);
      if (beat === 4) osc('triangle', midi(ch[2] - 12), t, sd * 1.6, 0.2);
      if (beat === 2 || beat === 6) {
        ch.forEach(c => osc('square', midi(c + 12), t, sd * 0.5, 0.025, { filter: 1800 }));
      }
      // ポクポク木魚
      if (beat % 2 === 1) woodblock(t, beat === 7 ? 0.35 : 0.18);
      // 4小節目と8小節目の最後に「ひゅ〜ん」「ぼよ〜ん」
      if (bar === 3 && beat === 6) osc('sine', 600, t, sd * 2, 0.08, { slideTo: 1500 });
      if (bar === 7 && beat === 5) osc('sine', 1600, t, sd * 3, 0.09, { slideTo: 300 });
      if (bar === 7 && beat === 7) {
        const o = actx.createOscillator(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
        o.type = 'triangle'; o.frequency.value = 110;
        lfo.frequency.value = 14; lg.gain.value = 25;
        lfo.connect(lg).connect(o.frequency);
        g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + sd * 1.8);
        o.connect(g).connect(master);
        o.start(t); lfo.start(t); o.stop(t + sd * 1.9); lfo.stop(t + sd * 1.9);
      }
    }
    function tick() {
      if (!actx) return;
      const ahead = actx.currentTime + 0.15;
      while (nextTime < ahead) {
        const sd = 60 / tempoFn() / 2;
        scheduleStep(step, nextTime, sd);
        nextTime += sd;
        step = (step + 1) % STEPS;
      }
    }
    return {
      start(fn) {
        if (!actx) return;
        setup(); this.stop();
        tempoFn = fn; step = 0; nextTime = actx.currentTime + 0.08;
        timer = setInterval(tick, 25); tick();
      },
      stop() { if (timer) { clearInterval(timer); timer = null; } },
      jingle(happy) {
        if (!actx) return;
        setup();
        const t = actx.currentTime + 0.05;
        const notes = happy ? [72, 76, 79, 84, 0, 84] : [79, 78, 77, 76];
        notes.forEach((n, i) => n && osc('square', midi(n), t + i * 0.12, happy && i === 5 ? 0.5 : 0.18, 0.08, { filter: 2600 }));
        if (!happy) osc('sine', 500, t + 0.5, 0.8, 0.1, { slideTo: 120 });
      },
      get enabled() { return enabled; },
      toggle() {
        enabled = !enabled;
        try { localStorage.setItem('sushi-bgm', enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
        if (master) master.gain.setTargetAtTime(enabled ? 0.55 : 0, actx.currentTime, 0.05);
      },
    };
  })();
  const bgmTempo = () => {
    const left = GAME_TIME - elapsed;
    return left < 10 ? 176 : 138 + 26 * difficulty();
  };

  // ===== 状態 =====
  let state = 'title';
  let elapsed, score, served, angryCount, wasted, combo, maxCombo, revives = 0, lastAngry = null;
  let offset, slots, spawnTimer, popups, chefShout, wrongFlash;

  function reset() {
    elapsed = 0; score = 0; served = 0; angryCount = 0; wasted = 0; combo = 0; maxCombo = 0; revives = 0; lastAngry = null;
    offset = 0; slots = new Array(SLOT_COUNT).fill(null);
    spawnTimer = 0.6; popups = []; chefShout = 0; wrongFlash = 0;
    SEATS.forEach(s => s.customer = null);
    buttons.forEach(b => b.press = 0);
    spawnCustomer(); spawnCustomer(); spawnCustomer();
  }

  const difficulty = () => Math.min(1, elapsed / GAME_TIME);
  const beltSpeed = () => 70 + 45 * difficulty();
  const slotPos = i => mod(i * SP + offset, L);

  // ===== お客さん =====
  const SKINS = ['#f6d3b3', '#eec09a', '#d9a47a', '#f9dcc4', '#c68b5e'];
  const HAIRS = ['#2b1b10', '#4a3020', '#111', '#7a5230', '#9a9a9a', '#b5651d'];
  const SHIRTS = ['#3867d6', '#20bf6b', '#eb3b5a', '#8854d0', '#fa8231', '#4b6584', '#0fb9b1'];
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const popY = seat => seat.side === 'top' ? 84 : TRACK.yBot - 80;
  const centerPop = () => ({ x: W / 2, y: (TRACK.yTop + TRACK.yBot) / 2 + 20 });

  function newOrder(c) {
    c.order = pick(SUSHI);
    c.patienceMax = 24 - 9 * difficulty() + Math.random() * 3;
    c.patience = c.patienceMax;
    c.state = 'waiting';
  }

  function spawnCustomer() {
    const free = SEATS.filter(s => !s.customer);
    if (!free.length) return;
    const seat = pick(free);
    const c = {
      seat, anim: 0, state: 'arriving', plates: 0,
      skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(SHIRTS),
      style: Math.floor(Math.random() * 4), glasses: Math.random() < 0.25,
      order: null, patience: 0, patienceMax: 1, eating: null, mood: 'happy',
    };
    newOrder(c);
    c.state = 'arriving';
    seat.customer = c;
  }

  // ===== 皿を置く =====
  function serve(sushi) {
    if (state !== 'playing') return;
    audio();
    const waiting = SEATS.map(s => s.customer).filter(c => c && (c.state === 'waiting' || c.state === 'arriving'));
    const incoming = c => slots.some(p => p && p.target === c && p.sushi === c.order);

    let target = waiting
      .filter(c => c.order === sushi && !incoming(c))
      .sort((a, b) => a.patience - b.patience)[0];
    let correct = !!target;
    if (!target) {
      // 食べたい人がいない → 一番待っているお客さんの前に置かれ、そのまま流れる
      target = waiting.filter(c => !incoming(c)).sort((a, b) => a.patience - b.patience)[0] || waiting[0];
    }
    const seat = target ? target.seat : SEATS[Math.floor(SEAT_COUNT / 2)];

    // 目の前に来る（次に席を通過する）スロットを探し、埋まっていたら後ろへ
    const minD = beltSpeed() * FLY_TIME + 6;
    let k = -1, best = Infinity;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const d = mod(seat.s - slotPos(i), L);
      if (d >= minD && d < best) { best = d; k = i; }
    }
    let idx = -1;
    for (let j = 0; j < SLOT_COUNT; j++) {
      const t = mod(k - j, SLOT_COUNT);
      if (!slots[t]) { idx = t; break; }
    }
    if (idx < 0) {
      sfx.full();
      addPopup(centerPop().x, centerPop().y, TX.full, '#c0392b', 24);
      return;
    }
    slots[idx] = { sushi, target, fly: 0, dist: 0, from: { x: CHEF.x, y: CHEF.y } };
    chefShout = 0.9;
    if (correct) {
      sfx.tap();
    } else {
      sfx.wrong();
      wrongFlash = 0.4;
      combo = 0;
      addPopup(centerPop().x, centerPop().y, TX.wrong, '#7f8c8d', 22);
    }
  }

  function addPopup(x, y, text, color, size = 24) {
    popups.push({ x, y, text, color, size, t: 0 });
  }

  // ===== 更新 =====
  function update(dt) {
    elapsed += dt;
    const d = difficulty();
    const v = beltSpeed();
    const moved = v * dt;

    chefShout = Math.max(0, chefShout - dt);
    wrongFlash = Math.max(0, wrongFlash - dt);
    buttons.forEach(b => b.press = Math.max(0, b.press - dt));

    // レーン移動 & 取る判定
    const prevOffset = offset;
    offset = mod(offset + moved, L);
    for (let i = 0; i < SLOT_COUNT; i++) {
      const p = slots[i]; if (!p) continue;
      const prevS = mod(i * SP + prevOffset, L);
      if (p.fly < 1) { p.fly = Math.min(1, p.fly + dt / FLY_TIME); continue; }
      p.dist += moved;
      // 目の前を通過する瞬間だけ取れる
      for (const seat of SEATS) {
        const c = seat.customer;
        if (!c || c.state !== 'waiting' || c.order !== p.sushi) continue;
        const d0 = mod(seat.s - prevS, L);
        if (d0 > 0 && d0 <= moved + 0.001) {
          takePlate(c, p);
          slots[i] = null;
          break;
        }
      }
      if (slots[i] && p.dist > MAX_DIST) {
        const pos = posAt(slotPos(i));
        slots[i] = null;
        wasted++; score = Math.max(0, score - 20);
        sfx.waste();
        addPopup(pos.x, pos.y - 30, TX.waste, '#7f8c8d', 20);
      }
    }

    // お客さん
    for (const seat of SEATS) {
      const c = seat.customer; if (!c) continue;
      c.anim += dt;
      if (c.state === 'arriving') {
        c.patience -= dt * 0.3;
        if (c.anim > 0.45) { c.state = 'waiting'; c.anim = 0; }
      } else if (c.state === 'waiting') {
        c.patience -= dt;
        if (c.patience <= 0) {
          c.state = 'leaving'; c.mood = 'angry'; c.anim = 0; lastAngry = c;
          angryCount++; combo = 0;
          sfx.angry();
          addPopup(seat.x, popY(seat), TX.leave, '#c0392b', 26);
        }
      } else if (c.state === 'eating') {
        if (c.anim > 1.1) {
          c.plates++;
          if (Math.random() < 0.45 && elapsed < GAME_TIME - 6) {
            newOrder(c); c.anim = 0;
          } else {
            c.state = 'leaving'; c.mood = 'happy'; c.anim = 0;
            addPopup(seat.x, popY(seat), TX.thanks, '#a5462b', 22);
          }
        }
      } else if (c.state === 'leaving') {
        if (c.anim > 0.6) seat.customer = null;
      }
    }

    // 来店
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnCustomer();
      spawnTimer = (2.8 - 1.4 * d) * (0.7 + Math.random() * 0.6);
    }

    // ポップアップ
    popups.forEach(p => p.t += dt);
    popups = popups.filter(p => p.t < 1.2);

    if (elapsed >= GAME_TIME) endGame();
    else if (angryCount >= ANGRY_LIMIT) {
      // アプリではリワード広告で呼び戻せる。少し待って、帰っていく様子を見届けてから案内する
      if (canRevive()) { state = 'closing'; closingT = REVIVE_DELAY; } else endGame();
    }
  }

  function takePlate(c, p) {
    const frac = Math.max(0, c.patience / c.patienceMax);
    const bonus = Math.round(frac * 10) * 10;
    combo++; maxCombo = Math.max(maxCombo, combo);
    const comboBonus = combo >= 2 ? (combo - 1) * 20 : 0;
    const gain = p.sushi.price + bonus + comboBonus;
    score += gain; served++;
    c.state = 'eating'; c.anim = 0; c.eating = p.sushi; c.mood = 'happy';
    sfx.serve();
    addPopup(c.seat.x, popY(c.seat), '+' + gain, '#c0392b', 28);
    if (combo >= 2) addPopup(c.seat.x, popY(c.seat) + 26, TX.combo(combo), '#d35400', 18);
  }

  // ===== 描画: 寿司 =====
  function ellipse(x, y, rx, ry, fill, stroke, lw = 2) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function nigiriTopping(c0, c1) {
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-22, -14, 0, -13);
    ctx.quadraticCurveTo(24, -13, 25, -2);
    ctx.quadraticCurveTo(10, 4, -24, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -14, 0, 3);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = c1; ctx.lineWidth = 1; ctx.stroke();
  }
  function noriBand() {
    ctx.fillStyle = '#1f2d24';
    ctx.beginPath(); ctx.moveTo(-5, -13); ctx.lineTo(5, -13); ctx.lineTo(6, 13); ctx.lineTo(-6, 13); ctx.closePath(); ctx.fill();
  }

  function drawSushi(id, x, y, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (id === 'ikura' || id === 'uni') {
      // 軍艦
      ellipse(0, -8, 19, 6, '#fbf8ef', '#d8d0bd');
      rrect(-20, -8, 40, 22, 6); ctx.fillStyle = '#1f2d24'; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(-20, -2, 40, 3);
      if (id === 'ikura') {
        const pts = [[-12, -10], [-4, -12], [4, -11], [12, -10], [-8, -15], [0, -17], [8, -15], [-2, -21], [6, -20], [-10, -19]];
        pts.forEach(([px, py]) => {
          ellipse(px, py, 4.6, 4.6, '#ff5a1f', '#c23d10', 1);
          ellipse(px - 1.4, py - 1.4, 1.4, 1.4, 'rgba(255,255,255,0.85)');
        });
      } else {
        const lobes = [[-11, -11, -0.3], [-3, -14, 0.1], [6, -12, 0.3], [12, -10, 0.5], [0, -18, 0], [-8, -17, -0.2], [8, -17, 0.2]];
        lobes.forEach(([px, py, a]) => {
          ctx.save(); ctx.translate(px, py); ctx.rotate(a);
          ellipse(0, 0, 6.5, 3.8, '#f6a623', '#c97d0c', 1);
          ctx.strokeStyle = 'rgba(160,90,0,0.5)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
          ctx.restore();
        });
      }
    } else if (id === 'miso') {
      // 味噌汁（お椀）
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.bezierCurveTo(-20, 12, 20, 12, 22, -8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -8, 0, 10);
      g.addColorStop(0, '#a32020'); g.addColorStop(1, '#5e0f0f');
      ctx.fillStyle = g; ctx.fill();
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-7, 7, 14, 4);
      ellipse(0, -8, 22, 7, '#2a0b0b');
      ellipse(0, -8, 19, 5.5, '#b8792f');
      ellipse(-4, -9, 9, 2.5, 'rgba(255,230,180,0.35)');
      [[-9, -9], [5, -7], [10, -10]].forEach(([px, py]) => { ctx.fillStyle = '#fffaf0'; ctx.fillRect(px - 2.5, py - 2, 5, 4); });
      [[-2, -11], [-12, -7], [3, -6], [13, -8]].forEach(([px, py]) => ellipse(px, py, 1.8, 1.2, '#4caf50'));
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
      for (const sx of [-6, 4]) {
        ctx.beginPath(); ctx.moveTo(sx, -16); ctx.quadraticCurveTo(sx + 4, -21, sx, -26); ctx.quadraticCurveTo(sx - 4, -30, sx, -34); ctx.stroke();
      }
    } else if (id === 'california') {
      // カリフォルニアロール（裏巻き3切れ）
      [[-14, -2], [14, -2], [0, -9]].forEach(([px, py]) => {
        ellipse(px, py + 3, 11, 6, '#e8e1d0');
        ellipse(px, py, 11, 9, '#fbf8ef', '#d8d0bd', 1);
        for (let a = 0; a < Math.PI * 2; a += 0.55) ellipse(px + Math.cos(a) * 8.5, py + Math.sin(a) * 7, 1.4, 1.4, '#ff7a1a');
        ellipse(px, py, 5.5, 4.5, '#1f2d24');
        ellipse(px - 1.6, py, 2.4, 3, '#8bc34a');
        ellipse(px + 1.8, py - 0.5, 2.2, 2.6, '#ff6b6b');
        ellipse(px + 1.8, py + 1.2, 1.6, 1, '#ffffff');
      });
    } else {
      // 握り
      ellipse(0, 4, 20, 10, '#fbf8ef', '#d8d0bd');
      if (id === 'kazunoko') {
        nigiriTopping('#f9d55b', '#d9a91f');
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (let i = -18; i <= 18; i += 5) for (let j = -10; j <= -2; j += 4) ctx.fillRect(i + (j % 8 ? 2 : 0), j, 1.6, 1.6);
        noriBand();
      } else if (id === 'iwashi') {
        nigiriTopping('#5b7590', '#dfe7ee');
        ctx.strokeStyle = '#c9d6e2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-20, -5); ctx.quadraticCurveTo(0, -9, 22, -4); ctx.stroke();
        ctx.fillStyle = '#26394d';
        for (let i = -16; i <= 16; i += 8) ellipse(i, -9, 1.6, 1.2, '#26394d');
        // 生姜とネギ
        ellipse(0, -14, 6, 3, '#f5e1a4', '#d9c27a', 1);
        [[-3, -16], [2, -17], [4, -14]].forEach(([px, py]) => ellipse(px, py, 1.6, 1.6, '#7cb342'));
      } else if (id === 'anago') {
        nigiriTopping('#9c6233', '#5b3417');
        ctx.strokeStyle = 'rgba(40,20,5,0.55)'; ctx.lineWidth = 1.5;
        for (let i = -16; i <= 16; i += 8) { ctx.beginPath(); ctx.moveTo(i - 2, -12); ctx.lineTo(i + 3, -1); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-14, -10); ctx.quadraticCurveTo(0, -13, 14, -10); ctx.stroke();
        noriBand();
      } else {
        const colors = {
          maguro:  ['#c8102e', '#8e0b20'],
          hamachi: ['#f5dcc8', '#e7a0a0'],
          salmon:  ['#ff8a4c', '#e2622a'],
        }[id];
        nigiriTopping(colors[0], colors[1]);
        if (id === 'salmon') {
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
          for (let i = -14; i <= 14; i += 7) {
            ctx.beginPath(); ctx.moveTo(i - 3, -11); ctx.quadraticCurveTo(i + 2, -6, i - 1, 0); ctx.stroke();
          }
        } else if (id === 'hamachi') {
          ctx.strokeStyle = 'rgba(200,90,90,0.5)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-20, -6); ctx.quadraticCurveTo(0, -10, 22, -6); ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-14, -9); ctx.quadraticCurveTo(0, -12, 14, -9); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawPlate(sushi, x, y, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ellipse(0, 6, 32, 13, 'rgba(0,0,0,0.18)');
    ellipse(0, 2, 32, 13, sushi.plate);
    ellipse(0, 1, 25, 9, '#fdfdfd');
    ctx.restore();
    drawSushi(sushi.id, x, y - 4 * s, s * 0.95);
  }

  // ===== 描画: 背景・レーン =====
  function tracePath() {
    ctx.beginPath();
    ctx.moveTo(SEGS[0].ax, SEGS[0].ay);
    for (const g of SEGS) {
      if (g.type === 'line') ctx.lineTo(g.bx, g.by);
      else ctx.arc(g.cx, g.cy, TRACK.r, g.a0, g.a0 + Math.PI / 2);
    }
    ctx.closePath();
  }

  function drawBackground() {
    // 壁
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, '#f3e3c3'); g.addColorStop(1, '#e8cf9f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 205);
    // のれん風の帯
    ctx.fillStyle = '#a5462b'; ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = '#8c3a23';
    for (let x = 0; x < W; x += 120) ctx.fillRect(x + 118, 0, 4, 46);
    // 床
    ctx.fillStyle = '#c99a62'; ctx.fillRect(0, 205, W, FLOOR_BOTTOM - 205);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let y = 215; y < FLOOR_BOTTOM; y += 26) ctx.fillRect(0, y, W, 2);
    // 奥のカウンター
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(0, 188, W, 22);
    ctx.fillStyle = '#a0683a'; ctx.fillRect(0, 188, W, 6);
    // 手前のカウンター
    const cy = TRACK.yBot + 30;
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(0, cy, W, 20);
    ctx.fillStyle = '#a0683a'; ctx.fillRect(0, cy, W, 6);
  }

  function drawBelt() {
    ctx.save();
    ctx.lineJoin = 'round';
    tracePath(); ctx.strokeStyle = '#5d6168'; ctx.lineWidth = 66; ctx.stroke();
    tracePath(); ctx.strokeStyle = '#c7ccd3'; ctx.lineWidth = 56; ctx.stroke();
    tracePath(); ctx.strokeStyle = '#aeb4bc';
    ctx.setLineDash([3, SP / 2 - 3]); ctx.lineDashOffset = -offset;
    ctx.lineWidth = 54; ctx.stroke();
    ctx.restore();
    // 内側の板場
    ctx.save();
    const { x1, x2, yTop, yBot, r } = TRACK;
    rrect(x1 - r + 33, yTop + 33, x2 - x1 + 2 * r - 66, yBot - yTop - 66, 40);
    ctx.fillStyle = '#e9d6b4'; ctx.fill();
    ctx.strokeStyle = '#b48a55'; ctx.lineWidth = 3; ctx.stroke();
    // シャリ桶
    const D = DECO;
    ctx.save(); ctx.translate(D.okeX, D.okeY); ctx.scale(D.oke, D.oke);
    ellipse(0, 0, 70, 32, '#8a5a2b', '#5c3a1e', 3);
    ellipse(0, -5, 60, 24, '#fbf8ef');
    for (let i = 0; i < 7; i++) ellipse(-40 + i * 13, -7 + (i % 2) * 4, 5, 3, '#efe9d8');
    ctx.restore();
    // ネタケース
    rrect(D.caseX, D.caseY, D.caseW, D.caseH, 10); ctx.fillStyle = '#d6eef5'; ctx.fill(); ctx.strokeStyle = '#8fb3c0'; ctx.lineWidth = 3; ctx.stroke();
    SUSHI.forEach((s, i) => drawSushi(s.id, D.netaX + (i % 5) * D.netaDX, D.netaY + Math.floor(i / 5) * D.netaDY, D.neta));
    ctx.restore();
  }

  function drawChef() {
    const { x, y } = CHEF;
    const bob = chefShout > 0 ? Math.sin(chefShout * 20) * 2 : 0;
    ctx.save(); ctx.translate(x, y + bob);
    // 体
    rrect(-30, 8, 60, 40, 14); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#2c3e50'; ctx.fillRect(-30, 30, 60, 6);
    // 頭
    ellipse(0, -6, 20, 20, '#f6d3b3', '#d9a47a');
    // はちまき
    ctx.fillStyle = '#fff'; ctx.fillRect(-21, -20, 42, 8);
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2; ctx.strokeRect(-21, -20, 42, 8);
    // 顔
    ctx.fillStyle = '#2b1b10';
    if (chefShout > 0) {
      ctx.beginPath(); ctx.arc(-7, -5, 3, Math.PI, 0); ctx.arc(7, -5, 3, Math.PI, 0); ctx.lineWidth = 2; ctx.strokeStyle = '#2b1b10'; ctx.stroke();
      ellipse(0, 6, 6, 5, '#8e2b1d');
    } else {
      ellipse(-7, -4, 2.2, 2.6, '#2b1b10'); ellipse(7, -4, 2.2, 2.6, '#2b1b10');
      ctx.beginPath(); ctx.arc(0, 4, 6, 0.2, Math.PI - 0.2); ctx.strokeStyle = '#2b1b10'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    if (chefShout > 0) {
      const a = Math.min(1, chefShout * 3);
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = 'bold 20px sans-serif';
      const bw = Math.min(W - x - 36, Math.max(130, ctx.measureText(TX.shout).width + 30));
      rrect(x + 26, y - 58, bw, 36, 12); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#a5462b'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 34, y - 26); ctx.lineTo(x + 22, y - 14); ctx.lineTo(x + 50, y - 24); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fitText(TX.shout, x + 26 + bw / 2, y - 40, bw - 16, 20);
      ctx.restore();
    }
  }

  // ===== 描画: お客さん =====
  function drawCustomer(seat, overlay) {
    const c = seat.customer; if (!c) return;
    const top = seat.side === 'top';
    let dy = 0, alpha = 1;
    if (c.state === 'arriving') { const t = Math.min(1, c.anim / 0.45); dy = (1 - t) * 50; alpha = t; }
    if (c.state === 'leaving') { const t = Math.min(1, c.anim / 0.6); dy = t * 60; alpha = 1 - t; }
    const frac = c.patience / c.patienceMax;
    let face = 'happy';
    if (c.state === 'waiting' || c.state === 'arriving') face = frac > 0.5 ? 'happy' : frac > 0.25 ? 'plain' : 'angry';
    if (c.state === 'eating') face = 'eat';
    if (c.state === 'leaving') face = c.mood;

    const counterY = top ? 188 : TRACK.yBot + 30;
    const shake = face === 'angry' && c.state !== 'leaving' && !top ? Math.sin(performance.now() / 30) * 1.5 : 0;
    const x = seat.x + shake, y = (top ? 148 : TRACK.yBot + 82) + dy;
    if (!overlay) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    if (top) ctx.rect(0, 46, W, counterY - 46); else ctx.rect(0, counterY + 20, W, FLOOR_BOTTOM - counterY - 20);
    ctx.clip();
    // 体
    rrect(x - 36, y + 22, 72, 60, 22); ctx.fillStyle = c.shirt; ctx.fill();
    const skin = face === 'angry' ? blend(c.skin, '#ff6b6b', 0.35) : c.skin;
    if (top) {
      // 正面（奥の席）
      ellipse(x, y, 26, 27, skin, 'rgba(0,0,0,0.15)');
      ctx.fillStyle = c.hair;
      if (c.style === 0) { ctx.beginPath(); ctx.arc(x, y - 4, 27, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); }
      else if (c.style === 1) { ctx.beginPath(); ctx.arc(x, y - 2, 28, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.fillRect(x - 28, y - 4, 8, 34); ctx.fillRect(x + 20, y - 4, 8, 34); }
      else if (c.style === 2) { ctx.fillStyle = c.shirt; ctx.beginPath(); ctx.arc(x, y - 10, 26, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 4, y - 14, 38, 6); }
      else { for (let i = -2; i <= 2; i++) { ellipse(x + i * 10, y - 22 + Math.abs(i) * 3, 9, 9, c.hair); } }
      drawFace(x, y + 4, face, c.glasses);
    } else {
      // 後ろ姿（手前の席）
      ellipse(x - 26, y + 2, 5, 8, skin);
      ellipse(x + 26, y + 2, 5, 8, skin);
      ellipse(x, y, 26, 27, skin);
      if (c.style === 2) {
        ellipse(x, y + 4, 26, 23, c.hair);
        ctx.fillStyle = c.shirt; ctx.beginPath(); ctx.arc(x, y - 6, 27, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 6, y - 8, 12, 4);
      } else {
        ellipse(x, y - 2, 27, 27, c.hair);
        if (c.style === 1) { ctx.fillStyle = c.hair; rrect(x - 26, y, 52, 34, 12); ctx.fill(); }
        if (c.style === 3) { for (let i = -2; i <= 2; i++) ellipse(x + i * 10, y - 22 + Math.abs(i) * 3, 9, 9, c.hair); }
        ellipse(x - 8, y - 12, 7, 4, 'rgba(255,255,255,0.12)');
      }
      // 首
      ctx.fillStyle = skin; ctx.fillRect(x - 9, y + 22, 18, 6);
      if (face === 'eat') {
        // もぐもぐで頭がゆれる
        ellipse(x + 30, y - 18, 3, 3, 'rgba(255,255,255,0.8)');
      }
    }
    if (c.state === 'leaving' && c.mood === 'angry') {
      ctx.strokeStyle = '#999'; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.moveTo(x + i * 18, y - 28); ctx.quadraticCurveTo(x + i * 26, y - 40, x + i * 18, y - 50); ctx.stroke();
      }
    }
    ctx.restore();
    return;
    }

    // ここから下はレーンより手前に描く
    ctx.save(); ctx.globalAlpha = alpha;
    if (face === 'angry' && c.state !== 'leaving') {
      if (top) ellipse(x + 22, y - 18, 3, 5, '#5dade2');
      else drawAngerMark(x + 22, y - 22);
    }
    // 食べている寿司
    if (c.state === 'eating' && c.eating) {
      const t = Math.min(1, c.anim / 1.1);
      const beltY = top ? TRACK.yTop : TRACK.yBot;
      const mouthY = top ? y + 32 : counterY + 8;
      if (t < 0.25) {
        drawPlate(c.eating, x, beltY + (mouthY - beltY) * (t / 0.25), 0.8);
      } else {
        ctx.globalAlpha = alpha * (1 - (t - 0.25) / 0.75);
        drawSushi(c.eating.id, x, mouthY, 0.8 * (1 - (t - 0.25) * 0.6));
      }
    }
    ctx.restore();

    // 食べた皿の山
    if (c.plates > 0 && c.state !== 'leaving') {
      for (let i = 0; i < Math.min(c.plates, 6); i++) {
        ellipse(seat.x + 48, counterY + 12 - i * 5, 14, 5, '#ddd', '#999', 1);
      }
    }

    // 吹き出し（注文）
    if (c.state === 'waiting' || c.state === 'arriving') {
      ctx.save(); ctx.globalAlpha = alpha;
      const { bx, by } = bubblePos(seat, dy);
      rrect(bx - 46, by - 28, 92, 56, 14);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = face === 'angry' ? '#c0392b' : '#a5462b'; ctx.lineWidth = 3; ctx.stroke();
      // しっぽは席の位置を指す
      const tipX = seat.x, tipY = top ? by + 38 : TRACK.yBot - 34 + dy * 0.3;
      const baseX = Math.max(bx - 30, Math.min(bx + 30, tipX));
      ctx.beginPath(); ctx.moveTo(baseX - 8, by + 27); ctx.lineTo(tipX, tipY); ctx.lineTo(baseX + 8, by + 27); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = face === 'angry' ? '#c0392b' : '#a5462b'; ctx.lineWidth = 2;
      if (tipY > by + 38) ctx.stroke();
      drawSushi(c.order.id, bx, by + 2, c.order.id === 'miso' ? 0.85 : 1);
      // 待ち時間バー
      const bw = 76;
      ctx.fillStyle = '#eee'; ctx.fillRect(bx - bw / 2, by + 16, bw, 6);
      ctx.fillStyle = frac > 0.5 ? '#27ae60' : frac > 0.25 ? '#f39c12' : '#e74c3c';
      ctx.fillRect(bx - bw / 2, by + 16, bw * Math.max(0, frac), 6);
      ctx.restore();
    }
  }

  // 吹き出しの位置。手前の端の席はレーンの角に重なるので、内側へずらして一段上げる
  function bubblePos(seat, dy) {
    if (seat.side === 'top') return { bx: seat.x, by: 76 + dy * 0.3 };
    const { x1, x2, yBot, r } = TRACK;
    const minX = x1 + 46 - 2, maxX = x2 - 46 + 2;
    const bx = Math.max(minX, Math.min(maxX, seat.x));
    const by = (bx !== seat.x ? yBot - 132 : yBot - 72) + dy * 0.3;
    return { bx, by };
  }

  function drawAngerMark(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.arc(7, 7, 5, Math.PI, Math.PI * 1.5); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFace(x, y, face, glasses) {
    ctx.strokeStyle = '#2b1b10'; ctx.fillStyle = '#2b1b10'; ctx.lineWidth = 2.2;
    if (face === 'eat' || face === 'happy') {
      ctx.beginPath(); ctx.arc(x - 9, y - 4, 3.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 9, y - 4, 3.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (face === 'angry') {
      ctx.beginPath(); ctx.moveTo(x - 14, y - 11); ctx.lineTo(x - 5, y - 7); ctx.moveTo(x + 14, y - 11); ctx.lineTo(x + 5, y - 7); ctx.stroke();
      ellipse(x - 9, y - 3, 2.2, 2.6, '#2b1b10'); ellipse(x + 9, y - 3, 2.2, 2.6, '#2b1b10');
    } else {
      ellipse(x - 9, y - 4, 2.2, 2.6, '#2b1b10'); ellipse(x + 9, y - 4, 2.2, 2.6, '#2b1b10');
    }
    if (glasses) {
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x - 9, y - 4, 7, 0, Math.PI * 2); ctx.moveTo(x + 16, y - 4); ctx.arc(x + 9, y - 4, 7, 0, Math.PI * 2);
      ctx.moveTo(x - 2, y - 4); ctx.lineTo(x + 2, y - 4); ctx.stroke();
      ctx.lineWidth = 2.2;
    }
    if (face === 'eat') {
      const o = Math.abs(Math.sin(performance.now() / 90)) * 4 + 2;
      ellipse(x, y + 9, 5, o, '#8e2b1d');
      ellipse(x - 16, y + 4, 4, 2.5, 'rgba(255,120,120,0.5)'); ellipse(x + 16, y + 4, 4, 2.5, 'rgba(255,120,120,0.5)');
    } else if (face === 'happy') {
      ctx.beginPath(); ctx.arc(x, y + 5, 7, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (face === 'angry') {
      ctx.beginPath(); ctx.arc(x, y + 14, 6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(x - 5, y + 9); ctx.lineTo(x + 5, y + 9); ctx.stroke();
    }
  }

  function blend(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
    const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
    const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
    return `rgb(${r},${g},${bl})`;
  }

  // ===== 描画: 皿・ボタン・HUD =====
  function drawPlates() {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const p = slots[i]; if (!p) continue;
      const pos = posAt(slotPos(i));
      if (p.fly < 1) {
        const t = p.fly, e = 1 - (1 - t) * (1 - t);
        const x = p.from.x + (pos.x - p.from.x) * e;
        const y = p.from.y + (pos.y - p.from.y) * e - Math.sin(t * Math.PI) * 50;
        drawPlate(p.sushi, x, y, 0.8 + 0.2 * t);
      } else {
        drawPlate(p.sushi, pos.x, pos.y, 1);
      }
    }
  }

  function drawButtons() {
    ctx.fillStyle = '#5a3418'; ctx.fillRect(0, FLOOR_BOTTOM, W, H - FLOOR_BOTTOM);
    ctx.fillStyle = '#6e4220'; ctx.fillRect(0, FLOOR_BOTTOM, W, 8);
    for (const b of buttons) {
      const press = b.press > 0 ? 4 : 0;
      rrect(b.x, b.y + 6, b.w, b.h, 18); ctx.fillStyle = '#2e1a0b'; ctx.fill();
      rrect(b.x, b.y + press, b.w, b.h, 18);
      ctx.fillStyle = b.press > 0 ? '#fff3d6' : '#fdf6e6'; ctx.fill();
      ctx.strokeStyle = b.sushi.plate; ctx.lineWidth = 5; ctx.stroke();
      const cx = b.x + b.w / 2, cy = b.y + press;
      drawPlate(b.sushi, cx, cy + BTN.plateY, BTN.plate);
      ctx.fillStyle = '#3a2414'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const { lines, fs } = nameLayout(b);
      ctx.font = `bold ${fs}px sans-serif`;
      lines.forEach((t, k) => ctx.fillText(t, cx, cy + BTN.nameY + (k - (lines.length - 1) / 2) * (fs + 2)));
      ctx.fillStyle = '#a5462b'; ctx.font = `bold ${BTN.priceFont}px sans-serif`;
      ctx.fillText(TX.yen(b.sushi.price), cx, cy + BTN.priceY);
      if (!TOUCH) {
        const kr = BTN.key, kx = b.x + kr + 8;
        ellipse(kx, cy + kr + 8, kr, kr, '#e8d9bd');
        ctx.fillStyle = '#7a5a40'; ctx.font = 'bold 14px sans-serif';
        ctx.fillText(b.sushi.key, kx, cy + kr + 9);
      }
    }
  }

  // ボタンに入る大きさと行の分け方を決める（言語ごとに名前の長さが違うため）
  const nameCache = {};
  function nameLayout(b) {
    const key = b.sushi.id + (PORTRAIT ? 'p' : 'l');
    if (nameCache[key]) return nameCache[key];
    const maxW = b.w - 10, name = b.sushi.name;
    const width = (t, f) => { ctx.font = `bold ${f}px sans-serif`; return ctx.measureText(t).width; };
    const fitSize = (ls, f0) => { let f = f0; while (f > 9 && Math.max(...ls.map(t => width(t, f))) > maxW) f--; return f; };
    let best = { lines: [name], fs: fitSize([name], BTN.font) };
    const cands = [];
    if (PORTRAIT && b.sushi.lines) cands.push(b.sushi.lines);
    // 空白で 2 行に分ける（いちばん釣り合う位置）
    const words = name.split(' ');
    for (let i = 1; i < words.length; i++) cands.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    for (const ls of cands) {
      const f = fitSize(ls, BTN.font - 3);
      if (f > best.fs + 1) best = { lines: ls, fs: f };
    }
    return (nameCache[key] = best);
  }
  // 横幅に収まるようにフォントを小さくして書く
  function fitText(text, x, y, maxW, size) {
    let f = size;
    do { ctx.font = `bold ${f}px sans-serif`; f--; } while (ctx.measureText(text).width > maxW && f > 10);
    ctx.fillText(text, x, y);
  }

  function drawHUD() {
    ctx.save();
    const fs = PORTRAIT ? 19 : 22, gap = PORTRAIT ? 19 : 26, cr = PORTRAIT ? 8 : 10;
    ctx.textBaseline = 'middle'; ctx.font = `bold ${fs}px sans-serif`;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    fitText(TX.score(score), PORTRAIT ? 12 : 20, 23, PORTRAIT ? 178 : 300, fs);
    ctx.textAlign = 'center';
    const left = Math.max(0, GAME_TIME - elapsed);
    ctx.fillStyle = left < 10 ? '#ffd166' : '#fff';
    fitText(TX.time(Math.ceil(left)), PORTRAIT ? 254 : W / 2, 23, PORTRAIT ? 136 : 240, fs);
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
    ctx.fillText(TX.angry, W - 20 - ANGRY_LIMIT * gap - 2, 23);
    for (let i = 0; i < ANGRY_LIMIT; i++) {
      ellipse(W - 20 - cr - i * gap, 23, cr, cr, i < angryCount ? '#e74c3c' : 'rgba(255,255,255,0.25)');
    }
    // 一時停止ボタン（BGM の切り替えは一時停止画面で）
    const bb = BGM_BTN;
    rrect(bb.x, bb.y, bb.w, bb.h, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
    ctx.fillStyle = '#fff';
    const px = bb.x + bb.w / 2, py = bb.y + bb.h / 2;
    ctx.fillRect(px - 8, py - 8, 5, 16); ctx.fillRect(px + 3, py - 8, 5, 16);
    ctx.restore();
  }

  function drawPopups() {
    for (const p of popups) {
      const a = 1 - p.t / 1.2;
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = `bold ${p.size}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fff';
      const y = p.y - p.t * 40;
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, y);
      ctx.restore();
    }
  }

  function render() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    if (state === 'title') { offset = mod((offset || 0) + 0.6, L); }
    SEATS.forEach(s => drawCustomer(s, false));
    drawBelt();
    drawChef();
    if (slots) drawPlates();
    SEATS.forEach(s => drawCustomer(s, true));
    drawButtons();
    if (state !== 'title') drawHUD();
    if (popups) drawPopups();
    if (wrongFlash > 0) {
      ctx.fillStyle = `rgba(120,120,120,${wrongFlash * 0.4})`; ctx.fillRect(0, 0, W, FLOOR_BOTTOM);
    }
  }

  // ===== ループ =====
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'playing') update(dt);
    else if (state === 'closing') updateClosing(dt);
    else if (state === 'revive') updateRevive(dt);
    render();
    updateBanner();
    requestAnimationFrame(frame);
  }

  // ===== 入力 =====
  function pressButton(b) {
    b.press = 0.12;
    serve(b.sushi);
  }
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    const bb = BGM_BTN;
    if (state === 'playing' && x >= bb.x - 6 && x <= bb.x + bb.w + 6 && y >= 0 && y <= bb.y + bb.h + 6) { pauseGame(); return; }
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { pressButton(b); return; }
    }
  });
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    const b = buttons.find(b => b.sushi.key === e.key);
    if (b) pressButton(b);
    if (e.key === 'Enter' || e.key === ' ') {
      if (state === 'title' && !titleEl.classList.contains('hidden')) { audio(); withInterstitial(start); }
      else if (state === 'result') { audio(); withInterstitial(start); }
    }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
    }
    if (e.key === 'm' || e.key === 'M') { audio(); BGM.toggle(); updateBgmLabel(); }
  });
  // 裏に回ったら一時停止して音を止める（広告の表示中は広告側が音を止めている）
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (document.hidden) {
      if (state === 'playing') pauseGame();
      Sound.suspend();
    } else if (!Ads.showing) {
      Sound.resume();
    }
  });

  // ===== 画面遷移 =====
  const titleEl = document.getElementById('title');
  const resultEl = document.getElementById('result');
  const $ = id => document.getElementById(id);
  const VIEWS = ['title', 'howtoView', 'rankView', 'pause', 'revive', 'result'];
  function show(id) { VIEWS.forEach(v => $(v).classList.toggle('hidden', v !== id)); }
  function start() {
    audio();
    reset();
    state = 'playing';
    BGM.start(bgmTempo);
    if (actx) actx.resume();
    last = performance.now();
    show(null);
  }
  function endGame() {
    state = 'result';
    show(null);
    const closed = angryCount >= ANGRY_LIMIT;
    BGM.stop();
    BGM.jingle(!closed);
    document.getElementById('resultTitle').textContent = closed ? TX.closed : TX.done;
    // 金額だけ大きく見せる
    const line = $('resultScoreLine');
    line.textContent = '';
    const parts = fmt(D.score, { y: '\u0000' }).split('\u0000');
    const big = document.createElement('span'); big.textContent = yen(score);
    line.append(parts[0], big, parts[1] || '');
    document.getElementById('resultDetail').textContent = TX.detail(served, maxCombo, angryCount, wasted) + (revives ? TX.revives(revives) : '');
    document.getElementById('resultRank').textContent = TX.rank(Ranking.title(score));
    shareMsg.textContent = '';
    // ランキング
    const place = Ranking.placeOf(score);
    if (place) {
      $('newrec').textContent = TX.newrec(place);
      nameInput.value = Ranking.lastName();
      entryEl.classList.remove('hidden');
      rankBox.textContent = '';
    } else {
      entryEl.classList.add('hidden');
      Ranking.render(rankBox);
    }
    resultEl.classList.remove('hidden');
    if (place) setTimeout(() => nameInput.focus(), 300);
  }
  const Ranking = window.SushiRanking;
  const entryEl = document.getElementById('entry');
  const nameInput = document.getElementById('nameInput');
  const rankBox = document.getElementById('rankBox');
  entryEl.addEventListener('submit', e => {
    e.preventDefault();
    if (entryEl.classList.contains('hidden')) return;
    const rec = Ranking.add({ name: nameInput.value, score, served, combo: maxCombo });
    nameInput.blur();
    entryEl.classList.add('hidden');
    Ranking.render(rankBox, { highlight: rec.id });
    updateBest();
  });
  function updateBest() {
    const b = Ranking.best();
    document.getElementById('bestScore').textContent = b ? TX.best(b) : '';
  }
  updateBest();

  // ===== シェア =====
  const shareMsg = document.getElementById('shareMsg');
  const shareText = () => TX.shareText(score, Ranking.title(score), revives);
  const openWin = url => window.open(url, '_blank', 'noopener');
  document.getElementById('shareX').addEventListener('click', () => {
    openWin('https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText()) + '&url=' + encodeURIComponent(SHARE_URL));
  });
  document.getElementById('shareLine').addEventListener('click', () => {
    openWin('https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(SHARE_URL) + '&text=' + encodeURIComponent(shareText()));
  });
  const moreBtn = document.getElementById('shareMore');
  moreBtn.addEventListener('click', async () => {
    const text = shareText();
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text, url: SHARE_URL }); } catch (e) { /* キャンセル */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(text + '\n' + SHARE_URL);
      shareMsg.textContent = TX.copied;
    } catch (e) {
      shareMsg.textContent = TX.copyFail;
    }
  });

  // ===== HTML の英語化 =====
  document.title = TX.title;
  document.querySelectorAll('[data-i18n]').forEach(el => { if (D.html[el.dataset.i18n] !== undefined) el.innerHTML = D.html[el.dataset.i18n]; });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { if (D.html[el.dataset.i18nPh]) el.placeholder = D.html[el.dataset.i18nPh]; });
  // サイトのページとプライバシーポリシーは日本語・英語だけなので、日本語以外は英語版へ
  if (LANG !== 'ja') document.querySelectorAll('[data-en-href]').forEach(el => { el.href = el.dataset.enHref; });
  // 言語の切り替え（タイトル画面）
  const langSel = document.getElementById('langSel');
  (window.SushiLang ? window.SushiLang.SUPPORTED : ['ja', 'en']).forEach(code => {
    if (!LANGS[code]) return;
    const o = document.createElement('option');
    o.value = code; o.textContent = LANGS[code].name;
    if (code === LANG) o.selected = true;
    langSel.appendChild(o);
  });
  langSel.addEventListener('change', () => {
    if (window.SushiLang) window.SushiLang.save(langSel.value);
    const u = new URL(location.href); u.searchParams.set('lang', langSel.value); location.href = u.href;
  });
  // 共有メニューが使えない環境では「リンクをコピー」に
  if (!navigator.share) moreBtn.textContent = D.html.copyLink;
  // ===== 音（広告の表示中や一時停止中は止める） =====
  window.Sound = {
    suspend() { if (actx) actx.suspend(); },
    resume() { if (actx && !document.hidden && state !== 'paused') actx.resume(); },
  };

  // ===== アプリ（Android / Capacitor）のときだけ使う機能 =====
  // Web 版では Capacitor がないので何もしない
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const plugin = name => (NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins[name] : null);
  const Ads = window.Ads || { available: false, canReward: false, showing: false, initDone: Promise.resolve(), showInterstitial: async () => {}, showRewarded: async () => 'unavailable', setBanner() {}, showPrivacyOptions: async () => {} };
  document.body.classList.add(NATIVE ? 'app' : 'web');

  // 全画面広告：「開店する（トップ・あそびかたから）」「トップに戻る（あそびかた・ポーズ・結果から）」
  // 「ポーズからの再開」「結果画面のもう一度」のたびに、毎回出す
  let adBusy = false;
  async function withInterstitial(next) {
    if (adBusy) return;
    if (Ads.available) {
      adBusy = true;
      await Ads.showInterstitial(3000);
      adBusy = false;
    }
    next();
  }
  function goTop() {
    BGM.stop();
    state = 'title';
    SEATS.forEach(s => s.customer = null);
    popups = []; wrongFlash = 0; chefShout = 0;
    setupTitleDeco();
    updateBest();
    show('title');
  }

  // 一時停止
  const bgmBtn = $('bgmBtn');
  function updateBgmLabel() { bgmBtn.textContent = TX.bgm(BGM.enabled); }
  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    Sound.suspend();
    updateBgmLabel();
    show('pause');
  }
  function resumeGame() {
    if (state !== 'paused') return;
    audio();
    withInterstitial(() => {
      if (state !== 'paused') return;
      state = 'playing';
      show(null);
      last = performance.now();
      Sound.resume();
    });
  }
  $('resumeBtn').addEventListener('click', resumeGame);
  bgmBtn.addEventListener('click', () => { BGM.toggle(); updateBgmLabel(); });
  $('pauseTop').addEventListener('click', () => { audio(); withInterstitial(goTop); });

  // 開店・もう一度
  $('startBtn').addEventListener('click', () => { audio(); withInterstitial(start); });
  $('howtoPlay').addEventListener('click', () => { audio(); withInterstitial(start); });
  $('retryBtn').addEventListener('click', () => { audio(); withInterstitial(start); });
  $('resultTop').addEventListener('click', () => { audio(); withInterstitial(goTop); });

  // あそびかた・ランキング（アプリ内の画面）
  $('howtoBtn').addEventListener('click', () => show('howtoView'));
  $('howtoBack').addEventListener('click', () => { audio(); withInterstitial(goTop); });
  $('rankBtn').addEventListener('click', () => { Ranking.render($('rankViewBox')); show('rankView'); });
  $('rankBack').addEventListener('click', () => show('title'));

  // ===== リワード広告のチート：怒って帰ったお客さんを呼び戻す（アプリのみ・1 ゲーム 3 回まで） =====
  // 5 人目を怒らせて閉店になるときだけ案内する。最後まで見たら、そのお客さんが戻ってきて営業を続けられる
  const REVIVE_DELAY = 2.5;   // 帰っていく様子を見届けてから出す
  const REVIVE_WAIT = 6;      // 何もしなければ自動で閉店
  const REVIVE_MAX = 3;
  let closingT = 0, reviveT = 0, reviveBusy = false;
  function canRevive() { return Ads.canReward && revives < REVIVE_MAX && lastAngry; }
  function updateClosing(dt) {
    // 帰っていくお客さんのアニメーションとポップアップだけ進める
    for (const seat of SEATS) {
      const c = seat.customer; if (!c || c.state !== 'leaving') continue;
      c.anim += dt;
      if (c.anim > 0.6) seat.customer = null;
    }
    popups.forEach(p => p.t += dt);
    popups = popups.filter(p => p.t < 1.2);
    closingT -= dt;
    if (closingT <= 0) showRevive();
  }
  function showRevive() {
    state = 'revive';
    reviveT = REVIVE_WAIT; reviveBusy = false;
    $('reviveNote').textContent = TX.reviveNote(REVIVE_MAX - revives);
    $('reviveWatch').disabled = false;
    $('reviveWatch').textContent = TX.reviveWatch;
    $('reviveSkip').textContent = TX.reviveSkip(REVIVE_WAIT);
    show('revive');
  }
  function updateRevive(dt) {
    if (reviveBusy) return;
    reviveT -= dt;
    $('reviveSkip').textContent = TX.reviveSkip(Math.max(0, Math.ceil(reviveT)));
    if (reviveT <= 0) endGame();
  }
  $('reviveSkip').addEventListener('click', () => { if (state === 'revive' && !reviveBusy) endGame(); });
  $('reviveWatch').addEventListener('click', async () => {
    if (state !== 'revive' || reviveBusy) return;
    reviveBusy = true;
    $('reviveWatch').disabled = true;
    $('reviveWatch').textContent = TX.reviveLoading;
    const result = await Ads.showRewarded();
    if (state !== 'revive') return;
    if (result === 'unavailable') {
      $('reviveNote').textContent = TX.reviveFail;
      setTimeout(() => { if (state === 'revive') endGame(); }, 2000);
      return;
    }
    if (result !== 'rewarded') { endGame(); return; }
    // 最後に怒って帰ったお客さんが、同じ席に同じ注文で戻ってくる
    const c = lastAngry, seat = c.seat;
    if (!seat.customer || seat.customer === c) {
      seat.customer = c;
      Object.assign(c, { state: 'arriving', anim: 0, patience: c.patienceMax, mood: 'happy' });
      addPopup(seat.x, popY(seat), TX.revived, '#27ae60', 24);
    }
    angryCount--; revives++; lastAngry = null;
    state = 'playing';
    show(null);
    last = performance.now();
    Sound.resume();
  });

  // ===== バナー広告：トップ・あそびかた・ポーズ・結果画面だけ（プレイ中はボタンと重なるので出さない） =====
  function updateBanner() {
    if (!Ads.available) return;
    const vis = id => !$(id).classList.contains('hidden');
    Ads.setBanner(!adBusy && (vis('title') || vis('howtoView') || state === 'paused' || state === 'result'));
  }

  // Android の戻るボタン：プレイ中はポーズ（ポーズ中なら再開）、トップと結果画面ではアプリを閉じる
  if (plugin('App')) {
    plugin('App').addListener('backButton', () => {
      if (adBusy || Ads.showing) return;
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
      else if (state === 'revive') { if (!reviveBusy) endGame(); }
      else if (state === 'closing') { /* 少し待つ */ }
      else if (!$('howtoView').classList.contains('hidden')) withInterstitial(goTop);
      else if (!$('rankView').classList.contains('hidden')) show('title');
      else plugin('App').exitApp();
    });
  }

  // アプリのシェア：Android の共有メニューを出す
  $('shareApp').addEventListener('click', async () => {
    const Share = plugin('Share');
    if (!Share) return;
    try { await Share.share({ title: document.title, text: shareText(), url: SHARE_URL, dialogTitle: TX.shareDialog }); } catch (e) { /* キャンセル */ }
  });

  // テスト・ストア画像の撮影用：待っているお客さんの注文（キー）を返す
  window.SushiTest = {
    orders: () => SEATS.map(s => s.customer).filter(c => c && (c.state === 'waiting' || c.state === 'arriving')).map(c => c.order.key),
  };

  // トップ画面の下に、バージョン（アプリ版）・プライバシーポリシー・広告の設定（EU など）を出す
  if (window.APP_VERSION && window.APP_VERSION !== 'dev') $('buildInfo').textContent = window.APP_VERSION + ' ｜';
  Ads.initDone.then(() => { if (Ads.privacyOptionsRequired) $('adPrivacy').hidden = false; });
  $('adPrivacyLink').addEventListener('click', e => { e.preventDefault(); Ads.showPrivacyOptions(); });

  // タイトル画面用の飾り
  slots = new Array(SLOT_COUNT).fill(null);
  offset = 0;
  function setupTitleDeco() {
    slots = new Array(SLOT_COUNT).fill(null);
    SUSHI.forEach((s, n) => { slots[Math.floor(n * SLOT_COUNT / SUSHI.length)] = { sushi: s, fly: 1, dist: 0 }; });
  }
  setupTitleDeco();
  layoutReady = true;
  requestAnimationFrame(frame);
})();
