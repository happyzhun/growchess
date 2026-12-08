// ======================== 趣味系统：段位/积分/连胜/徽章/皮肤/特效/个人档案 ========================
// 数据全部存本地 localStorage xq_fun_v1，完全离线。
// 特效设计参考 juicy-game-feel 方法论：impact frame（全屏冲击闪）、speed lines（速度线）、
// screen shake with rotation、大号拟声字 slam、afterimage 残影。大事件大特效，普通走子中等特效。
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
    { id: 'neon',    n: '霓虹',    req: '段位达「名手」', t: function (s) { return s.maxRankIdx >= 5; } },
    { id: 'army',    n: '军阵人偶', req: '累计胜 3 局',   t: function (s) { return s.wins >= 3; } }
  ];
  var SKIN_B = [
    { id: 'classic', n: '默认棋盘', req: null },
    { id: 'bamboo',  n: '竹林',    req: '累计吃子 15 次', t: function (s) { return s.caps >= 15; } },
    { id: 'night',   n: '夜战',    req: '连胜 3 局',      t: function (s) { return s.bestStreak >= 3; } },
    { id: 'ice',     n: '冰雪',    req: '段位达「棋士」', t: function (s) { return s.maxRankIdx >= 2; } },
    { id: 'dojo',    n: '道场',    req: '段位达「大棋师」', t: function (s) { return s.maxRankIdx >= 4; } },
    { id: 'battle',  n: '古战场',  req: '累计胜 3 局',      t: function (s) { return s.wins >= 3; } }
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
    { id: 'legend',      n: '棋圣传说', d: '段位达「棋圣」',    icon: '👑', t: function (s) { return s.maxRankIdx >= 7; } },
    { id: 'tactician',   n: '招式宗师', d: '图鉴收集 8 个招式',  icon: '📜', t: function (s) { return Object.keys(s.patternBook || {}).length >= 8; } }
  ];
  var AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐉', '😎', '👑', '🤖', '🥷', '⚔️'];

  // ---------- 状态 ----------
  function defaultState() {
    return {
      pts: 0, streak: 0, bestStreak: 0,
      games: 0, wins: 0, losses: 0,
      caps: 0, capByType: {}, checks: 0,
      bestGameCaps: 0, curGameCaps: 0,
      badges: {}, patternBook: {}, patternLearn: {},
      rankIdx: 0, maxRankIdx: 0,
      skinP: 'classic', skinB: 'classic',
      profile: { name: '小棋手', avatar: '🦊' },
      curve: []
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
        if (!s.profile) s.profile = { name: '小棋手', avatar: '🦊' };
        if (!s.patternLearn) s.patternLearn = {};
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

  // ==================== 特效 ====================
  // 元素结构：外层 .fx 定位（translate居中），内层 .fxi 做动画，
  // 棋盘翻转时 .fxi .fxrot 反向旋转保证文字/方向性特效朝向正确。
  function fxAt(cls, row, col, ttl, innerHtml) {
    var layer = document.getElementById('piecesLayer');
    if (!layer || typeof getPosPercent !== 'function') return null;
    var pos = getPosPercent(col, row);
    var r = layer.getBoundingClientRect();
    var d = document.createElement('div');
    d.className = 'fx ' + cls;
    d.style.left = (r.left + r.width * pos.left / 100) + 'px';
    d.style.top = (r.top + r.height * pos.top / 100) + 'px';
    if (innerHtml) d.innerHTML = '<div class="fxi">' + innerHtml + '</div>';
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, ttl || 900);
    return d;
  }

  function cellPx() {
    var layer = document.getElementById('piecesLayer');
    if (!layer || typeof CONFIG === 'undefined') return 52;
    return layer.clientWidth * CONFIG.board.cellWPercent / 100;
  }

  // 屏幕震动（带轻微旋转，力度分级；remove→reflow→add 保证连续触发可重放）
  function shake(kind) {
    var elx = document.querySelector('.board-wrapper') || document.body;
    elx.classList.remove('fx-shake-sm', 'fx-shake-md', 'fx-shake-lg');
    void elx.offsetWidth;
    elx.classList.add('fx-shake-' + kind);
    setTimeout(function () { elx.classList.remove('fx-shake-' + kind); }, 700);
  }

  // 全屏冲击帧：白闪 + 放射速度线（只在重大事件用）
  function impactFrame(strength) {
    var wrap = document.querySelector('.board-wrapper');
    if (!wrap) return;
    var br = wrap.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'fx-impact' + (strength >= 2 ? ' fx-impact-strong' : '');
    f.style.cssText = 'position:fixed;left:' + br.left + 'px;top:' + br.top + 'px;width:' + br.width + 'px;height:' + br.height + 'px;';
    f.innerHTML = '<div class="fx-impact-flash"></div><div class="fx-impact-lines"></div>';
    document.body.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, strength >= 2 ? 550 : 350);
  }

  // 残影拖尾：起点+中点各放一个逐渐淡出的棋子分身
  function afterimage(code, fromRow, fromCol, toRow, toCol) {
    if (typeof PIECE_IMAGES === 'undefined') return;
    var src = PIECE_IMAGES[code];
    if (!src) return;
    var spots = [[fromRow, fromCol],
                 [(fromRow + toRow) / 2, (fromCol + toCol) / 2]];
    spots.forEach(function (p, i) {
      var layer = document.getElementById('piecesLayer');
      if (!layer) return;
      var pos = getPosPercent(p[1], p[0]);
      var lr = layer.getBoundingClientRect();
      var g = document.createElement('div');
      g.className = 'fx-ghost';
      var gp = cellPx();
      g.style.width = gp + 'px';
      g.style.height = gp + 'px';
      g.style.left = (lr.left + lr.width * pos.left / 100) + 'px';
      g.style.top = (lr.top + lr.height * pos.top / 100) + 'px';
      g.style.animationDelay = (i * 90) + 'ms';
      var img = document.createElement('img');
      img.src = src;
      g.appendChild(img);
      document.body.appendChild(g);
      setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 500);
    });
  }

  // 大号拟声字 slam（吃子棋名 / 将军 / 将死）
  function slamText(txt, row, col, cls, ttl) {
    fxAt('fx-slam', row, col, ttl || 1100,
      '<span class="fx-bigtext ' + cls + '">' + txt + '</span>');
  }

  // 战死动画：被吃棋子旋转飞出棋盘（随机方向）
  function deathFlight(code, row, col) {
    if (typeof PIECE_IMAGES === 'undefined' || !PIECE_IMAGES[code]) return;
    var layer = document.getElementById('piecesLayer');
    if (!layer) return;
    var pos = getPosPercent(col, row);
    var lr = layer.getBoundingClientRect();
    var px = cellPx();
    var g = document.createElement('div');
    g.className = 'fx-deathfly';
    g.style.width = px + 'px';
    g.style.height = px + 'px';
    g.style.left = (lr.left + lr.width * pos.left / 100) + 'px';
    g.style.top = (lr.top + lr.height * pos.top / 100) + 'px';
    var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2; // 主要向斜上方被打飞
    var dist = px * (3 + Math.random() * 2.5);
    g.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
    g.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
    g.style.setProperty('--rot', (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 240) + 'deg');
    var img = document.createElement('img');
    img.src = PIECE_IMAGES[code];
    g.appendChild(img);
    document.body.appendChild(g);
    setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 1050);
  }

  // 阵营气场波纹：每次落子扩散一圈本方颜色
  function sideRipple(color, row, col) {
    var layer = document.getElementById('piecesLayer');
    if (!layer) return;
    var pos = getPosPercent(col, row);
    var lr = layer.getBoundingClientRect();
    var px = cellPx();
    var d = document.createElement('div');
    d.className = 'fx-ripple';
    var size = Math.round(px * 1.6);
    d.style.width = size + 'px';
    d.style.height = size + 'px';
    d.style.left = (lr.left + lr.width * pos.left / 100) + 'px';
    d.style.top = (lr.top + lr.height * pos.top / 100) + 'px';
    d.style.setProperty('--rc', color === 'red' ? 'rgba(255,80,50,.85)' : 'rgba(120,180,255,.85)');
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 800);
  }

  var TYPE_COLOR = {
    chariot: '#8fd0ff', horse: '#ffd76e', cannon: '#ffab5e',
    soldier: '#cfe0c8', advisor: '#b9a7e8', elephant: '#9fc49b', king: '#ffd54a'
  };

  function playMoveFx(code, captured, toRow, toCol) {
    var info = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[code] : null;
    if (!info) return;
    var lm = window.game.lastMove;
    var color = info.color === 'red' ? 'red' : 'black';

    // 直线类棋子留残影拖尾
    if (lm && (info.type === 'chariot' || info.type === 'cannon' || info.type === 'soldier' || info.type === 'elephant')) {
      afterimage(code, lm.fromRow, lm.fromCol, toRow, toCol);
    }

    var px = cellPx();
    var ringColor = TYPE_COLOR[info.type] || '#fff';
    var ring = document.createElement('div');
    ring.className = 'fx fx-typeRing';
    var pos = getPosPercent(toCol, toRow);
    var pr = document.getElementById('piecesLayer').getBoundingClientRect();
    ring.style.left = (pr.left + pr.width * pos.left / 100) + 'px';
    ring.style.top = (pr.top + pr.height * pos.top / 100) + 'px';
    var d = Math.round(px * 1.7);
    ring.style.width = d + 'px';
    ring.style.height = d + 'px';
    ring.style.borderColor = ringColor;
    ring.style.boxShadow = '0 0 ' + Math.round(px * 0.4) + 'px ' + ringColor + ', inset 0 0 ' + Math.round(px * 0.25) + 'px ' + ringColor;
    document.body.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 750);

    // 车：横扫剑气（沿移动方向的长光带）
    if (info.type === 'chariot' && lm) {
      var dx = (toCol - lm.fromCol), dy = (toRow - lm.fromRow);
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= 2) {
        var slash = fxAt('fx-slashbeam', toRow, toCol, 700);
        if (slash) {
          var deg = Math.atan2(dy, dx) * 180 / Math.PI;
          slash.style.width = Math.round(dist * px * 1.05) + 'px';
          slash.style.setProperty('--ang', deg + 'deg');
        }
      }
    }

    // 吃子：爆裂 + 大号吃子棋名 slam；吃大子触发冲击帧+震屏
    if (captured) {
      var capInfo = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[captured] : null;
      deathFlight(captured, toRow, toCol);
      var boom = document.createElement('div');
      boom.className = 'fx fx-boom2';
      var bp = getPosPercent(toCol, toRow);
      var br2 = document.getElementById('piecesLayer').getBoundingClientRect();
      boom.style.left = (br2.left + br2.width * bp.left / 100) + 'px';
      boom.style.top = (br2.top + br2.height * bp.top / 100) + 'px';
      var bd = Math.round(px * 2.4);
      boom.style.width = bd + 'px';
      boom.style.height = bd + 'px';
      // 爆裂碎片：10 块向四周飞散
      for (var sp = 0; sp < 10; sp++) {
        var ang = (sp / 10) * Math.PI * 2 + Math.random() * 0.6;
        var dist2 = px * (1.1 + Math.random() * 1.4);
        var spn = document.createElement('span');
        spn.className = 'fx-spark2';
        spn.style.setProperty('--dx', Math.round(Math.cos(ang) * dist2) + 'px');
        spn.style.setProperty('--dy', Math.round(Math.sin(ang) * dist2) + 'px');
        spn.style.background = ['#fff', '#ffd76e', '#ff9a3c', '#ff5e3c'][sp % 4];
        spn.style.animationDelay = (Math.random() * 80) + 'ms';
        boom.appendChild(spn);
      }
      document.body.appendChild(boom);
      setTimeout(function () { if (boom.parentNode) boom.parentNode.removeChild(boom); }, 1150);
      slamText(info.char, toRow, toCol, 'fx-pop-' + color, 1000);

      var big = capInfo && (capInfo.type === 'chariot' || capInfo.type === 'cannon' || capInfo.type === 'king');
      if (big) {
        impactFrame(2);
        shake('lg');
      } else {
        impactFrame(1);
        shake('md');
      }
    } else {
      sideRipple(color, toRow, toCol);
      shake('sm');
    }
  }

  function playCheckFx(checkedColor) {
    // 被将的老将放大红环
    var b = window.game.board;
    var kingCode = checkedColor === 'red' ? 'r_j' : 'b_j';
    var kr = -1, kc = -1;
    for (var r = 0; r < 10 && kr < 0; r++) for (var c = 0; c < 9; c++) {
      if (b[r][c] === kingCode) { kr = r; kc = c; break; }
    }
    if (kr >= 0) {
      var px = cellPx();
      var ring = document.createElement('div');
      ring.className = 'fx fx-checkring';
      var pos = getPosPercent(kc, kr);
      var cr = document.getElementById('piecesLayer').getBoundingClientRect();
      ring.style.left = (cr.left + cr.width * pos.left / 100) + 'px';
      ring.style.top = (cr.top + cr.height * pos.top / 100) + 'px';
      var d = Math.round(px * 1.9);
      ring.style.width = d + 'px';
      ring.style.height = d + 'px';
      document.body.appendChild(ring);
      setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1400);
    }
    // 大号"将军!"砸在棋盘中部
    slamText('将 军 !', 4, 5, 'fx-checktext', 1300);
    impactFrame(1);
    shake('lg');
    document.body.classList.remove('fx-checkpulse');
    void document.body.offsetWidth;
    document.body.classList.add('fx-checkpulse');
    setTimeout(function () { document.body.classList.remove('fx-checkpulse'); }, 900);
  }

  function playMateFx(mateId) {
    if (mateId && PN[mateId]) {
      fxAt('fx-slam', 4, 5, 2200,
        '<div class="fx-mateblock"><span class="fx-bigtext fx-matename">「' + PN[mateId].n + '」</span>' +
        '<span class="fx-bigtext fx-matekill">绝 杀 !!</span></div>');
    } else {
      slamText('将 死 !', 4, 5, 'fx-matetext', 1600);
    }
    impactFrame(2);
    shake('lg');
    var wrap = document.querySelector('.board-wrapper');
    if (wrap) {
      wrap.classList.remove('fx-invert');
      void wrap.offsetWidth;
      wrap.classList.add('fx-invert');
      setTimeout(function () { wrap.classList.remove('fx-invert'); }, 180);
    }
  }


  // ==================== 招式引擎：开局布阵 / 杀法识别 ====================
  var PATTERN_META = [
    { id: 'kp_red',     n: '中炮开局',  tag: '炮镇中路 · 开局之王' },
    { id: 'pawn_red',   n: '仙人指路',  tag: '兵探一路 · 火力侦察' },
    { id: 'eleph_red',  n: '飞相局',    tag: '先固己 · 后攻人' },
    { id: 'cross_red',  n: '过宫炮',    tag: '炮过九宫 · 别有洞天' },
    { id: 'shun_black', n: '顺手炮',    tag: '同向对攻 · 烈火见真章' },
    { id: 'lie_black',  n: '列手炮',    tag: '反向对攻 · 硬碰硬' },
    { id: 'pf_black',   n: '屏风马',    tag: '双马护胸 · 铜墙铁壁' },
    { id: 'fg_black',   n: '反宫马',    tag: '马炮互保 · 绵里藏针' },
    { id: 'worst',      n: '窝心马',    tag: '马坐家中 · 赶紧跳开!' },
    { id: 'wocao',      n: '卧槽马',    tag: '马蹲宫角 · 将帅难安' },
    { id: 'guajiao',    n: '挂角马',    tag: '马挂士角 · 杀机四伏' },
    { id: 'mate_later', n: '马后炮',    tag: '炮打隔马 · 一步绝杀' },
    { id: 'mate_doublecannon', n: '重炮', tag: '双炮叠火 · 轰天裂地' },
    { id: 'mate_heavenearth',  n: '天地炮', tag: '一炮顶天 · 一炮镇地' },
    { id: 'mate_twocariots',   n: '双车错', tag: '双车交错 · 无解连环' },
    { id: 'mate_smothered',    n: '闷杀',  tag: '自家棋子堵死 · 窒息之局' },
    { id: 'mate_knife',        n: '大刀剜心', tag: '一刀穿心 · 暴力美学' },
    { id: 'mate_moon',         n: '海底捞月', tag: '底线突袭 · 月落海底' },
    { id: 'mate_ironbolt',     n: '铁门栓', tag: '炮栓中路 · 车取性命' }
  ];
  var PN = {};
  PATTERN_META.forEach(function (k) { PN[k.id] = k; });
  function newG() { return { hist: [], ply: 0, done: {} }; }
  var G = newG();

  function codeAt(b, r, c) { return b[r] ? b[r][c] : null; }
  function typeOf(code) {
    return (typeof PIECE_INFO !== 'undefined' && code && PIECE_INFO[code]) ? PIECE_INFO[code].type : null;
  }
  function hasPiece(b, side, type, r, c) {
    var v = codeAt(b, r, c);
    return !!v && v[0] === side && typeOf(v) === type;
  }
  function findCode(b, code) {
    for (var r = 0; r < 10; r++) for (var c = 0; c < 9; c++) if (b[r][c] === code) return [r, c];
    return null;
  }
  function allPieces(b, side, type) {
    var out = [];
    for (var r = 0; r < 10; r++) for (var c = 0; c < 9; c++)
      if (b[r][c] && b[r][c][0] === side && typeOf(b[r][c]) === type) out.push([r, c]);
    return out;
  }

  function checkTacticianBadge() {
    if (!S.badges.tactician && Object.keys(S.patternBook || {}).length >= 8) {
      S.badges.tactician = Date.now(); save();
      toast('\ud83d\udcdc 获得徽章「招式宗师」！');
    }
  }
  function announcePattern(id, human, pts, sideName) {
    var k = PN[id];
    if (!k || G.done[id]) return;
    G.done[id] = 1;
    if (!S.patternBook[id]) { S.patternBook[id] = Date.now(); }
    save();
    announceText(k.n, sideName + ' · ' + k.tag);
    if (human && pts) {
      S.pts += pts;
      S.rankIdx = rankIdxOf(S.pts);
      if (S.rankIdx > S.maxRankIdx) S.maxRankIdx = S.rankIdx;
      save(); toast('「' + k.n + '」+' + pts + ' 分');
      refreshUI();
    }
    checkTacticianBadge();
  }
  function announceText(name, tag) {
    fxAt('fx-slam', 4, 5, 1900,
      '<span class="fx-bigtext fx-openname">' + name + '<small>' + tag + '</small></span>');
    impactFrame(1);
    shake('md');
  }

  function detectOpenings(b, human) {
    var side;
    // 红方布阵
    if (!G.done.kp_red && hasPiece(b, 'r', 'cannon', 7, 4)) { announcePattern('kp_red', human, 6, '红方布阵'); return; }
    if (!G.done.cross_red && (hasPiece(b, 'r', 'cannon', 7, 3) || hasPiece(b, 'r', 'cannon', 7, 5))) {
      var rc = allPieces(b, 'r', 'cannon');
      if (rc.length >= 2) { announcePattern('cross_red', human, 6, '红方布阵'); return; }
    }
    if (!G.done.eleph_red && hasPiece(b, 'r', 'elephant', 7, 4)) { announcePattern('eleph_red', human, 6, '红方布阵'); return; }
    if (!G.done.pawn_red) {
      var rz = allPieces(b, 'r', 'soldier');
      for (var i = 0; i < rz.length; i++) if (rz[i][0] === 5) { announcePattern('pawn_red', human, 6, '红方布阵'); return; }
    }
    // 黑方应对
    if (hasPiece(b, 'r', 'cannon', 7, 4) && hasPiece(b, 'b', 'cannon', 2, 4) && !G.done.shun_black && !G.done.lie_black) {
      var rf = -1, bf = -1;
      G.hist.forEach(function (m) {
        if (m.to[0] === 7 && m.to[1] === 4 && m.code[0] === 'r') rf = m.from[1];
        if (m.to[0] === 2 && m.to[1] === 4 && m.code[0] === 'b') bf = m.from[1];
      });
      if (rf >= 0 && bf >= 0) {
        if (rf + bf === 8) announcePattern('shun_black', human, 6, '黑方应对');
        else if (rf === bf) announcePattern('lie_black', human, 6, '黑方应对');
        else announcePattern('shun_black', human, 6, '黑方应对');
      } else {
        announcePattern('shun_black', human, 6, '黑方应对');
      }
      return;
    }
    if (!G.done.fg_black && hasPiece(b, 'b', 'horse', 2, 2) && hasPiece(b, 'b', 'horse', 2, 6) &&
        (hasPiece(b, 'b', 'cannon', 2, 3) || hasPiece(b, 'b', 'cannon', 2, 5))) {
      G.done.pf_black = 1; announcePattern('fg_black', human, 6, '黑方应对'); return;
    }
    if (!G.done.pf_black && hasPiece(b, 'b', 'horse', 2, 2) && hasPiece(b, 'b', 'horse', 2, 6)) {
      announcePattern('pf_black', human, 6, '黑方应对'); return;
    }
  }

  function detectTacticMove(code, inCheck, toRow, toCol, human) {
    var t = typeOf(code);
    if (t !== 'horse') return;
    var side = code[0]; // 'r' | 'b'
    // 窝心马（自己马落自家宫心）
    if ((side === 'r' && toRow === 8 && toCol === 4) || (side === 'b' && toRow === 1 && toCol === 4)) {
      announcePattern('worst', false, 0, side === 'r' ? '红方提醒' : '黑方提醒');
      return;
    }
    if (!inCheck) return;
    // 攻击方马位：对方九宫区域
    var pr0 = side === 'r' ? 0 : 7; // 对方九宫起始行
    var r1 = side === 'r' ? 2 : 7, r2 = side === 'r' ? 0 : 9;
    if ((toRow === r1 && (toCol === 3 || toCol === 5))) announcePattern('wocao', human, 4, side === 'r' ? '红方攻杀' : '黑方攻杀');
    else if ((toRow === r2 && (toCol === 3 || toCol === 5))) announcePattern('guajiao', human, 4, side === 'r' ? '红方攻杀' : '黑方攻杀');
  }

  function detectAll(code, captured, inCheck, toRow, toCol) {
    var g = window.game;
    var lm = g.lastMove;
    G.ply++;
    if (lm) G.hist.push({ code: code, from: [lm.fromRow, lm.fromCol], to: [toRow, toCol] });
    var info = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[code] : null;
    var human = info && !(typeof isAIControlled === 'function' && isAIControlled(info.color));
    if (!g.board) return;
    if (G.ply <= 12) detectOpenings(g.board, human);
    detectTacticMove(code, inCheck, toRow, toCol, human);
  }

  // 绝杀杀法命名（按将死瞬间局面识别）
  function detectMatePattern() {
    var g = window.game, b = g.board, lm = g.lastMove;
    if (!lm || !b || !b[0]) return null;
    var moverCode = b[lm.toRow] ? b[lm.toRow][lm.toCol] : null;
    var mover = (typeof PIECE_INFO !== 'undefined' && moverCode) ? PIECE_INFO[moverCode] : null;
    if (!mover) return null;
    var winSide = mover.color === 'red' ? 'r' : 'b';
    var loseSide = winSide === 'r' ? 'b' : 'r';
    var kingCode = loseSide + '_j';
    var kr = -1, kc = -1;
    for (var r = 0; r < 10 && kr < 0; r++) for (var c = 0; c < 9; c++) {
      if (b[r][c] === kingCode) { kr = r; kc = c; break; }
    }
    if (kr < 0) return null;
    var mr = lm.toRow, mc = lm.toCol;

    // 马后炮 / 重炮：炮在同线，将→炮之间第一子是己方马/炮
    if (mover.type === 'cannon' && (mr === kr || mc === kc)) {
      var dr = Math.sign(mr - kr), dc = Math.sign(mc - kc);
      var rr = kr + dr, cc = kc + dc, first = null;
      while (rr !== mr || cc !== mc) {
        var v = b[rr][cc];
        if (v) { first = v; break; }
        rr += dr; cc += dc;
      }
      if (first && first[0] === winSide) {
        var ft = typeOf(first);
        if (ft === 'horse') return 'mate_later';
        if (ft === 'cannon') return 'mate_doublecannon';
      }
    }
    // 大刀剜心：吃子落在对方宫心
    var palaceCenter = loseSide === 'b' ? [1, 4] : [8, 4];
    if (mr === palaceCenter[0] && mc === palaceCenter[1]) return 'mate_knife';
    // 闷杀：将没有任何九宫内的逃跑格
    var pRowMin = loseSide === 'b' ? 0 : 7, pRowMax = loseSide === 'b' ? 2 : 9;
    var hasEscape = false;
    for (var sr = -1; sr <= 1; sr++) for (var sc = -1; sc <= 1; sc++) {
      if (!sr && !sc) continue;
      var nr = kr + sr, nc = kc + sc;
      if (nr < pRowMin || nr > pRowMax || nc < 3 || nc > 5) continue;
      var nv = b[nr][nc];
      if (!nv || nv[0] !== loseSide) hasEscape = true;
    }
    if (!hasEscape) return 'mate_smothered';
    // 天地炮：双炮分别在将的横线/纵线上
    if (mover.type === 'cannon') {
      var cannons = allPieces(b, winSide, 'cannon').filter(function (x) { return !(x[0] === mr && x[1] === mc); });
      for (var i = 0; i < cannons.length; i++) {
        if (cannons[i][0] === kr || cannons[i][1] === kc) return 'mate_heavenearth';
      }
    }
    // 海底捞月：车在对方底线，同列有己方炮
    if (mover.type === 'chariot' && (mr === (loseSide === 'b' ? 0 : 9))) {
      var cn = allPieces(b, winSide, 'cannon');
      for (var j = 0; j < cn.length; j++) if (cn[j][1] === mc) return 'mate_moon';
    }
    // 双车错：双车都在将附近
    if (mover.type === 'chariot') {
      var chariots = allPieces(b, winSide, 'chariot').filter(function (x) { return !(x[0] === mr && x[1] === mc); });
      for (var k2 = 0; k2 < chariots.length; k2++) {
        if (Math.max(Math.abs(chariots[k2][0] - kr), Math.abs(chariots[k2][1] - kc)) <= 3) return 'mate_twocariots';
      }
    }
    // 铁门栓：中炮拴中路，将也在中路，攻杀子在同一纵线
    if (kc === 4 && mc === 4 && (mover.type === 'chariot' || mover.type === 'soldier')) {
      var pinRow = winSide === 'r' ? 7 : 2;
      if (hasPiece(b, winSide, 'cannon', pinRow, 4)) return 'mate_ironbolt';
    }
    return null;
  }

  // ---------- 走子钩子 ----------
  function onMove(code, captured, inCheck, toRow, toCol) {
    try {
      playMoveFx(code, captured, toRow, toCol);
      detectAll(code, captured, inCheck, toRow, toCol);
      var g = window.game;
      if (g.aiRed && g.aiBlack) return;
      var info = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[code] : null;
      if (!info) return;
      if (typeof isAIControlled === 'function' && isAIControlled(info.color)) return;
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

  function onNewGame() { S.curGameCaps = 0; G = newG(); save(); }

  // ---------- 结算钩子 ----------
  function onEnd(winner, reason) {
    try {
      var g = window.game;
      if (g.aiRed && g.aiBlack) return;
      if (!g.aiRed && !g.aiBlack) return;
      var humanColor = g.aiRed ? 'black' : 'red';
      var win = winner === humanColor;
      var diff = g.aiDifficulty || 2;

      var matePat = null;
      if (reason === 'checkmate') matePat = detectMatePattern();
      if (reason === 'checkmate' || reason === 'stalemate') playMateFx(matePat);
      if (matePat) {
        if (!S.patternBook[matePat]) S.patternBook[matePat] = Date.now();
        checkTacticianBadge();
      }

      var delta;
      if (win) {
        delta = 10 + diff * 3 + Math.min(S.streak, 5) * 2 + (matePat ? 12 : 0);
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

  // ---------- 赢棋/输棋全屏结算 ----------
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
    html += '<div class="winfx-who">' + S.profile.avatar + ' ' + escapeHtml(S.profile.name) + ' · ' + rank().n + '</div>';
    html += '<div class="winfx-big">' + (win ? '胜' : '负') + '</div>';
    html += '<div class="winfx-sub">' + title + '</div>';
    html += '<div class="winfx-pts ' + (delta >= 0 ? 'up' : 'down') + '">积分 ' + (delta >= 0 ? '+' : '') + delta +
            (S.streak > 1 ? ' · 🔥 连胜×' + S.streak : '') + '</div>';
    if (rankUp) html += '<div class="winfx-rankup">⬆ 晋升 ' + rank().n + '！</div>';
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

  // ---------- 皮肤 ----------
  function skinUnlocked(list, id) {
    var item = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
    if (!item) return false;
    return !item.t || item.t(S);
  }
  var ORIG_PIECE_IMG = null;
  function applySkins() {
    document.body.dataset.skinP = skinUnlocked(SKIN_P, S.skinP) ? S.skinP : 'classic';
    document.body.dataset.skinB = skinUnlocked(SKIN_B, S.skinB) ? S.skinB : 'classic';
    // 军阵人偶皮肤: 换用立体棋子形象（雕塑含底座，翻转不倒置）
    if (typeof PIECE_IMAGES !== 'undefined') {
      if (!ORIG_PIECE_IMG) {
        ORIG_PIECE_IMG = {};
        for (var k0 in PIECE_IMAGES) ORIG_PIECE_IMG[k0] = PIECE_IMAGES[k0];
      }
      if (document.body.dataset.skinP === 'army') {
        for (var k in PIECE_IMAGES) PIECE_IMAGES[k] = 'images/army/' + k + '.png';
      } else {
        for (var k2 in PIECE_IMAGES) PIECE_IMAGES[k2] = ORIG_PIECE_IMG[k2];
      }
    }
    if (typeof renderPieces === 'function' && window.game) { try { renderPieces(); } catch (e) {} }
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

  // ---------- 个人档案 ----------
  function updateRankPill() {
    var p = document.getElementById('rankPill');
    if (!p) return;
    var r = rank();
    p.textContent = S.profile.avatar + ' ' + S.profile.name + ' · ' + r.n + ' ' + (1000 + S.pts);
    p.style.color = r.c;
    p.style.borderColor = r.c;
  }
  function bindProfileUI() {
    var nick = document.getElementById('nickInput');
    var picker = document.getElementById('avatarPicker');
    if (nick) {
      nick.value = S.profile.name;
      nick.addEventListener('change', function () {
        var v = nick.value.trim().slice(0, 10);
        S.profile.name = v || '小棋手';
        nick.value = S.profile.name;
        save(); updateRankPill();
      });
    }
    if (picker && !picker.dataset.built) {
      picker.innerHTML = AVATARS.map(function (a) {
        return '<button class="avatar-opt" data-av="' + a + '" type="button">' + a + '</button>';
      }).join('');
      picker.dataset.built = '1';
      Array.prototype.forEach.call(picker.querySelectorAll('.avatar-opt'), function (b) {
        b.addEventListener('click', function () {
          S.profile.avatar = b.getAttribute('data-av');
          save(); updateRankPill(); markAvatar();
        });
      });
    }
    markAvatar();
  }
  function markAvatar() {
    var picker = document.getElementById('avatarPicker');
    if (!picker) return;
    Array.prototype.forEach.call(picker.querySelectorAll('.avatar-opt'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-av') === S.profile.avatar);
    });
  }
  // 供主页等外部界面保存档案
  function saveProfile(name, av) {
    if (av && AVATARS.indexOf(av) >= 0) S.profile.avatar = av;
    if (name != null) {
      var v = String(name).trim().slice(0, 10);
      S.profile.name = v || S.profile.name;
    }
    save(); updateRankPill(); markAvatar();
    var nick = document.getElementById('nickInput');
    if (nick) nick.value = S.profile.name;
    return { ok: true, name: S.profile.name, avatar: S.profile.avatar };
  }

  // 秘笈学习进度
  function markQuiz(id, ok) {
    if (!PATTERN_META.some(function (k) { return k.id === id; })) return;
    var L = S.patternLearn[id] || (S.patternLearn[id] = {});
    L.read = 1;
    if (ok) { L.quiz = 1; L.ts = Date.now(); }
    save();
  }
  function saveNote(id, txt) {
    if (!PATTERN_META.some(function (k) { return k.id === id; })) return;
    var L = S.patternLearn[id] || (S.patternLearn[id] = {});
    L.read = 1;
    L.note = String(txt || '').slice(0, 200);
    save();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
      profile: S.profile,
      rank: rank(), nextRank: nextRank(),
      rankName: function (i) { return RANKS[Math.min(i, RANKS.length - 1)].n; },
      rankColor: function (i) { return RANKS[Math.min(i, RANKS.length - 1)].c; },
      ranks: RANKS,
      badges: BADGES.map(function (b) { return { id: b.id, n: b.n, d: b.d, icon: b.icon, earned: !!S.badges[b.id], ts: S.badges[b.id] || 0 }; }),
      skinsP: SKIN_P.map(function (k) { return { id: k.id, n: k.n, req: k.req, unlocked: skinUnlocked(SKIN_P, k.id) }; }),
      skinsB: SKIN_B.map(function (k) { return { id: k.id, n: k.n, req: k.req, unlocked: skinUnlocked(SKIN_B, k.id) }; }),
      avatars: AVATARS,
      patterns: PATTERN_META.map(function (k) { return { id: k.id, n: k.n, tag: k.tag, unlocked: !!S.patternBook[k.id], learn: S.patternLearn[k.id] || null }; }),
      curP: document.body.dataset.skinP, curB: document.body.dataset.skinB,
      setSkin: setSkin,
      saveProfile: saveProfile,
      toast: toast
    };
  }

  // ---------- 初始化 ----------
  S.rankIdx = rankIdxOf(S.pts);
  if (S.rankIdx > S.maxRankIdx) S.maxRankIdx = S.rankIdx;
  applySkins();
  updateRankPill();
  syncSelects();
  bindProfileUI();

  return {
    onMove: onMove,
    onEnd: onEnd,
    onNewGame: onNewGame,
    playMateFx: playMateFx,
    setSkin: setSkin,
    saveProfile: saveProfile,
    markQuiz: markQuiz,
    saveNote: saveNote,
    api: api,
    toast: toast,
    refreshUI: function () { applySkins(); updateRankPill(); syncSelects(); bindProfileUI(); }
  };
})();
