/**
 * review.js — 局后复盘分析与玩家评分
 * 流程：走棋记录里每步存了 fenBefore/fenAfter，复盘时对所有局面做一遍
 * 顺序参考搜索（wukong, Worker 内），按“每步损失子力分”给玩家分级：
 *   最佳 = 与引擎首选一致；随后按损失分级 好棋/欠佳/错着/大漏
 * 汇总：走子精度(0-100)、大漏/错着数、棋力评级、评分曲线，
 * 支持点击棋谱跳转回看。评级仅供参考（参考引擎为 JS 级，非大师级）。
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

  function ensureWorker() {
    return new Promise(function (resolve, reject) {
      if (worker) return resolve(worker);
      var w = new Worker('js/analysis-worker.js');
      w.onmessage = function (e) {
        var m = e.data;
        if (m.type === 'ready') { worker = w; resolve(w); }
        else if (m.type === 'eval_result' && pending[m.id]) {
          pending[m.id](m); delete pending[m.id];
        }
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

  // ---------- 分析 ----------
  function analyze(moves, opts, onProgress) {
    var depth = opts.depth || 9;
    var movetime = opts.movetime || 900;
    // 局面序列：fenBefore(0), fenAfter(0..N-1)；相邻去重
    var fens = [];
    var seen = {};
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
   * 每步损失 = before(走方视角) + after(对方视角)
   * 双方各算各的。fen 里带 w/b，视角随局面翻转。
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
        ply: i, notation: mv.notation, player: mv.player, uci: mv.uci, fen: mv.fenBefore,
        loss: null, cls: null, bestMove: null
      };
      if (infos[ib] && infos[ib].ok && infos[ib].score && infos[ib].score.pv && infos[ib].score.pv.length) {
        rec.bestMove = infos[ib].score.pv[0];
      }
      if (sb !== null && sa !== null) {
        rec.loss = sb + sa;               // 走方的损失
        if (mv.uci && rec.bestMove === mv.uci) {
          rec.cls = CLASS.BEST;
        } else if (rec.loss <= 40) {
          rec.cls = CLASS.GOOD;
        } else if (rec.loss <= 120) {
          rec.cls = CLASS.SOFT;
        } else if (rec.loss <= 240) {
          rec.cls = CLASS.MIST;
        } else {
          rec.cls = CLASS.BLUN;
        }
      }
      out.push(rec);
    }
    return out;
  }

  function sideStats(recs, color) {
    var mine = recs.filter(function (r) { return r.player === color && r.cls; });
    if (!mine.length) return null;
    var accSum = 0, counts = { best: 0, good: 0, soft: 0, mist: 0, blun: 0 };
    mine.forEach(function (r) {
      accSum += 100 * Math.exp(-Math.max(0, r.loss) / 250);
      counts[r.cls.key]++;
    });
    var acc = Math.round(accSum / mine.length);
    var blunderPenalty = counts.blun * 3 + counts.mist * 1;
    var gradeScore = Math.round(acc + (global.__rvDiffBonus || 0) + (global.__rvResultBonus || 0) - blunderPenalty);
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

  // ---------- 存档 ----------
  function loadProfile() {
    try { return JSON.parse(localStorage.getItem('xq_profile_v1')) || { games: [] }; }
    catch (e) { return { games: [] }; }
  }
  function saveGameEntry(entry) {
    var p = loadProfile();
    p.games.push(entry);
    if (p.games.length > 200) p.games = p.games.slice(-200);
    localStorage.setItem('xq_profile_v1', JSON.stringify(p));
    return p;
  }

  // ---------- UI ----------
  var el = {};
  var current = null; // {recs, stats, moves, view}

  function bindDom() {
    ['rvOverlay','rvClose','rvProgress','rvSummary','rvCanvas','rvMoves','rvNav','rvPrev','rvNext','rvBack','rvPosLabel','rvSidePick'].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
  }

  function showProgress(pct, text) {
    el.rvProgress.style.display = 'block';
    el.rvProgress.innerHTML = '<div class="rv-bar"><div class="rv-bar-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="rv-prog-text">' + text + '</span>';
  }

  function drawChart() {
    var c = el.rvCanvas;
    var w = c.clientWidth, h = c.clientHeight;
    var dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = h * dpr;
    var ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    var moves = current.moves, recs = current.recs;
    if (!moves.length) return;

    // 评估曲线：红方视角（正=红优），用局面分数序列重建
    // 局面点 = 每步的 fenAfter（含初始 fenBefore）
    var points = [];
    var idx = {};
    current.fens.forEach(function (f, i) { idx[f] = i; });
    var initFen = moves[0].fenBefore;
    if (idx[initFen] !== undefined) points.push(clampScore(current.scores[idx[initFen]]));
    moves.forEach(function (mv) {
      var s = current.scores[idx[mv.fenAfter]];
      if (s === null || s === undefined) { points.push(null); return; }
      var sideW = mv.fenAfter.indexOf(' b ') !== -1; // 走子后轮到黑 => 走子是红
      var redView = sideW ? -s : s; // s 是轮到方视角；轮到黑则红视角取负
      points.push(clampScore(redView));
    });
    function clampScore(s) { if (s === null || s === undefined) return null; return Math.max(-1000, Math.min(1000, s)); }

    var mid = h / 2, maxCp = 800;
    ctx.strokeStyle = 'rgba(150,150,150,.4)';
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    var n = points.length;
    function x(i) { return (i + 0.5) * w / n; }
    function y(v) { return mid - (v / maxCp) * (h / 2 - 6); }
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < n; i++) {
      if (points[i] === null) continue;
      if (!started) { ctx.moveTo(x(i), y(points[i])); started = true; }
      else ctx.lineTo(x(i), y(points[i]));
    }
    ctx.stroke();

    // 玩家标记点（按玩家颜色），大漏/错着高亮
    for (var p = 0; p < moves.length; p++) {
      var r = recs[p];
      if (!r || !r.cls || r.player !== current.humanColor) continue;
      var color = r.cls.key === 'blun' ? '#ef4444' : r.cls.key === 'mist' ? '#f59e0b' :
                  r.cls.key === 'best' ? '#22c55e' : '#8b5cf6';
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x(p + 1), h - 6, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function renderSummary(meta, statsHuman, statsAI) {
    var h = statsHuman, a = statsAI;
    var html = '';
    html += '<div class="rv-cards">';
    if (h) {
      html += '<div class="rv-card rv-main"><div class="rv-acc">' + h.acc + '</div><div class="rv-acc-label">走子精度</div>' +
        '<div class="rv-grade">预估棋力：' + h.grade + '</div></div>';
      html += '<div class="rv-card"><div class="rv-grid">' +
        '<span class="rv-best-c">最佳 ' + h.counts.best + '</span>' +
        '<span class="rv-good-c">好棋 ' + h.counts.good + '</span>' +
        '<span class="rv-soft-c">欠佳 ' + h.counts.soft + '</span>' +
        '<span class="rv-mist-c">错着 ' + h.counts.mist + '</span>' +
        '<span class="rv-blun-c">大漏 ' + h.counts.blun + '</span></div>' +
        '<div class="rv-sub">平均损失 ' + h.avgLoss + ' 分 · 共 ' + h.moves + ' 着</div></div>';
    }
    var p = loadProfile();
    var recent = p.games.slice(-10);
    var avgAcc = recent.length ? Math.round(recent.reduce(function (s, g) { return s + (g.acc || 0); }, 0) / recent.length) : 0;
    var wins = recent.filter(function (g) { return g.result === 'win'; }).length;
    html += '<div class="rv-card"><div class="rv-sub">近 ' + recent.length + ' 局：均精度 ' + avgAcc +
      ' · 胜 ' + wins + '</div><div class="rv-sub">评级仅供参考（本地 JS 参考引擎）</div></div>';
    html += '</div>';
    el.rvSummary.innerHTML = html;
  }

  /* ===== UCI 着法 → 中文记谱（用于"宜走"提示） ===== */
  var CN_RED = { k: '帥', a: '仕', b: '相', n: '馬', r: '車', c: '炮', p: '兵' };
  var CN_BLK = { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' };
  var CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function uciToCn(fen, uci) {
    try {
      if (!fen || !uci || uci.length < 4) return uci;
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
      var c1 = uci.charCodeAt(0) - 97, r1 = 9 - parseInt(uci[1], 10);
      var c2 = uci.charCodeAt(2) - 97, r2 = 9 - parseInt(uci[3], 10);
      var p = grid[r1] && grid[r1][c1];
      if (!p) return uci;
      var red = p <= 'Z';
      var pl = p.toLowerCase();
      var name = (red ? CN_RED : CN_BLK)[pl];
      var num = function (c) { return red ? 9 - c : c + 1; };
      // 同文件同类子：用 前/後 定位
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
        // 纯横向（车炮兵将）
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

  function renderMoveList() {
    var html = '';
    current.recs.forEach(function (r, i) {
      var side = r.player === 'red' ? '红' : '黑';
      var tag = r.cls ? '<span class="rv-tag ' + r.cls.cls + '">' + r.cls.label + '</span>' : '<span class="rv-tag">-</span>';
      var loss = r.loss === null ? '' : '<span class="rv-loss">' + (r.loss > 0 ? '-' + r.loss : '0') + '</span>';
      // 只在欠佳/错着/大漏时提示宜走（中文记谱）
      var best = '';
      if (r.bestMove && r.uci && r.bestMove !== r.uci && r.cls &&
          (r.cls.cls === 'rv-soft' || r.cls.cls === 'rv-mist' || r.cls.cls === 'rv-blun')) {
        best = '<span class="rv-bmv">宜走 ' + uciToCn(r.fen, r.bestMove) + '</span>';
      }
      html += '<div class="rv-row" data-ply="' + i + '"><span class="rv-no">' + (i + 1) + '</span>' +
        '<span class="rv-side rv-side-' + r.player + '">' + side + '</span>' +
        '<span class="rv-notation">' + r.notation + '</span>' + tag + loss + best + '</div>';
    });
    el.rvMoves.innerHTML = html;
    Array.prototype.forEach.call(el.rvMoves.querySelectorAll('.rv-row'), function (row) {
      row.addEventListener('click', function () {
        jumpTo(parseInt(row.getAttribute('data-ply'), 10));
        enterPeek();
      });
    });
  }

  function enterPeek() {
    el.rvOverlay.classList.add('rv-peek');
  }
  function exitPeek() {
    el.rvOverlay.classList.remove('rv-peek');
  }

  var viewPly = -1;
  function jumpTo(ply) {
    viewPly = ply;
    var snaps = global.game.boardSnapshots;
    var snap = snaps[Math.min(ply + 1, snaps.length - 1)];
    if (!snap) return;
    var g = global.game;
    g.sessionId++;
    g.board = cloneBoard(snap.board);
    g.currentPlayer = snap.currentPlayer;
    g.lastMove = snap.lastMove;
    g.inCheck = snap.inCheck;
    g.checkedColor = snap.checkedColor;
    g.selectedPos = null; g.validMoves = [];
    g.aiThinking = false;
    if (global.el && global.el.aiThinking) global.el.aiThinking.style.display = 'none';
    renderPieces(); renderMoves(); renderTurnIndicator();
    el.rvPosLabel.textContent = '第 ' + (ply + 1) + ' 着后 · ' + current.recs[ply].notation;
    try { global.el.boardContainer.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
  }

  function start(opts) {
    // opts: { moves, humanColor, result, difficulty }
    bindDom();
    var moves = opts.moves.filter(function (m) { return m.fenBefore && m.fenAfter; });
    if (moves.length < 4) { alert('走棋太少（<4 步），无法有效分析'); return; }

    global.__rvDiffBonus = (opts.difficulty - 1) * 4;
    global.__rvResultBonus = opts.result === 'win' ? 6 : opts.result === 'loss' ? -4 : 0;

    el.rvOverlay.classList.add('show');
    showProgress(0, '正在加载参考引擎...');
    current = { moves: moves, humanColor: opts.humanColor, recs: [], fens: [], scores: [], stats: null };

    analyze(moves, { depth: 9, movetime: 900 }, function (done, total) {
      showProgress(Math.round(done / total * 85), '分析局面 ' + done + '/' + total);
    }).then(function (res) {
      current.fens = res.fens; current.scores = res.scores;
      var recs = classifyMoves(moves, res.fens, res.scores, res.infos);
      current.recs = recs;
      var statsH = sideStats(recs, opts.humanColor);
      var statsA = sideStats(recs, opts.humanColor === 'red' ? 'black' : 'red');
      current.stats = statsH;
      showProgress(100, '完成');
      setTimeout(function () { el.rvProgress.style.display = 'none'; }, 400);
      // 先存档再渲染，汇总里能看到本局
      if (statsH) {
        saveGameEntry({
          ts: Date.now(), result: opts.result, diff: opts.difficulty,
          acc: statsH.acc, grade: statsH.grade, blun: statsH.counts.blun, mist: statsH.counts.mist
        });
      }
      renderSummary(opts, statsH, statsA);
      renderMoveList();
      drawChart();
      el.rvNav.style.display = 'flex';
      window.dispatchEvent(new Event('resize'));
    }).catch(function (err) {
      showProgress(0, '分析失败：' + err.message);
    });
  }

  function stop() {
    if (el.rvOverlay.classList.contains('rv-peek')) {
      exitPeek();
      return;
    }
    el.rvOverlay.classList.remove('show');
    el.rvNav.style.display = 'none';
    // 恢复到最终局面
    var snaps = global.game.boardSnapshots;
    var snap = snaps[snaps.length - 1];
    if (snap) {
      var g = global.game;
      g.board = cloneBoard(snap.board);
      g.currentPlayer = snap.currentPlayer;
      g.lastMove = snap.lastMove;
      g.inCheck = snap.inCheck; g.checkedColor = snap.checkedColor;
      renderAll();
    }
  }

  global.XQReview = { start: start };

  document.addEventListener('DOMContentLoaded', function () {
    bindDom();
    el.rvClose.addEventListener('click', stop);
    el.rvBack && el.rvBack.addEventListener('click', stop);
    el.rvPrev && el.rvPrev.addEventListener('click', function () { if (current && viewPly > 0) { jumpTo(viewPly - 1); enterPeek(); } });
    el.rvNext && el.rvNext.addEventListener('click', function () { if (current && viewPly < current.recs.length - 1) { jumpTo(viewPly + 1); enterPeek(); } });
    window.addEventListener('resize', function () {
      if (el.rvOverlay && el.rvOverlay.classList.contains('show') && current) drawChart();
    });
  });
})(window);
