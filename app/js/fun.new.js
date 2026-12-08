// ======================== 趣味系统：段位/积分/连胜/徽章/皮肤/特效 ========================
// 数据全部存本地 localStorage xq_fun_v1，完全离线。
window.XQFun = (function () {
  'use strict';

  var KEY = 'xq_fun_v1';

  // ---------- 静态配置 ----------
  var RANKS = [
    { n: '棋童', min: 0, c: '#8d9aae' },
    { n: '棋生', min: 100, c: '#5cab7a' },
    { n: '棋士', min: 240, c: '#3fa7d6' },
    { n: '棋师', min: 420, c: '#4f8ef7' },
    { n: '大棋师', min: 640, c: '#a06bf0' },
    { n: '名手', min: 900, c: '#f0a13c' },
    { n: '国手', min: 1200, c: '#f0625a' },
    { n: '棋圣', min: 1550, c: '#ffd54a' }
  ];

  var SKIN_P = [
    { id: 'classic', n: '经典木纹', req: null },
    { id: 'moonyu',  n: '墨玉',    req: '累计胜 3 局',   t: function (s) { return s.wins >= 3; } },
    { id: 'candy',   n: '糖果',    req: '连胜 2 局',     t: function (s) { return s.bestStreak >= 2; } },
    { id: 'chijin',  n: '赤金',    req: '段位达「棋师」', t: function (s) { return s.maxRankIdx >= 3; } },
    { id: 'neon',    n: '霓虹',    req: '段位达「名手」', t: function (s) { return s.maxRankIdx >= 5; } }
  ];
  var SKIN_B = [
    { id: 'classic', n: '默认棋盘', req: null },
    { id: 'bamboo',  n: '竹林',    req: '累计吃子 15 次', t: function (s) { return s.caps >= 15; } },
    { id: 'night',   n: '夜战',    req: '连胜 3 局',      t: function (s) { return s.bestStreak >= 3; } },
    { id: 'ice',     n: '冰雪',    req: '段位达「棋士」', t: function (s) { return s.maxRankIdx >= 2; } },
    { id: 'dojo',    n: '道场',    req: '段位达「大棋师」', t: function (s) { return s.maxRankIdx >= 4; } }
  ];
  var BADGES = [
    { id: 'firstwin',    n: '首胜',     d: '赢得第一局',        icon: '🏆', t: function (s) { return s.wins >= 1; } },
    { id: 'streak3',     n: '三连胜',   d: '连胜 3 局',         icon: '🔥', t: function (s) { return s.bestStreak >= 3; } },
    { id: 'streak5',     n: '五连胜',   d: '连胜 5 局',         icon: '⚡', t: function (s) { return s.bestStreak >= 5; } },
    { id: 'streak10',    n: '十连胜',   d: '连胜 10 局',        icon: '💫', t: function (s) { return s.bestStreak >= 10; } },
    { id: 'carhunter',   n: '吃车高手', d: '累计吃车 10 个',    icon: '🛡', t: function (s) { return (s.capByType.chariot || 0) >= 10; } },
    { id: 'cannonfire',  n: '炮火连天', d: '炮累计吃子 8 个',   icon: '💣', t: function (s) { return (s.capByType.cannon || 0) >= 8; } },
    { id: 'horsey',      n: '马踏连营', d: '马累计吃子 8 个',   icon: '🐎', t: function (s) { return (s.capByType.horse || 0) >= 8; } },
    { id: 'checkmaster', n: '将军达人', d: '累计将军 30 次',    icon: '📯', t: function (s) { return s.checks >= 30; } },
    { id: 'veteran',     n: '百战老兵', d: '累计 50 局',        icon: '🎖', t: function (s) { return s.games >= 50; } },
    { id: 'risingstar',  n: '新星',     d: '段位达「棋师」',    icon: '⭐', t: function (s) { return s.maxRankIdx >= 3; } },
    { id: 'godhand',     n: '妙手偶得', d: '单局吃子 10 个',    icon: '✨', t: function (s) { return s.bestGameCaps >= 10; } },
    { id: 'legend',      n: '棋圣传说', d: '段位达「棋圣」',    icon: '👑', t: function (s) { return s.maxRankIdx >= 7; } }
  ];

  // ---------- 状态 ----------
  function defaultState() {
    return {
      pts: 0, streak: 0, bestStreak: 0,
      games: 0, wins: 0, losses: 0,
      caps: 0, capByType: {}, checks: 0,
      bestGameCaps: 0, curGameCaps: 0,
      badges: {},            // id -> ts
      rankIdx: 0, maxRankIdx: 0,
      skinP: 'classic', skinB: 'classic',
      curve: []              // {t, pts}
    };
  }
  var S = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        var d = defaultState();
        for (var k in d) if (s[k] === undefined) s[k] = d[k];
        return s;
      }
    } catch (e) {}
    return defaultState();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }

  function rankIdxOf(pts) {
    var idx = 0;
    for (var i = 0; i < RANKS.length; i++) if (pts >= RANKS[i].min) idx = i;
    return idx;
  }
  function rank() { return RANKS[Math.min(S.rankIdx, RANKS.length - 1)]; }
  function nextRank() { return S.rankIdx + 1 < RANKS.length ? RANKS[S.rankIdx + 1] : null; }

  // ---------- 皮肤 ----------
  function skinUnlocked(list, id) {
    var item = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
    if (!item) return false;
    return !item.t || item.t(S);
  }
  function applySkins() {
    document.body.dataset.skinP = skinUnlocked(SKIN_P, S.skinP) ? S.skinP : 'classic';
    document.body.dataset.skinB = skinUnlocked(SKIN_B, S.skinB) ? S.skinB : 'classic';
  }
  function setSkin(kind, id) {
    var list = kind === 'P' ? SKIN_P : SKIN_B;
    if (!skinUnlocked(list, id)) {
      var item = null;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
      return { ok: false, reason: '未解锁：' + (item ? item.req : id) };
    }
    if (kind === 'P') S.skinP = id; else S.skinB = id;
    save(); applySkins(); syncSelects();
    return { ok: true };
  }

  // ---------- 段位 UI（主界面徽章） ----------
  function updateRankPill() {
    var p = document.getElementById('rankPill');
    if (!p) return;
    var r = rank();
    p.textContent = r.n + ' · ' + (1000 + S.pts);
    p.style.color = r.c;
    p.style.borderColor = r.c;
  }

  // ---------- 特效 ----------
  function fxAt(cls, row, col, ttl, txt) {
    var layer = document.getElementById('piecesLayer');
    if (!layer || typeof getPosPercent !== 'function') return;
    var pos = getPosPercent(col, row);
    var d = document.createElement('div');
    d.className = 'fx ' + cls;
    d.style.left = pos.left + '%';
    d.style.top = pos.top + '%';
    if (txt) d.textContent = txt;
    layer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, ttl || 700);
  }

  var TYPE_FX = {
    chariot:  ['fx-slash', 700],
    horse:    ['fx-hoof',  800],
    cannon:   ['fx-boom',  650],
    soldier:  ['fx-dust',  500],
    advisor:  ['fx-seal',  600],
    elephant: ['fx-seal',  600],
    king:     ['fx-gold',  800]
  };

  function playMoveFx(code, captured, toRow, toCol) {
    var info = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[code] : null;
    if (!info) return;
    var fx = TYPE_FX[info.type] || ['fx-dust', 500];
    fxAt(fx[0], toRow, toCol, fx[1]);
    if (captured) {
      fxAt('fx-smash', toRow, toCol, 800);
      // 屏幕轻震
      document.body.classList.add('fx-shake');
      setTimeout(function () { document.body.classList.remove('fx-shake'); }, 350);
    }
  }

  function playCheckFx(checkedColor) {
    var b = window.game.board;
    var kingCode = checkedColor === 'red' ? 'r_j' : 'b_j';
    for (var r = 0; r < 10; r++) for (var c = 0; c < 9; c++) {
      if (b[r][c] === kingCode) {
        fxAt('fx-checkring', r, c, 1200);
        break;
      }
    }
    document.body.classList.add('fx-checkpulse');
    setTimeout(function () { document.body.classList.remove('fx-checkpulse'); }, 700);
  }

  // ---------- 走子钩子 ----------
  function onMove(code, captured, inCheck, toRow, toCol) {
    try {
      playMoveFx(code, captured, toRow, toCol);
      var g = window.game;
      if (g.aiRed && g.aiBlack) return;            // AI 自对弈不记
      var info = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[code] : null;
      if (!info) return;
      if (typeof isAIControlled === 'function' && isAIControlled(info.color)) return; // 只记人的战绩
      if (captured) {
        S.caps++;
        S.curGameCaps++;
        var t = info.type;
        S.capByType[t] = (S.capByType[t] || 0) + 1;
        if (S.curGameCaps > S.bestGameCaps) S.bestGameCaps = S.curGameCaps;
        save();
      }
      if (inCheck) {
        S.checks++;
        save();
        playCheckFx(g.checkedColor || g.currentPlayer);
      }
    } catch (e) {}
  }

  function onNewGame() { S.curGameCaps = 0; save(); }

  // ---------- 结算钩子 ----------
  function onEnd(winner, reason) {
    try {
      var g = window.game;
      if (g.aiRed && g.aiBlack) return;   // AI 对弈不计
      if (!g.aiRed && !g.aiBlack) return; // 人人对战暂不计入段位
      var humanColor = g.aiRed ? 'black' : 'red';
      var win = winner === humanColor;
      var diff = g.aiDifficulty || 2;

      var delta;
      if (win) {
        delta = 10 + diff * 3 + Math.min(S.streak, 5) * 2;
        S.pts += delta;
        S.streak++;
        S.wins++;
        if (S.streak > S.bestStreak) S.bestStreak = S.streak;
      } else {
        delta = -(6 + diff * 2);
        S.pts += delta;
        S.streak = 0;
        S.losses++;
      }
      S.games++;
      var oldRankIdx = S.rankIdx;
      S.rankIdx = rankIdxOf(S.pts);
      if (S.rankIdx > S.maxRankIdx) S.maxRankIdx = S.rankIdx;
      S.curve.push({ t: Date.now(), pts: S.pts });
      if (S.curve.length > 240) S.curve = S.curve.slice(-240);

      // 解锁检测
      var unlockedBadges = [], unlockedSkins = [];
      BADGES.forEach(function (b) {
        if (!S.badges[b.id] && b.t(S)) { S.badges[b.id] = Date.now(); unlockedBadges.push(b); }
      });
      SKIN_P.concat(SKIN_B).forEach(function (k) {
        if (k.t && k.t(S) && !S['seen_' + k.id]) {
          S['seen_' + k.id] = 1;
          unlockedSkins.push({ n: k.n, kind: SKIN_P.indexOf(k) >= 0 ? '棋子皮肤' : '棋盘皮肤' });
        }
      });
      var rankUp = S.rankIdx > oldRankIdx;
      save();
      applySkins();
      updateRankPill();
      showVictory(win, delta, unlockedBadges, unlockedSkins, rankUp, reason);
    } catch (e) {}
  }

  // ---------- 赢棋/输棋全屏特效 ----------
  function showVictory(win, delta, badges, skins, rankUp, reason) {
    var ov = document.createElement('div');
    ov.className = 'winfx ' + (win ? 'winfx-win' : 'winfx-lose');
    var html = '';
    if (win) {
      var conf = '';
      for (var i = 0; i < 70; i++) {
        conf += '<span class="winfx-conf" style="left:' + (Math.random() * 100) +
          '%;--d:' + (Math.random() * 1.2) + 's;--r:' + (Math.random() * 720 - 360) +
          'deg;--c:' + ['#f7d154', '#f0625a', '#4f8ef7', '#5cab7a', '#a06bf0'][i % 5] +
          ';--w:' + (6 + Math.random() * 8) + 'px"></span>';
      }
      html += conf;
    }
    var title = win ? (reason === 'resign' ? '对手认输！' : (reason === 'stalemate' ? '困毙获胜！' : '将死获胜！')) : '惜败，再接再厉';
    html += '<div class="winfx-card">';
    html += '<div class="winfx-big">' + (win ? '胜' : '负') + '</div>';
    html += '<div class="winfx-sub">' + title + '</div>';
    html += '<div class="winfx-pts ' + (delta >= 0 ? 'up' : 'down') + '">积分 ' + (delta >= 0 ? '+' : '') + delta +
            (S.streak > 1 ? ' · 🔥 连胜×' + S.streak : '') + '</div>';
    if (rankUp) {
      html += '<div class="winfx-rankup">⬆ 晋升 ' + rank().n + '！</div>';
    }
    if (badges.length) {
      html += '<div class="winfx-locks">' + badges.map(function (b) {
        return '<span class="winfx-badge">' + b.icon + ' 获得徽章「' + b.n + '」</span>';
      }).join('') + '</div>';
    }
    if (skins.length) {
      html += '<div class="winfx-locks">' + skins.map(function (k) {
        return '<span class="winfx-skin">🎁 解锁' + k.kind + '「' + k.n + '」</span>';
      }).join('') + '</div>';
    }
    html += '<div class="winfx-tip">点任意处继续</div></div>';
    ov.innerHTML = html;
    document.body.appendChild(ov);
    function dismiss() {
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      ov.removeEventListener('click', dismiss);
    }
    ov.addEventListener('click', dismiss);
    setTimeout(dismiss, 6000);
  }

  // ---------- 设置面板皮肤选择 ----------
  function syncSelects() {
    ['skinPSel', 'skinBSel'].forEach(function (id) {
      var sel = document.getElementById(id);
      if (!sel) return;
      var list = id === 'skinPSel' ? SKIN_P : SKIN_B;
      if (!sel.dataset.built) {
        sel.innerHTML = list.map(function (k) {
          return '<option value="' + k.id + '">' + k.n + (k.req ? ' 🔒' : '') + '</option>';
        }).join('');
        sel.dataset.built = '1';
        sel.addEventListener('change', function () {
          var res = setSkin(id === 'skinPSel' ? 'P' : 'B', sel.value);
          if (!res.ok) {
            sel.value = id === 'skinPSel' ? S.skinP : S.skinB;
            toast(res.reason);
          } else {
            toast('已切换：' + sel.options[sel.selectedIndex].text);
          }
        });
      }
      // 刷新锁定标记
      Array.prototype.forEach.call(sel.options, function (opt, i) {
        var k = list[i];
        opt.textContent = k.n + (k.req && !skinUnlocked(list, k.id) ? ' 🔒' : '');
        opt.disabled = !!k.req && !skinUnlocked(list, k.id);
      });
      sel.value = (id === 'skinPSel') ? document.body.dataset.skinP : document.body.dataset.skinB;
    });
  }

  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('funToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'funToast';
      t.className = 'fun-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // ---------- 对外 API ----------
  function api() {
    return {
      state: S,
      rank: rank(), nextRank: nextRank(),
      rankName: function (i) { return RANKS[Math.min(i, RANKS.length - 1)].n; },
      rankColor: function (i) { return RANKS[Math.min(i, RANKS.length - 1)].c; },
      ranks: RANKS,
      badges: BADGES.map(function (b) { return { id: b.id, n: b.n, d: b.d, icon: b.icon, earned: !!S.badges[b.id], ts: S.badges[b.id] || 0 }; }),
      skinsP: SKIN_P.map(function (k) { return { id: k.id, n: k.n, req: k.req, unlocked: skinUnlocked(SKIN_P, k.id) }; }),
      skinsB: SKIN_B.map(function (k) { return { id: k.id, n: k.n, req: k.req, unlocked: skinUnlocked(SKIN_B, k.id) }; }),
      curP: document.body.dataset.skinP, curB: document.body.dataset.skinB,
      setSkin: setSkin,
      toast: toast
    };
  }

  // ---------- 初始化 ----------
  applySkins();
  updateRankPill();
  syncSelects();

  return {
    onMove: onMove,
    onEnd: onEnd,
    onNewGame: onNewGame,
    api: api,
    toast: toast,
    refreshUI: function () { applySkins(); updateRankPill(); syncSelects(); }
  };
})();
