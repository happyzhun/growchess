/**
 * review.js — 复盘分析 + 成长数据库
 * 结构：
 *  - 分析管线：wukong worker 顺序评估局面，按每步损失分级 最佳/好棋/欠佳/错着/大漏
 *  - 数据库 xq_db_v1：每局存完整着法评级+形势曲线+汇总，可反复回看、做成长分析
 *  - UI：三页签（总览/逐着/成长）。回看模式 = 棋盘逐着浏览，"返回列表"不关闭面板。
 *  - 复盘入口常驻：对局结束后底部栏"复盘"按钮可直接打开（已分析过则秒开，不重复分析）。
 */
(function (global) {
  'use strict';

  var worker = null;
  var seq = 0;
  var pending = {};

  var CLASS = {
    BEST:  { key: 'best',  label: '最佳', cls: 'rv-best' },
    GOOD:  { key: 'good',  label: '好棋', cls: 'rv-good' },
    SOFT:  { key: 'soft',  label: '欠佳', cls: 'rv-soft' },
    MIST:  { key: 'mist',  label: '错着', cls: 'rv-mist' },
    BLUN:  { key: 'blun',  label: '大漏', cls: 'rv-blun' }
  };
  var CLASS_BY_KEY = {};
  Object.keys(CLASS).forEach(function (k) { CLASS_BY_KEY[CLASS[k].key] = CLASS[k]; });

  // ---------- 数据库 ----------
  var DB_KEY = 'xq_db_v1';
  var FULL_KEEP = 40;   // 保留完整着法的局数，更早的只留摘要

  function loadDb() {
    try { return JSON.parse(localStorage.getItem(DB_KEY)) || { games: [] }; }
    catch (e) { return { games: [] }; }
  }
  function saveDb(db) {
    var budget = FULL_KEEP;
    for (var i = 0; i < db.games.length; i++) {
      if (db.games[i].entries) {
        if (budget > 0) budget--;
        else { delete db.games[i].entries; delete db.games[i].chart; delete db.games[i].dots; }
      }
    }
    if (db.games.length > 150) db.games = db.games.slice(-150);
    for (var attempt = 0; attempt < 3; attempt++) {
      try { localStorage.setItem(DB_KEY, JSON.stringify(db)); return true; }
      catch (e) { db.games.splice(0, Math.max(1, Math.floor(db.games.length / 2))); }
    }
    return false;
  }
  function saveGameEntry(entry) {
    var db = loadDb();
    db.games.push(entry);
    saveDb(db);
    return db;
  }
  function getGame(id) {
    var gs = loadDb().games;
    for (var i = gs.length - 1; i >= 0; i--) if (gs[i].id === id) return gs[i];
    return null;
  }

  // ---------- 分析 ----------
  function ensureWorker() {
    return new Promise(function (resolve, reject) {
      if (worker) return resolve(worker);
      var w = new Worker('js/analysis-worker.js');
      w.onmessage = function (e) {
        var m = e.data;
        if (m.type === 'ready') { worker = w; resolve(w); }
        else if (m.type === 'eval_result' && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
      };
      w.onerror = function (e) { reject(new Error(e.message || 'analysis worker error')); };
      setTimeout(function () { if (!worker) reject(new Error('analysis worker timeout')); }, 15000);
    });
  }

  function evalFen(w, fen, depth, movetime) {
    return new Promise(function (resolve) {
      var id = ++seq;
      pending[id] = resolve;
      w.postMessage({ type: 'eval', id: id, fen: fen, depth: depth, movetime: movetime });
    });
  }

  function analyze(moves, opts, onProgress) {
    var depth = opts.depth || 9;
    var movetime = opts.movetime || 900;
    var fens = [], seen = {};
    function push(f) { if (f && !seen[f]) { seen[f] = 1; fens.push(f); } }
    if (moves.length) push(moves[0].fenBefore);
    moves.forEach(function (mv) { push(mv.fenAfter); });

    return ensureWorker().then(function (w) {
      var chain = Promise.resolve();
      var scores = new Array(fens.length);
      var infos = new Array(fens.length);
      var done = 0;
      fens.forEach(function (fen, i) {
        chain = chain.then(function () {
          return evalFen(w, fen, depth, movetime).then(function (r) {
            infos[i] = r;
            scores[i] = r.ok ? r.cp : null;
            done++;
            if (onProgress) onProgress(done, fens.length);
          });
        });
      });
      return chain.then(function () { return { fens: fens, scores: scores, infos: infos }; });
    });
  }

  /**
   * 每步损失 = before(走方视角) + after(对方视角)；双方各算各的。
   */
  function classifyMoves(moves, fens, scores, infos) {
    var idx = {};
    fens.forEach(function (f, i) { idx[f] = i; });
    var out = [];
    for (var i = 0; i < moves.length; i++) {
      var mv = moves[i];
      var ib = idx[mv.fenBefore], ia = idx[mv.fenAfter];
      var sb = scores[ib], sa = scores[ia];
      var rec = {
        ply: i, notation: mv.notation, player: mv.player, uci: mv.uci,
        fenBefore: mv.fenBefore, fenAfter: mv.fenAfter,
        loss: null, cls: null, bestMove: null
      };
      if (infos[ib] && infos[ib].ok && infos[ib].score && infos[ib].score.pv && infos[ib].score.pv.length) {
        rec.bestMove = infos[ib].score.pv[0];
      }
      if (sb !== null && sa !== null) {
        rec.loss = sb + sa;
        if (mv.uci && rec.bestMove === mv.uci) rec.cls = CLASS.BEST;
        else if (rec.loss <= 40) rec.cls = CLASS.GOOD;
        else if (rec.loss <= 120) rec.cls = CLASS.SOFT;
        else if (rec.loss <= 240) rec.cls = CLASS.MIST;
        else rec.cls = CLASS.BLUN;
      }
      out.push(rec);
    }
    return out;
  }

  function sideStats(recs, color, diffBonus, resultBonus) {
    var mine = recs.filter(function (r) { return r.player === color && r.cls; });
    if (!mine.length) return null;
    var accSum = 0, counts = { best: 0, good: 0, soft: 0, mist: 0, blun: 0 };
    mine.forEach(function (r) {
      accSum += 100 * Math.exp(-Math.max(0, r.loss) / 250);
      counts[r.cls.key]++;
    });
    var acc = Math.round(accSum / mine.length);
    var penalty = counts.blun * 3 + counts.mist * 1;
    var gradeScore = Math.round(acc + (diffBonus || 0) + (resultBonus || 0) - penalty);
    gradeScore = Math.max(0, Math.min(100, gradeScore));
    var grade;
    if (gradeScore < 35) grade = '入门';
    else if (gradeScore < 50) grade = '业余初段';
    else if (gradeScore < 62) grade = '业余中段';
    else if (gradeScore < 72) grade = '业余高段';
    else if (gradeScore < 84) grade = '强业';
    else grade = '业测大师（参考）';
    return {
      moves: mine.length, acc: acc, grade: grade, gradeScore: gradeScore, counts: counts,
      avgLoss: Math.round(mine.reduce(function (s, r) { return s + Math.max(0, r.loss); }, 0) / mine.length)
    };
  }

  // ---------- UCI → 中文记谱（宜走提示） ----------
  var CN_RED = { k: '帥', a: '仕', b: '相', n: '馬', r: '車', c: '炮', p: '兵' };
  var CN_BLK = { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' };
  var CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function parseFenGrid(fen) {
    var grid = [], rows = fen.split(' ')[0].split('/');
    for (var y = 0; y < rows.length; y++) {
      var row = [];
      for (var i = 0; i < rows[y].length; i++) {
        var ch = rows[y][i];
        if (ch >= '1' && ch <= '9') { for (var k = 0; k < +ch; k++) row.push(null); }
        else row.push(ch);
      }
      grid.push(row);
    }
    return grid;
  }
  function uciToCn(fen, uci) {
    try {
      if (!fen || !uci || uci.length < 4) return uci;
      var grid = parseFenGrid(fen);
      var c1 = uci.charCodeAt(0) - 97, r1 = 9 - parseInt(uci[1], 10);
      var c2 = uci.charCodeAt(2) - 97, r2 = 9 - parseInt(uci[3], 10);
      var p = grid[r1] && grid[r1][c1];
      if (!p) return uci;
      var red = p <= 'Z';
      var pl = p.toLowerCase();
      var name = (red ? CN_RED : CN_BLK)[pl];
      var num = function (c) { return red ? 9 - c : c + 1; };
      var peers = [];
      for (var r = 0; r < 10; r++) if (grid[r][c1] === p && r !== r1) peers.push(r);
      var head, filePart;
      if (peers.length) {
        var front = red ? Math.min(r1, peers[0]) : Math.max(r1, peers[0]);
        head = (r1 === front ? '前' : '後') + name;
        filePart = '';
      } else {
        head = name;
        filePart = CN_NUM[num(c1) - 1];
      }
      var tail;
      if (r1 === r2) {
        tail = '平' + CN_NUM[num(c2) - 1];
      } else {
        var adv = red ? (r2 < r1) : (r2 > r1);
        var dir = adv ? '進' : '退';
        if (pl === 'n' || pl === 'b' || pl === 'a') tail = dir + CN_NUM[num(c2) - 1];
        else tail = dir + CN_NUM[Math.abs(r2 - r1) - 1];
      }
      return head + filePart + tail;
    } catch (e) { return uci; }
  }
  global.__uciToCn = uciToCn; // 调试/测试入口

  // FEN → 本项目 board 结构（回看历史局时重建棋盘）
  var FEN2CODE = { K: 'r_j', A: 'r_s', B: 'r_x', N: 'r_m', R: 'r_c', C: 'r_p', P: 'r_z',
                   k: 'b_j', a: 'b_s', b: 'b_x', n: 'b_m', r: 'b_c', c: 'b_p', p: 'b_z' };
  function boardFromFen(fen) {
    var grid = parseFenGrid(fen);
    var board = [];
    for (var r = 0; r < 10; r++) {
      board.push([]);
      for (var c = 0; c < 9; c++) {
        var ch = grid[r] && grid[r][c];
        board[r].push(ch ? FEN2CODE[ch] : null);
      }
    }
    return board;
  }

  // ---------- UI ----------
  var el = {};
  var RV_IDS = ['rvOverlay','rvClose','rvBackList','rvTitle','rvProgress','rvTabs',
                'rvPageOverview','rvPageMoves','rvPageGrowth','rvPageFun','rvFun',
                'rvHero','rvChips','rvCanvas','rvQuickErr','rvFilters','rvMoves','rvGrowth',
                'rvPlayer','rvPrev','rvNext','rvPosLabel','rvPosNote'];
  function bindDom() {
    RV_IDS.forEach(function (id) { el[id] = document.getElementById(id); });
  }

  var current = null;   // {entry, live}
  var savedBackup = null; // 回看旧局时暂存的当前对局状态（退出回看时恢复）
  var activeTab = 'overview';
  var filter = 'all';
  var viewPly = -1;
  var analyzing = false;

  function showTab(tab) {
    activeTab = tab;
    el.rvPageOverview.style.display = tab === 'overview' ? '' : 'none';
    el.rvPageMoves.style.display = tab === 'moves' ? '' : 'none';
    el.rvPageGrowth.style.display = tab === 'growth' ? '' : 'none';
    el.rvPageFun.style.display = tab === 'fun' ? '' : 'none';
    Array.prototype.forEach.call(el.rvTabs.querySelectorAll('.rv-tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    if (tab === 'overview' && current) renderOverview();
    if (tab === 'growth') renderGrowth();
    if (tab === 'fun') renderFun();
  }

  function showProgress(pct, text) {
    el.rvProgress.style.display = 'block';
    el.rvProgress.innerHTML = '<div class="rv-bar"><div class="rv-bar-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="rv-prog-text">' + text + '</span>';
  }
  function hideProgress() { el.rvProgress.style.display = 'none'; }

  function fmtDate(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function resultText(r) { return r === 'win' ? '胜' : r === 'loss' ? '负' : '和'; }


  // ===== 成就页（段位/曲线/徽章/皮肤） =====
  function renderFun() {
    var page = el.rvFun;
    if (!window.XQFun) { page.innerHTML = '<div class="rv-meta">趣味系统未加载</div>'; return; }
    var a = XQFun.api(), s = a.state;
    var nr = a.nextRank;
    var prog = nr ? Math.max(0, Math.min(100, Math.round((s.pts - a.rank.min) / (nr.min - a.rank.min) * 100))) : 100;
    var me = a.profile || { name: '小棋手', avatar: '🦊' };
    var mname = String(me.name || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    var html = '<div class="fun-me"><div class="fun-me-av">' + (me.avatar || '🦊') + '</div><div class="fun-me-info">' +
      '<div class="fun-me-name">' + mname + '</div>' +
      '<div class="fun-me-sub">' + s.games + ' 局 · ' + s.wins + ' 胜 ' + s.losses + ' 负 · 最长连胜 ' + s.bestStreak + ' · 累计吃子 ' + s.caps + ' · 将军 ' + s.checks + '</div>' +
      '</div></div>' +
      '<div class="fun-rankcard">' +
      '<div class="fun-rankbadge" style="border-color:' + a.rankColor(s.rankIdx) + ';color:' + a.rankColor(s.rankIdx) + '">' + a.rank.n + '</div>' +
      '<div class="fun-rankside"><div class="fun-pts">积分 ' + (1000 + s.pts) + ' · 战绩 ' + s.wins + '胜' + s.losses + '负</div>' +
      (nr ? '<div class="fun-next">距「' + nr.n + '」还需 ' + (nr.min - s.pts) + ' 分</div><div class="fun-bar"><div style="width:' + prog + '%"></div></div>'
          : '<div class="fun-next">已达最高段位「' + a.rank.n + '」</div>') +
      (s.streak > 0 ? '<div class="fun-streak">🔥 当前连胜 ' + s.streak + ' · 历史最高 ' + s.bestStreak + '</div>' : '') +
      '</div></div>';

    html += '<div class="rv-section-title">段位成长曲线</div><canvas id="rvFunCanvas" class="rv-canvas"></canvas><div class="fun-curve-legend">积分曲线：0 → ' + s.pts + '（每局一个点）</div>';

var sgot = 0, qgot = 0;
    a.patterns.forEach(function (k) { if (k.unlocked) sgot++; if (k.learn && k.learn.quiz) qgot++; });
    html += '<div class="rv-section-title">武林秘笈 ' + qgot + '/' + a.patterns.length + ' 已通 · 点招式卡即可修炼</div><div class="sec-grid">';
    a.patterns.forEach(function (k) {
      var st = (k.learn && k.learn.quiz) ? 'passed' : (k.unlocked ? 'used' : 'idle');
      html += '<div class="sec-card ' + st + '" data-sec="' + k.id + '">' +
        '<div class="sec-chip">' + ((k.learn && k.learn.quiz) ? '✓ 已通' : (k.unlocked ? '已使出' : '未使出')) + '</div>' +
        '<div class="sec-vn">' + k.n + '</div>' +
        '<div class="sec-tag">' + k.tag + '</div></div>';
    });
    html += '</div>';

    var got = 0;
    a.badges.forEach(function (b) { if (b.earned) got++; });
    html += '<div class="rv-section-title">徽章 ' + got + '/' + a.badges.length + '</div><div class="fun-badges">';
    a.badges.forEach(function (b) {
      html += '<div class="fun-badge' + (b.earned ? ' on' : '') + '" title="' + b.d + '">' +
        '<div class="fun-bicon">' + (b.earned ? b.icon : '🔒') + '</div>' +
        '<div class="fun-bname">' + b.n + '</div><div class="fun-bdesc">' + b.d + '</div></div>';
    });
    html += '</div>';

    html += '<div class="rv-section-title">棋子皮肤（点已解锁的换装）</div><div class="fun-skins">';
    a.skinsP.forEach(function (k) {
      html += '<div class="fun-skin' + (k.unlocked ? '' : ' locked') + '"' + (k.unlocked ? ' data-equip-p="' + k.id + '"' : '') + '>' +
        '<span class="fun-pvs pv-' + k.id + '">帥</span><div>' + k.n +
        (a.curP === k.id ? ' ✓' : (k.unlocked ? '' : ' 🔒')) + '</div>' +
        '<div class="fun-sreq">' + (k.req || '默认') + '</div></div>';
    });
    html += '</div>';

    html += '<div class="rv-section-title">棋盘皮肤</div><div class="fun-skins">';
    a.skinsB.forEach(function (k) {
      html += '<div class="fun-skin' + (k.unlocked ? '' : ' locked') + '"' + (k.unlocked ? ' data-equip-b="' + k.id + '"' : '') + '>' +
        '<span class="fun-bswatch bs-' + k.id + '"></span><div>' + k.n +
        (a.curB === k.id ? ' ✓' : (k.unlocked ? '' : ' 🔒')) + '</div>' +
        '<div class="fun-sreq">' + (k.req || '默认') + '</div></div>';
    });
    html += '</div>';

    page.innerHTML = html;

    drawFunCurve(document.getElementById('rvFunCanvas'), s.curve);

    Array.prototype.forEach.call(page.querySelectorAll('[data-equip-p]'), function (d) {
      d.addEventListener('click', function () {
        var r = XQFun.setSkin('P', d.getAttribute('data-equip-p'));
        if (!r.ok) XQFun.toast(r.reason); else renderFun();
      });
    });
    Array.prototype.forEach.call(page.querySelectorAll('[data-equip-b]'), function (d) {
      d.addEventListener('click', function () {
        var r = XQFun.setSkin('B', d.getAttribute('data-equip-b'));
        if (!r.ok) XQFun.toast(r.reason); else renderFun();
      });
    });
    Array.prototype.forEach.call(page.querySelectorAll('[data-sec]'), function (d) {
      d.addEventListener('click', function () { openSecret(d.getAttribute('data-sec')); });
    });
  }

  // ===== 武林秘笈：小盘演示 =====
  function miniBoard(demo) {
    var cw = 34, pad = 16, W = pad * 2 + cw * 8, H = pad * 2 + cw * 9;
    var s = '<svg class="sec-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<rect width="' + W + '" height="' + H + '" fill="#e6c98f" rx="6"/>';
    var i, x, y;
    for (i = 0; i < 9; i++) { // 竖线（中间留河界缺口，边线贯通）
      x = pad + cw * i;
      if (i === 0 || i === 8) s += '<line x1="' + x + '" y1="' + pad + '" x2="' + x + '" y2="' + (H - pad) + '" stroke="#5a4326"/>';
      else {
        s += '<line x1="' + x + '" y1="' + pad + '" x2="' + x + '" y2="' + (pad + cw * 4) + '" stroke="#5a4326"/>';
        s += '<line x1="' + x + '" y1="' + (pad + cw * 5) + '" x2="' + x + '" y2="' + (H - pad) + '" stroke="#5a4326"/>';
      }
    }
    for (i = 0; i < 10; i++) { y = pad + cw * i; s += '<line x1="' + pad + '" y1="' + y + '" x2="' + (W - pad) + '" y2="' + y + '" stroke="#5a4326"/>'; }
    s += '<line x1="' + (pad + cw * 3) + '" y1="' + pad + '" x2="' + (pad + cw * 5) + '" y2="' + (pad + cw * 2) + '" stroke="#5a4326"/>';
    s += '<line x1="' + (pad + cw * 5) + '" y1="' + pad + '" x2="' + (pad + cw * 3) + '" y2="' + (pad + cw * 2) + '" stroke="#5a4326"/>';
    s += '<line x1="' + (pad + cw * 3) + '" y1="' + (H - pad) + '" x2="' + (pad + cw * 5) + '" y2="' + (H - pad - cw * 2) + '" stroke="#5a4326"/>';
    s += '<line x1="' + (pad + cw * 5) + '" y1="' + (H - pad) + '" x2="' + (pad + cw * 3) + '" y2="' + (H - pad - cw * 2) + '" stroke="#5a4326"/>';
    s += '<text x="' + (pad + cw * 2) + '" y="' + (pad + cw * 4.62) + '" font-size="15" fill="#6b5230" font-family="serif">楚　河</text>';
    s += '<text x="' + (pad + cw * 5) + '" y="' + (pad + cw * 4.62) + '" font-size="15" fill="#6b5230" font-family="serif" text-anchor="end">漢　界</text>';
    (demo.target || []).forEach(function (t) {
      s += '<circle cx="' + (pad + cw * t[0]) + '" cy="' + (pad + cw * t[1]) + '" r="15" fill="none" stroke="#c8933f" stroke-width="2.5" stroke-dasharray="4 3"/>';
    });
    (demo.pieces || []).forEach(function (pc) {
      var side = pc[0].charAt(0), ch = pc[0].slice(1);
      var cx = pad + cw * pc[1], cy = pad + cw * pc[2];
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="14" fill="#f4e6c9" stroke="' + (side === 'r' ? '#b3402f' : '#2b2f38') + '" stroke-width="2.5"/>';
      s += '<text x="' + cx + '" y="' + (cy + 5) + '" font-size="15" text-anchor="middle" fill="' + (side === 'r' ? '#b3402f' : '#2b2f38') + '" font-weight="700" font-family="serif">' + ch + '</text>';
    });
    s += '</svg>';
    return s;
  }

  // ===== 武林秘笈：费曼教学卷轴 =====
  function openSecret(id) {
    if (!window.XQSecret || !window.XQFun) return;
    var k = XQSecret.data[id];
    if (!k) return;
    var a = XQFun.api(), pat = null;
    a.patterns.forEach(function (p) { if (p.id === id) pat = p; });
    var learn = pat && pat.learn;
    var old = document.getElementById('secretSheet');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ov = document.createElement('div');
    ov.id = 'secretSheet'; ov.className = 'secret-ov';
    ov.innerHTML = '<div class="secret-sheet">' +
      '<div class="secret-head"><div><div class="secret-title">' + (pat ? pat.n : id) + '</div>' +
      '<div class="secret-tagline">' + (pat ? pat.tag : '') + '</div></div>' +
      '<button class="secret-close" type="button">收起</button></div>' +
      '<div class="secret-body">' +
      '<div class="sec-label">一句话原理</div><div class="sec-sub">' + k.sub + '</div>' +
      '<div class="sec-ana">🥋 ' + k.analogy + '</div>' +
      (k.demo ? '<div class="sec-mini">' + miniBoard(k.demo) + '<div class="sec-mini-cap">金圈=落点/要点，看子力怎么摆</div></div>' : '') +
      '<div class="sec-label">三步练成</div><ol class="sec-steps">' +
      k.steps.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' +
      '<div class="sec-label">对手怎么破</div><div class="sec-counter">' + k.counter + '</div>' +
      '<div class="sec-label">自测（答对 = 通此式）</div>' +
      '<div class="sec-q">' + k.quiz.q + '</div><div class="sec-opts">' +
      k.quiz.o.map(function (o, i) { return '<button type="button" class="sec-opt" data-i="' + i + '">' + o + '</button>'; }).join('') +
      '</div><div class="sec-fb' + (learn && learn.quiz ? ' ok' : '') + '">' + (learn && learn.quiz ? '✓ 已通此式' : '') + '</div>' +
      '<div class="sec-label">费曼时刻：用你自己的话把这招讲给爸妈或朋友听</div>' +
      '<textarea class="sec-note" maxlength="200" placeholder="这招其实就是……"> ' + (learn && learn.note ? learn.note : '') + '</textarea>' +
      '<button type="button" class="sec-note-save">存下我的讲解</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    var fb = ov.querySelector('.sec-fb');
    Array.prototype.forEach.call(ov.querySelectorAll('.sec-opt'), function (b) {
      b.addEventListener('click', function () {
        var idx = parseInt(b.getAttribute('data-i'), 10);
        if (idx === k.quiz.a) {
          fb.textContent = '✓ 妙极！你已通此式'; fb.className = 'sec-fb ok';
          XQFun.markQuiz(id, true); XQFun.toast('通晓「' + (pat ? pat.n : id) + '」');
          Array.prototype.forEach.call(ov.querySelectorAll('.sec-opt'), function (x) { x.disabled = true; });
        } else {
          fb.textContent = '再想想 —— ' + k.analogy; fb.className = 'sec-fb no';
          XQFun.markQuiz(id, false);
        }
      });
    });
    ov.querySelector('.sec-note-save').addEventListener('click', function () {
      XQFun.saveNote(id, ov.querySelector('.sec-note').value);
      XQFun.toast('讲解已存进本机');
    });
    function closeSecret() {
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      if (window.el && el.rvOverlay && el.rvOverlay.classList.contains('show')) renderFun();
    }
    ov.querySelector('.secret-close').addEventListener('click', closeSecret);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeSecret(); });
  }

  function drawFunCurve(cv, curve) {
    if (!cv) return;
    var w = cv.parentNode.clientWidth, h = 140;
    cv.width = w * devicePixelRatio; cv.height = h * devicePixelRatio;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    var ctx = cv.getContext('2d');
    ctx.scale(devicePixelRatio, devicePixelRatio);
    var pts = curve && curve.length ? curve : [{ t: Date.now(), pts: 0 }];
    if (pts.length === 1) pts = [{ t: pts[0].t - 1, pts: pts[0].pts }, pts[0]];
    var pmin = Infinity, pmax = -Infinity;
    pts.forEach(function (p) { pmin = Math.min(pmin, p.pts); pmax = Math.max(pmax, p.pts); });
    if (pmin === pmax) { pmin -= 30; pmax += 30; }
    var pad = 14, X = function (i) { return pad + i * (w - pad * 2) / (pts.length - 1); },
        Y = function (v) { return h - pad - (v - pmin) * (h - pad * 2) / (pmax - pmin); };
    // 零线
    if (pmin < 0 && pmax > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(pad, Y(0)); ctx.lineTo(w - pad, Y(0)); ctx.stroke();
      ctx.setLineDash([]);
    }
    var last = pts[pts.length - 1].pts;
    ctx.strokeStyle = last >= 0 ? '#5cab7a' : '#f0625a';
    ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(function (p, i) { i ? ctx.lineTo(X(i), Y(p.pts)) : ctx.moveTo(X(i), Y(p.pts)); });
    ctx.stroke();
    var li = pts.length - 1;
    ctx.fillStyle = last >= 0 ? '#5cab7a' : '#f0625a';
    ctx.beginPath(); ctx.arc(X(li), Y(last), 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText((last >= 0 ? '+' : '') + last, w - pad, Y(last) - 8);
  }
  // ===== 总览页 =====
  function renderOverview() {
    if (!current) return;
    var g = current.entry;
    var acc = g.acc || 0;
    var meta = resultText(g.result) + ' · 难度' + g.diff + ' · ' + (g.humanColor === 'red' ? '执红' : '执黑') + ' · ' + g.entriesCount + ' 着';
    el.rvHero.innerHTML =
      '<div class="rv-ring" style="--p:' + acc + '"><div class="rv-ring-in"><div class="rv-acc">' + acc + '</div>' +
      '<div class="rv-acc-label">走子精度</div></div></div>' +
      '<div class="rv-hero-side"><div class="rv-grade-badge">' + g.grade + '</div>' +
      '<div class="rv-meta">' + meta + '</div>' +
      '<div class="rv-meta dim">评级仅供参考（本地参考引擎）</div></div>';
    var c = g.counts || {};
    el.rvChips.innerHTML =
      '<span class="rv-chip cnt rv-best-c">最佳 ' + (c.best || 0) + '</span>' +
      '<span class="rv-chip cnt rv-good-c">好棋 ' + (c.good || 0) + '</span>' +
      '<span class="rv-chip cnt rv-soft-c">欠佳 ' + (c.soft || 0) + '</span>' +
      '<span class="rv-chip cnt rv-mist-c">错着 ' + (c.mist || 0) + '</span>' +
      '<span class="rv-chip cnt rv-blun-c">大漏 ' + (c.blun || 0) + '</span>' +
      '<span class="rv-chip cnt dim">平均损失 ' + (g.avgLoss || 0) + ' 分</span>';

    var worst = [];
    if (g.entries) {
      worst = g.entries.filter(function (e) { return e.clsKey === 'mist' || e.clsKey === 'blun'; })
        .sort(function (a, b) { return b.loss - a.loss; }).slice(0, 3);
    }
    if (worst.length) {
      var html = '<div class="rv-section-title">关键失误（点击回看）</div><div class="rv-errlist">';
      worst.forEach(function (e) {
        html += '<div class="rv-erritem" data-ply="' + e.n + '"><span class="rv-tag rv-' + e.clsKey + '">' +
          CLASS_BY_KEY[e.clsKey].label + '</span><b>' + (e.n + 1) + '. ' + e.notation + '</b>' +
          (e.bestCn ? '<span class="rv-bmv">宜走 ' + e.bestCn + '</span>' : '') +
          '<span class="rv-loss">-' + e.loss + '</span></div>';
      });
      html += '</div>';
      el.rvQuickErr.innerHTML = html;
      Array.prototype.forEach.call(el.rvQuickErr.querySelectorAll('.rv-erritem'), function (row) {
        row.addEventListener('click', function () {
          enterReview(parseInt(row.getAttribute('data-ply'), 10));
        });
      });
    } else if (g.entries) {
      el.rvQuickErr.innerHTML = '<div class="rv-section-title">关键失误</div><div class="rv-empty">本局没有明显失误，走得很稳。</div>';
    } else {
      el.rvQuickErr.innerHTML = '<div class="rv-section-title">关键失误</div><div class="rv-empty">该局只保存了摘要。</div>';
    }
    drawChart();
  }

  function drawChart() {
    var c = el.rvCanvas;
    if (!c || !current) return;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    var dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = h * dpr;
    var ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    var points = (current.entry.chart || []).map(function (s) {
      if (s === null || s === undefined) return null;
      return Math.max(-1000, Math.min(1000, s));
    });
    if (points.length < 2) return;

    var mid = h / 2, maxCp = 800;
    ctx.strokeStyle = 'rgba(150,150,150,.35)';
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    var n = points.length;
    function x(i) { return (i + 0.5) * w / n; }
    function y(v) { return mid - (v / maxCp) * (h / 2 - 6); }
    ctx.strokeStyle = '#5b8dd9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < n; i++) {
      if (points[i] === null) continue;
      if (!started) { ctx.moveTo(x(i), y(points[i])); started = true; }
      else ctx.lineTo(x(i), y(points[i]));
    }
    ctx.stroke();

    (current.entry.dots || []).forEach(function (d) {
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(x(d.i), h - 6, 3, 0, Math.PI * 2); ctx.fill();
    });
  }

  // ===== 逐着页 =====
  function renderMoveList() {
    if (!current) return;
    var g = current.entry;
    if (!g.entries) {
      el.rvMoves.innerHTML = '<div class="rv-empty">该局只保存了摘要（' + FULL_KEEP + ' 局以前的完整记录已滚动清理）。</div>';
      return;
    }
    var html = '';
    g.entries.forEach(function (e, i) {
      if (filter === 'bad' && !(e.clsKey === 'soft' || e.clsKey === 'mist' || e.clsKey === 'blun')) return;
      if (filter === 'mine' && e.player !== g.humanColor) return;
      var side = e.player === 'red' ? '红' : '黑';
      var tag = e.clsKey ? '<span class="rv-tag rv-' + e.clsKey + '">' + CLASS_BY_KEY[e.clsKey].label + '</span>' : '<span class="rv-tag">-</span>';
      var loss = e.loss === null ? '' : '<span class="rv-loss">' + (e.loss > 0 ? '-' + e.loss : '0') + '</span>';
      var best = (e.bestCn && (e.clsKey === 'soft' || e.clsKey === 'mist' || e.clsKey === 'blun'))
        ? '<span class="rv-bmv">宜走 ' + e.bestCn + '</span>' : '';
      html += '<div class="rv-row' + (i === viewPly ? ' cur' : '') + '" data-ply="' + i + '">' +
        '<span class="rv-no">' + (i + 1) + '</span>' +
        '<span class="rv-side rv-side-' + e.player + '">' + side + '</span>' +
        '<span class="rv-notation">' + e.notation + '</span>' + tag + loss + best + '</div>';
    });
    el.rvMoves.innerHTML = html || '<div class="rv-empty">没有符合筛选的着法。</div>';
    Array.prototype.forEach.call(el.rvMoves.querySelectorAll('.rv-row'), function (row) {
      row.addEventListener('click', function () {
        enterReview(parseInt(row.getAttribute('data-ply'), 10));
      });
    });
  }

  // ===== 回看模式（不关闭面板） =====
  function enterReview(ply) {
    var g = current.entry;
    if (!g.entries) return;
    viewPly = ply;
    el.rvOverlay.classList.add('rv-review');
    el.rvBackList.style.display = '';
    el.rvTitle.textContent = '回看 · 第 ' + (ply + 1) + '/' + g.entries.length + ' 着';
    applyReviewBoard();
    updatePlayerBar();
  }
  function exitReview() {
    el.rvOverlay.classList.remove('rv-review');
    el.rvBackList.style.display = 'none';
    el.rvTitle.textContent = '复盘分析';
    viewPly = -1;
    restoreBoard();
    renderMoveList();
    if (activeTab === 'overview') renderOverview();
  }
  function updatePlayerBar() {
    var g = current.entry, e = g.entries[viewPly];
    if (!e) return;
    el.rvPosLabel.textContent = (viewPly + 1) + '. ' + (e.player === 'red' ? '红' : '黑') + ' ' + e.notation;
    var note = '';
    if (e.clsKey) note += CLASS_BY_KEY[e.clsKey].label + (e.loss > 0 ? '（-' + e.loss + '）' : '');
    if (e.bestCn && (e.clsKey === 'soft' || e.clsKey === 'mist' || e.clsKey === 'blun')) note += (note ? ' · ' : '') + '宜走 ' + e.bestCn;
    el.rvPosNote.textContent = note;
  }
  function applyReviewBoard() {
    var g = current.entry, e = g.entries[viewPly];
    if (!e || !e.fenAfter) return;
    var board = null, cur = null;
    if (current.live) {
      var snaps = global.game.boardSnapshots;
      var snap = snaps && snaps[Math.min(viewPly + 1, snaps.length - 1)];
      if (snap) { board = cloneBoard(snap.board); cur = snap.currentPlayer; }
    }
    if (!board) {
      // 旧局：用 FEN 重建棋盘。AI 正在走子时禁止（会落到错误局面）
      var gg = global.game;
      if (gg.aiThinking || gg.moveAnimating) { if (global.flashStatus) flashStatus('AI 正在走棋，稍后再回看旧局'); return; }
      if (!savedBackup) {
        savedBackup = {
          board: cloneBoard(gg.board), currentPlayer: gg.currentPlayer,
          lastMove: gg.lastMove, inCheck: gg.inCheck, checkedColor: gg.checkedColor,
          gameOver: gg.gameOver, winner: gg.winner
        };
      }
      board = boardFromFen(e.fenAfter);
      cur = e.fenAfter.indexOf(' b ') !== -1 ? 'black' : 'red';
    }
    var gm = global.game;
    gm.sessionId++;
    gm.board = board;
    gm.currentPlayer = cur;
    gm.selectedPos = null; gm.validMoves = [];
    gm.aiThinking = false;
    gm.lastMove = null; gm.inCheck = false; gm.checkedColor = null;
    if (!current.live) { gm.gameOver = true; gm.winner = null; } // 回看时禁止在重建棋盘上走子
    if (global.el && global.el.aiThinking) global.el.aiThinking.style.display = 'none';
    renderPieces(); renderMoves(); renderTurnIndicator();
    try { global.el.boardContainer.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
  }
  function restoreBoard() {
    if (savedBackup) {
      // 从旧局回看退出：恢复之前的对局状态
      var g0 = global.game;
      g0.board = savedBackup.board;
      g0.currentPlayer = savedBackup.currentPlayer;
      g0.lastMove = savedBackup.lastMove;
      g0.inCheck = savedBackup.inCheck;
      g0.checkedColor = savedBackup.checkedColor;
      g0.gameOver = savedBackup.gameOver;
      g0.winner = savedBackup.winner;
      savedBackup = null;
      renderAll();
      return;
    }
    var snaps = global.game.boardSnapshots;
    var snap = snaps && snaps[snaps.length - 1];
    if (snap) {
      var g = global.game;
      g.board = cloneBoard(snap.board);
      g.currentPlayer = snap.currentPlayer;
      g.lastMove = snap.lastMove;
      g.inCheck = snap.inCheck; g.checkedColor = snap.checkedColor;
      renderAll();
    }
  }

  // ===== 成长页（数据库分析） =====
  function renderGrowth() {
    var db = loadDb();
    var games = db.games;
    if (!games.length) {
      el.rvGrowth.innerHTML = '<div class="rv-empty">还没有对局记录。完成一局并做复盘分析后，这里会显示成长曲线和弱点分析。</div>';
      return;
    }
    var n = games.length;
    var wins = games.filter(function (g) { return g.result === 'win'; }).length;
    var losses = games.filter(function (g) { return g.result === 'loss'; }).length;
    var draws = n - wins - losses;
    var avgAcc = Math.round(games.reduce(function (s, g) { return s + (g.acc || 0); }, 0) / n);
    var recent5 = games.slice(-5), prev5 = games.slice(-10, -5);
    var recAvg = recent5.length ? recent5.reduce(function (s, g) { return s + (g.acc || 0); }, 0) / recent5.length : 0;
    var prevAvg = prev5.length ? prev5.reduce(function (s, g) { return s + (g.acc || 0); }, 0) / prev5.length : null;
    var delta = prevAvg === null ? null : Math.round(recAvg - prevAvg);

    var html = '<div class="rv-gstats">';
    html += '<div class="rv-gstat"><b>' + n + '</b><span>总局数</span></div>';
    html += '<div class="rv-gstat"><b>' + wins + '/' + draws + '/' + losses + '</b><span>胜/和/负</span></div>';
    html += '<div class="rv-gstat"><b>' + avgAcc + '</b><span>平均精度</span></div>';
    html += '<div class="rv-gstat"><b>' + (delta === null ? '—' : (delta >= 0 ? '+' : '') + delta) + '</b><span>近5局变化</span></div>';
    html += '</div>';

    html += '<div class="rv-section-title">精度趋势（每点一局，绿=胜 红=负）</div><canvas id="rvTrendCanvas" class="rv-canvas rv-trend"></canvas>';

    // 阶段/执色分析（只用有完整记录的对局）
    var full = games.filter(function (g) { return g.entries; });
    var phaseAgg = { open: { s: 0, c: 0 }, mid: { s: 0, c: 0 }, end: { s: 0, c: 0 } };
    var redAgg = { s: 0, c: 0 }, blackAgg = { s: 0, c: 0 };
    var blunTotal = 0, mistTotal = 0;
    full.forEach(function (g) {
      var total = g.entries.length;
      g.entries.forEach(function (e) {
        if (e.player !== g.humanColor || e.loss === null) return;
        var a = 100 * Math.exp(-Math.max(0, e.loss) / 250);
        var seg = e.n < 10 ? 'open' : (total >= 24 && e.n >= total - 10 ? 'end' : 'mid');
        phaseAgg[seg].s += a; phaseAgg[seg].c++;
        if (g.humanColor === 'red') { redAgg.s += a; redAgg.c++; } else { blackAgg.s += a; blackAgg.c++; }
        if (e.clsKey === 'blun') blunTotal++;
        if (e.clsKey === 'mist') mistTotal++;
      });
    });
    function agg(v) { return v.c ? Math.round(v.s / v.c) : null; }
    var pOpen = agg(phaseAgg.open), pMid = agg(phaseAgg.mid), pEnd = agg(phaseAgg.end);
    var aRed = agg(redAgg), aBlack = agg(blackAgg);

    if (pOpen !== null) {
      html += '<div class="rv-section-title">阶段精度（开局=前10着 / 残局=后10着）</div><div class="rv-bars">';
      [['开局', pOpen], ['中局', pMid], ['残局', pEnd]].forEach(function (p) {
        if (p[1] === null) return;
        html += '<div class="rv-barline"><span>' + p[0] + '</span><div class="rv-bar2"><i style="width:' + p[1] + '%"></i></div><b>' + p[1] + '</b></div>';
      });
      html += '</div>';
    }

    // 弱点洞察（规则式）
    var insights = [];
    var phases = [['开局', pOpen], ['中局', pMid], ['残局', pEnd]].filter(function (p) { return p[1] !== null; });
    if (phases.length >= 2) {
      phases.sort(function (a, b) { return a[1] - b[1]; });
      var worstP = phases[0], bestP = phases[phases.length - 1];
      if (bestP[1] - worstP[1] >= 5) insights.push('最弱阶段是<b>' + worstP[0] + '</b>（精度 ' + worstP[1] + '，比' + bestP[0] + '低 ' + (bestP[1] - worstP[1]) + ' 分），建议针对性练习' + worstP[0] + '套路。');
    }
    if (aRed !== null && aBlack !== null && Math.abs(aRed - aBlack) >= 6) {
      insights.push(aRed < aBlack
        ? '执<b>红方</b>较弱（' + aRed + ' vs ' + aBlack + '），红方进攻可以更主动。'
        : '执<b>黑方</b>较弱（' + aBlack + ' vs ' + aRed + '），建议加强黑方布局（屏风马/反宫马）。');
    }
    if (full.length >= 3) {
      var perGameBlun = blunTotal / full.length;
      if (perGameBlun >= 1.5) insights.push('平均每局 <b>' + perGameBlun.toFixed(1) + ' 个大漏</b>：走子前先看对方上一着攻击了什么、自己的子有没有根。');
      else if (mistTotal / full.length >= 2) insights.push('错着偏多（均 ' + (mistTotal / full.length).toFixed(1) + '/局），多在接触战判断，复盘时重点看"宜走"提示。');
    }
    if (delta !== null && delta >= 4) insights.push('近5局精度上升 <b>+' + delta + '</b>，保持当前训练节奏。');
    if (delta !== null && delta <= -4) insights.push('近5局精度下降 ' + delta + '，可能状态波动或对手变强，可降一档难度重建节奏。');
    if (!insights.length) insights.push('样本还少，多下几局后这里会给出具体弱点分析。');
    html += '<div class="rv-section-title">弱点洞察</div><ul class="rv-insights">' +
      insights.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';

    // 历史局列表
    html += '<div class="rv-section-title">对局记录</div><div class="rv-games">';
    games.slice(-12).reverse().forEach(function (g) {
      var resCls = g.result === 'win' ? 'rv-w' : g.result === 'loss' ? 'rv-l' : 'rv-d';
      html += '<div class="rv-gamerow" data-id="' + g.id + '">' +
        '<span class="rv-gdate">' + fmtDate(g.ts) + '</span>' +
        '<span class="' + resCls + '">' + resultText(g.result) + '</span>' +
        '<span>难' + g.diff + ' · ' + (g.humanColor === 'red' ? '红' : '黑') + '</span>' +
        '<span class="rv-gacc">' + (g.acc || 0) + '分</span>' +
        (g.entries ? '<button class="btn btn-secondary btn-small rv-open">复盘</button>' : '<span class="dim">仅摘要</span>') +
        '</div>';
    });
    html += '</div>';
    el.rvGrowth.innerHTML = html;

    // 趋势图
    var tc = document.getElementById('rvTrendCanvas');
    if (tc) {
      var w = tc.clientWidth, h = tc.clientHeight;
      var dpr = window.devicePixelRatio || 1;
      tc.width = w * dpr; tc.height = h * dpr;
      var ctx = tc.getContext('2d');
      ctx.scale(dpr, dpr);
      var pts = games.slice(-20);
      function x(i) { return (i + 0.5) * w / pts.length; }
      function y(v) { return h - 8 - (v / 100) * (h - 16); }
      ctx.strokeStyle = 'rgba(150,150,150,.3)';
      [25, 50, 75].forEach(function (v) { ctx.beginPath(); ctx.moveTo(0, y(v)); ctx.lineTo(w, y(v)); ctx.stroke(); });
      ctx.strokeStyle = '#d4a017';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      pts.forEach(function (g, i) { if (i === 0) ctx.moveTo(x(i), y(g.acc || 0)); else ctx.lineTo(x(i), y(g.acc || 0)); });
      ctx.stroke();
      pts.forEach(function (g, i) {
        ctx.fillStyle = g.result === 'win' ? '#22c55e' : g.result === 'loss' ? '#ef4444' : '#8b8b8b';
        ctx.beginPath(); ctx.arc(x(i), y(g.acc || 0), 3.5, 0, Math.PI * 2); ctx.fill();
      });
    }
    // 历史局复盘按钮
    Array.prototype.forEach.call(el.rvGrowth.querySelectorAll('.rv-gamerow'), function (row) {
      var btn = row.querySelector('.rv-open');
      if (!btn) return;
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var entry = getGame(parseInt(row.getAttribute('data-id'), 10));
        if (entry) openSaved(entry);
      });
    });
  }

  // ===== 打开入口 =====
  function openOverlay() {
    bindDom();
    el.rvOverlay.classList.add('show');
    exitReviewSilent();
    showTab('overview');
  }
  function exitReviewSilent() {
    el.rvOverlay.classList.remove('rv-review');
    el.rvBackList.style.display = 'none';
    el.rvTitle.textContent = '复盘分析';
    viewPly = -1;
  }

  function openSaved(entry) {
    current = { entry: entry, live: false };
    openOverlay();
    renderOverview();
    renderMoveList();
  }

  function start(opts) {
    if (analyzing) return;
    bindDom();
    var moves = opts.moves.filter(function (m) { return m.fenBefore && m.fenAfter; });
    if (moves.length < 4) { alert('走棋太少（<4 步），无法有效分析'); return; }

    // 本局已分析过 → 秒开
    var db = loadDb();
    var last = db.games[db.games.length - 1];
    if (last && last.entries && last.entries.length === moves.length &&
        last.firstFen === moves[0].fenBefore && last.humanColor === opts.humanColor) {
      current = { entry: last, live: true };
      openOverlay();
      renderOverview();
      renderMoveList();
      return;
    }

    analyzing = true;
    openOverlay();
    showProgress(0, '正在加载参考引擎...');
    el.rvHero.innerHTML = ''; el.rvChips.innerHTML = ''; el.rvMoves.innerHTML = ''; el.rvQuickErr.innerHTML = '';

    var diffBonus = (opts.difficulty - 1) * 4;
    var resultBonus = opts.result === 'win' ? 6 : opts.result === 'loss' ? -4 : 0;

    analyze(moves, { depth: 9, movetime: 900 }, function (done, total) {
      showProgress(Math.round(done / total * 85), '分析局面 ' + done + '/' + total);
    }).then(function (res) {
      var recs = classifyMoves(moves, res.fens, res.scores, res.infos);
      var statsH = sideStats(recs, opts.humanColor, diffBonus, resultBonus);
      if (!statsH) { hideProgress(); analyzing = false; alert('没有你走的棋，无法评分'); return; }

      // 形势曲线（红方视角；分数是"轮到方"视角）
      var idx = {};
      res.fens.forEach(function (f, i) { idx[f] = i; });
      var chart = [];
      var initFen = moves[0].fenBefore;
      var s0 = res.scores[idx[initFen]];
      var initW = initFen.indexOf(' w ') !== -1;
      chart.push((s0 === null || s0 === undefined) ? null : (initW ? s0 : -s0));
      moves.forEach(function (mv) {
        var s = res.scores[idx[mv.fenAfter]];
        if (s === null || s === undefined) { chart.push(null); return; }
        var nextBlack = mv.fenAfter.indexOf(' b ') !== -1;
        chart.push(nextBlack ? -s : s);
      });
      var dots = [];
      recs.forEach(function (r, i) {
        if (!r.cls || r.player !== opts.humanColor) return;
        var col = r.cls.key === 'blun' ? '#ef4444' : r.cls.key === 'mist' ? '#f59e0b' :
                  r.cls.key === 'best' ? '#22c55e' : '#8b5cf6';
        dots.push({ i: i + 1, c: col });
      });
      var entry = {
        id: Date.now(), ts: Date.now(), result: opts.result, diff: opts.difficulty,
        humanColor: opts.humanColor, entriesCount: moves.length,
        acc: statsH.acc, grade: statsH.grade, gradeScore: statsH.gradeScore,
        counts: statsH.counts, avgLoss: statsH.avgLoss,
        firstFen: initFen,
        entries: recs.map(function (r) {
          return {
            n: r.ply, player: r.player, notation: r.notation, loss: r.loss,
            clsKey: r.cls ? r.cls.key : null,
            fenAfter: r.fenAfter,
            bestCn: (r.bestMove && r.bestMove !== r.uci) ? uciToCn(r.fenBefore, r.bestMove) : null
          };
        }),
        chart: chart, dots: dots
      };
      saveGameEntry(entry);
      current = { entry: entry, live: true };
      hideProgress();
      analyzing = false;
      renderOverview();
      renderMoveList();
      if (global.el && global.el.openReviewBtn) global.el.openReviewBtn.style.display = '';
    }).catch(function (err) {
      analyzing = false;
      showProgress(0, '分析失败：' + err.message);
    });
  }

  // 底部栏"复盘"：智能入口（本局分析过→秒开；否则现场分析）
  function smartOpen() {
    bindDom();
    var g = global.game;
    var moves = (g.moveHistory || []).filter(function (m) { return m.fenBefore && m.fenAfter; });
    if (moves.length < 4) { if (global.flashStatus) flashStatus('本局走棋太少，无法复盘'); return; }
    var humanColor = g.aiRed ? 'black' : 'red';
    var result = g.winner ? (g.winner === humanColor ? 'win' : 'loss') : 'draw';
    var db = loadDb();
    var last = db.games[db.games.length - 1];
    if (last && last.entries && last.entries.length === moves.length && last.firstFen === moves[0].fenBefore) {
      current = { entry: last, live: true };
      openOverlay();
      renderOverview();
      renderMoveList();
      return;
    }
    start({ moves: moves, humanColor: humanColor, result: result, difficulty: g.aiDifficulty || 3 });
  }

  function stop() {
    var backHome = !!window.__funBackHome;
    window.__funBackHome = false;
    el.rvOverlay.classList.remove('show');
    current = null;
    restoreBoard();
    if (backHome && window.XQHome) window.XQHome.show();
  }

  // 直达成就页（招式图鉴/徽章/皮肤）——首页与移动端顶栏入口
  function openFun() {
    openOverlay();
    showTab('fun');
  }

  global.XQReview = { start: start, smartOpen: smartOpen, openFun: openFun };

  document.addEventListener('DOMContentLoaded', function () {
    bindDom();
    el.rvClose.addEventListener('click', stop);
    el.rvBackList.addEventListener('click', exitReview);
    Array.prototype.forEach.call(el.rvTabs.querySelectorAll('.rv-tab'), function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    });
    Array.prototype.forEach.call(el.rvFilters.querySelectorAll('.rv-chip'), function (b) {
      b.addEventListener('click', function () {
        filter = b.getAttribute('data-f');
        Array.prototype.forEach.call(el.rvFilters.querySelectorAll('.rv-chip'), function (x) { x.classList.toggle('active', x === b); });
        renderMoveList();
      });
    });
    el.rvPrev.addEventListener('click', function () {
      if (current && current.entry.entries && viewPly > 0) {
        viewPly--; applyReviewBoard(); updatePlayerBar();
        el.rvTitle.textContent = '回看 · 第 ' + (viewPly + 1) + '/' + current.entry.entries.length + ' 着';
      }
    });
    el.rvNext.addEventListener('click', function () {
      if (current && current.entry.entries && viewPly < current.entry.entries.length - 1) {
        viewPly++; applyReviewBoard(); updatePlayerBar();
        el.rvTitle.textContent = '回看 · 第 ' + (viewPly + 1) + '/' + current.entry.entries.length + ' 着';
      }
    });
    window.addEventListener('resize', function () {
      if (el.rvOverlay && el.rvOverlay.classList.contains('show')) {
        if (activeTab === 'overview') drawChart();
        if (activeTab === 'growth') renderGrowth();
      }
    });
  });
})(window);
