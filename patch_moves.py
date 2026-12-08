# -*- coding: utf-8 -*-
import io, sys

def rp(txt, old, new, label):
    c = txt.count(old)
    if c != 1:
        print(f"FAIL {label}: count={c}"); sys.exit(1)
    return txt.replace(old, new)

# ================= fun.js =================
p = 'app/js/fun.js'
t = io.open(p, encoding='utf-8').read()
if 'PATTERN_META' in t:
    print('fun.js already patched'); sys.exit(0)

# 1) state
t = rp(t, "      badges: {},\n", "      badges: {}, patternBook: {},\n", 'state patternBook')

# 2) badge
t = rp(t, "    { id: 'legend',      n: '棋圣传说', d: '段位达「棋圣」',    icon: '👑', t: function (s) { return s.maxRankIdx >= 7; } }\n  ];",
       "    { id: 'legend',      n: '棋圣传说', d: '段位达「棋圣」',    icon: '👑', t: function (s) { return s.maxRankIdx >= 7; } },\n    { id: 'tactician',   n: '招式宗师', d: '图鉴收集 8 个招式',  icon: '📜', t: function (s) { return Object.keys(s.patternBook || {}).length >= 8; } }\n  ];", 'badge tactician')

# 3) engine block before hooks
ENGINE = r'''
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
    if (human && pts) { S.pts += pts; save(); toast('「' + k.n + '」+' + pts + ' 分'); }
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
    var mover = (typeof PIECE_INFO !== 'undefined') ? PIECE_INFO[lm.code] : null;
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
    // 闷杀：将的邻格全被自家子堵住
    var smothered = true;
    for (var sr = -1; sr <= 1; sr++) for (var sc = -1; sc <= 1; sc++) {
      if (!sr && !sc) continue;
      var nr = kr + sr, nc = kc + sc;
      if (nr < 0 || nr > 9 || nc < 0 || nc > 8) continue;
      var nv = b[nr][nc];
      if (nv && nv[0] !== loseSide) smothered = false;
    }
    if (smothered) return 'mate_smothered';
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

'''
t = rp(t, "  // ---------- 走子钩子 ----------", ENGINE + "  // ---------- 走子钩子 ----------", 'engine block')

# 4) onMove call detectAll
t = rp(t, "      playMoveFx(code, captured, toRow, toCol);\n      var g = window.game;",
       "      playMoveFx(code, captured, toRow, toCol);\n      detectAll(code, captured, inCheck, toRow, toCol);\n      var g = window.game;", 'onMove detectAll')

# 5) onNewGame reset G
t = rp(t, "  function onNewGame() { S.curGameCaps = 0; save(); }",
       "  function onNewGame() { S.curGameCaps = 0; G = newG(); save(); }", 'onNewGame G')

# 6) playMateFx with named pattern
t = rp(t, """  function playMateFx() {
    slamText('将 死 !', 4, 5, 'fx-matetext', 1600);""",
       """  function playMateFx(mateId) {
    if (mateId && PN[mateId]) {
      fxAt('fx-slam', 4, 5, 2200,
        '<div class="fx-mateblock"><span class="fx-bigtext fx-matename">「' + PN[mateId].n + '」</span>' +
        '<span class="fx-bigtext fx-matekill">绝 杀 !!</span></div>');
    } else {
      slamText('将 死 !', 4, 5, 'fx-matetext', 1600);
    }""", 'playMateFx named')

# 7) onEnd: detect mate pattern + bonus
t = rp(t, "      if (reason === 'checkmate' || reason === 'stalemate') playMateFx();",
       """      var matePat = null;
      if (reason === 'checkmate') matePat = detectMatePattern();
      if (reason === 'checkmate' || reason === 'stalemate') playMateFx(matePat);
      if (matePat) {
        if (!S.patternBook[matePat]) S.patternBook[matePat] = Date.now();
        checkTacticianBadge();
      }""", 'onEnd matePat')

t = rp(t, "        delta = 10 + diff * 3 + Math.min(S.streak, 5) * 2;",
       "        delta = 10 + diff * 3 + Math.min(S.streak, 5) * 2 + (matePat ? 12 : 0);", 'delta matePat bonus')

# 8) api patterns
t = rp(t, "      avatars: AVATARS,",
       "      avatars: AVATARS,\n      patterns: PATTERN_META.map(function (k) { return { id: k.id, n: k.n, tag: k.tag, unlocked: !!S.patternBook[k.id] }; }),", 'api patterns')

io.open(p, 'w', encoding='utf-8').write(t)
print("fun.js OK")

# ================= review.js: 招式图鉴 =================
p = 'app/js/review.js'
t = io.open(p, encoding='utf-8').read()
if 'fun-skills' in t:
    print('review.js already patched'); sys.exit(0)
t = rp(t, "    html += '<div class=\"rv-section-title\">棋子皮肤（点已解锁的换装）</div><div class=\"fun-skins\">';",
       """var pgot = 0;
    a.patterns.forEach(function (k) { if (k.unlocked) pgot++; });
    html += '<div class="rv-section-title">招式图鉴 ' + pgot + '/' + a.patterns.length + '（对局中使出来自动收录）</div><div class="fun-skills">';
    a.patterns.forEach(function (k) {
      html += '<div class="fun-skill' + (k.unlocked ? ' on' : '') + '">' +
        '<b>' + (k.unlocked ? k.n : '？？？') + '</b><span>' + (k.unlocked ? k.tag : '尚未使出') + '</span></div>';
    });
    html += '</div>';

    html += '<div class="rv-section-title">棋子皮肤（点已解锁的换装）</div><div class="fun-skins">';""", 'codex')
io.open(p, 'w', encoding='utf-8').write(t)
print("review.js OK")

# ================= style.css =================
p = 'app/css/style.css'
t = io.open(p, encoding='utf-8').read()
if 'fx-openname' in t:
    print('css already patched'); sys.exit(0)
t += r'''
/* ---- 招式宣告 & 绝杀大字 & 图鉴 ---- */
.fx-openname {
  display: block; text-align: center; font-size: 46px; color: #ffd54a;
  -webkit-text-stroke-width: 3px; animation-duration: 1.85s;
  text-shadow: 0 0 26px rgba(255,190,60,.75), 0 5px 18px rgba(0,0,0,.6);
}
.fx-openname small {
  display: block; font-size: 17px; color: #fff; margin-top: 6px;
  -webkit-text-stroke-width: 1px; letter-spacing: 2px;
}
.fx-mateblock { display: flex; flex-direction: column; align-items: center; }
.fx-matename {
  font-size: 64px; color: #fff; -webkit-text-stroke: 5px #b3170f;
  text-shadow: 0 0 30px rgba(255,80,40,.9), 0 6px 20px rgba(0,0,0,.7);
  animation-duration: 2.1s;
}
.fx-matekill {
  font-size: 84px; color: #ffd54a; -webkit-text-stroke: 5px #8a2417;
  text-shadow: 0 0 40px rgba(255,140,40,.95), 0 8px 26px rgba(0,0,0,.75);
  animation-duration: 2.1s; animation-delay: .12s;
}
.fun-skills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.fun-skill { background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); border-radius: 10px;
  padding: 9px 7px; text-align: center; opacity: .45; }
.fun-skill.on { opacity: 1; border-color: rgba(143,208,255,.5); background: rgba(143,208,255,.08); }
.fun-skill b { display: block; font-size: 13.5px; color: #f5e9cf; }
.fun-skill span { display: block; font-size: 10.5px; color: #9a8f74; margin-top: 3px; line-height: 1.35; }
'''
io.open(p, 'w', encoding='utf-8').write(t)
print("style.css OK")
