# -*- coding: utf-8 -*-
# 趣味系统接入：index.html / game.js / review.js / style.css
import io, sys

def rd(p): return io.open(p, encoding='utf-8').read()
def wr(p, s): io.open(p, 'w', encoding='utf-8').write(s)

def rep(s, old, new, tag):
    if s.count(old) != 1:
        print('FAIL', tag, 'count=', s.count(old)); sys.exit(1)
    return s.replace(old, new)

# ---------------- index.html ----------------
p = 'app/index.html'
s = rd(p)
s = rep(s,
'''        <span id="turnText">红方走棋</span>
      </div>''',
'''        <span id="turnText">红方走棋</span>
      </div>
      <div class="rank-pill" id="rankPill"></div>''', 'rankPill')
s = rep(s,
'''        <label class="ai-toggle-label bgm-toggle-label">
          <input type="checkbox" id="bgmToggle" checked>
          <span id="bgmToggleText">背景音乐</span>
        </label>
      </div>''',
'''        <label class="ai-toggle-label bgm-toggle-label">
          <input type="checkbox" id="bgmToggle" checked>
          <span id="bgmToggleText">背景音乐</span>
        </label>
        <div class="difficulty-row">
          <label class="difficulty-label" for="skinPSel">棋子皮肤</label>
          <select id="skinPSel" class="difficulty-select"></select>
        </div>
        <div class="difficulty-row">
          <label class="difficulty-label" for="skinBSel">棋盘皮肤</label>
          <select id="skinBSel" class="difficulty-select"></select>
        </div>
      </div>''', 'skins')
s = rep(s,
'''      <button class="rv-tab" data-tab="growth">成长</button>
    </div>''',
'''      <button class="rv-tab" data-tab="growth">成长</button>
      <button class="rv-tab" data-tab="fun">成就</button>
    </div>''', 'rvtab')
s = rep(s,
'''    <div class="rv-page rv-page-growth" id="rvPageGrowth" style="display:none">
      <div id="rvGrowth"></div>
    </div>''',
'''    <div class="rv-page rv-page-growth" id="rvPageGrowth" style="display:none">
      <div id="rvGrowth"></div>
    </div>
    <div class="rv-page rv-page-fun" id="rvPageFun" style="display:none">
      <div id="rvFun"></div>
    </div>''', 'rvfunpage')
s = rep(s,
'''  <script src="js/game.js?v=35"></script>
  <script src="js/review.js?v=8"></script>''',
'''  <script src="js/game.js?v=36"></script>
  <script src="js/fun.js?v=1"></script>
  <script src="js/review.js?v=9"></script>''', 'scripts')
s = rep(s, 'style.css?v=25', 'style.css?v=26', 'cssver')
wr(p, s); print('index.html OK')

# ---------------- game.js ----------------
p = 'app/js/game.js'
s = rd(p)
s = rep(s,
'''function endGame(winner, reason) {
  game.gameOver = true;
  game.winner = winner;
  game.resultReason = reason;
  showModal(winner, reason);
}''',
'''function endGame(winner, reason) {
  game.gameOver = true;
  game.winner = winner;
  game.resultReason = reason;
  if (window.XQFun) { try { XQFun.onEnd(winner, reason); } catch (e) {} }
  showModal(winner, reason);
}''', 'endgame')
# 动画分支
s = rep(s,
'''      saveSnapshot();
      game.selectedPos = null;
      game.validMoves = [];
      renderAll();

      // 落地脉冲效果''',
'''      if (window.XQFun) { try { XQFun.onMove(code, captured, game.inCheck, toRow, toCol); } catch (e) {} }
      saveSnapshot();
      game.selectedPos = null;
      game.validMoves = [];
      renderAll();

      // 落地脉冲效果''', 'fx-anim')
# 立即分支
s = rep(s,
'''    saveSnapshot();
    game.selectedPos = null;
    game.validMoves = [];
    renderAll();

    if (!game.gameOver && isAIControlled(game.currentPlayer)) {''',
'''    if (window.XQFun) { try { XQFun.onMove(code, captured, game.inCheck, toRow, toCol); } catch (e) {} }
    saveSnapshot();
    game.selectedPos = null;
    game.validMoves = [];
    renderAll();

    if (!game.gameOver && isAIControlled(game.currentPlayer)) {''', 'fx-immediate')
# initGame 重置当局吃子计数
s = rep(s,
'''  // 如果红方由 AI 控制，AI 先行
  if (isAIControlled(game.currentPlayer) && !game.gameOver) {
    triggerAI();
  }
}

function saveSnapshot() {''',
'''  if (window.XQFun) { try { XQFun.onNewGame(); } catch (e) {} }

  // 如果红方由 AI 控制，AI 先行
  if (isAIControlled(game.currentPlayer) && !game.gameOver) {
    triggerAI();
  }
}

function saveSnapshot() {''', 'newgame')
wr(p, s); print('game.js OK')

# ---------------- review.js ----------------
p = 'app/js/review.js'
s = rd(p)
s = rep(s, "'rvPageOverview','rvPageMoves','rvPageGrowth',",
           "'rvPageOverview','rvPageMoves','rvPageGrowth','rvPageFun','rvFun',", 'el-list')
s = rep(s,
'''    el.rvPageGrowth.style.display = tab === 'growth' ? '' : 'none';''',
'''    el.rvPageGrowth.style.display = tab === 'growth' ? '' : 'none';
    el.rvPageFun.style.display = tab === 'fun' ? '' : 'none';''', 'showTab-disp')
s = rep(s,
'''    if (tab === 'growth') renderGrowth();
  }''',
'''    if (tab === 'growth') renderGrowth();
    if (tab === 'fun') renderFun();
  }''', 'showTab-call')
render_fun = '''
  // ===== 成就页（段位/曲线/徽章/皮肤） =====
  function renderFun() {
    var page = el.rvFun;
    if (!window.XQFun) { page.innerHTML = '<div class="rv-meta">趣味系统未加载</div>'; return; }
    var a = XQFun.api(), s = a.state;
    var nr = a.nextRank();
    var prog = nr ? Math.max(0, Math.min(100, Math.round((s.pts - a.rank.min) / (nr.min - a.rank.min) * 100))) : 100;
    var html = '<div class="fun-rankcard">' +
      '<div class="fun-rankbadge" style="border-color:' + a.rankColor(s.rankIdx) + ';color:' + a.rankColor(s.rankIdx) + '">' + a.rank.n + '</div>' +
      '<div class="fun-rankside"><div class="fun-pts">积分 ' + (1000 + s.pts) + ' · 战绩 ' + s.wins + '胜' + s.losses + '负</div>' +
      (nr ? '<div class="fun-next">距「' + nr.n + '」还需 ' + (nr.min - s.pts) + ' 分</div><div class="fun-bar"><div style="width:' + prog + '%"></div></div>'
          : '<div class="fun-next">已达最高段位「' + a.rank.n + '」</div>') +
      (s.streak > 0 ? '<div class="fun-streak">🔥 当前连胜 ' + s.streak + ' · 历史最高 ' + s.bestStreak + '</div>' : '') +
      '</div></div>';

    html += '<div class="rv-section-title">段位成长曲线</div><canvas id="rvFunCanvas" class="rv-canvas"></canvas>';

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
'''
s = rep(s, '  // ===== 总览页 =====', render_fun + '  // ===== 总览页 =====', 'renderFun')
wr(p, s); print('review.js OK')

# ---------------- style.css 追加 ----------------
css = u'''
/* ==================== 趣味系统 ==================== */
.rank-pill { display: inline-block; margin: 6px 0 2px; padding: 3px 12px;
  border: 1px solid #8d9aae; border-radius: 999px; font-size: 12px; font-weight: 700;
  color: #8d9aae; letter-spacing: .5px; }

/* ---- 招式特效 ---- */
.fx { position: absolute; transform: translate(-50%, -50%); pointer-events: none; z-index: 70; }
@keyframes fxSweep { 0% { opacity: 0; transform: translate(-50%,-50%) scaleX(.1); }
  25% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%,-50%) scaleX(1); } }
.fx-slash { width: 160%; height: 5px; border-radius: 3px;
  background: linear-gradient(90deg, transparent, #eef4ff 30%, #cfe0ff 50%, #eef4ff 70%, transparent);
  box-shadow: 0 0 12px rgba(190,220,255,.8); animation: fxSweep .7s ease-out forwards; }
@keyframes fxRing { 0% { opacity: .9; transform: translate(-50%,-50%) scale(.3); }
  100% { opacity: 0; transform: translate(-50%,-50%) scale(1.9); } }
.fx-boom { width: 46px; height: 46px; border-radius: 50%;
  border: 3px solid #ffb347; box-shadow: 0 0 14px rgba(255,179,71,.7);
  animation: fxRing .65s ease-out forwards; }
.fx-smash { width: 64px; height: 64px; border-radius: 50%;
  border: 2px solid #fff; opacity: .8; animation: fxRing .8s .05s ease-out forwards; }
.fx-dust { width: 24px; height: 24px; border-radius: 50%;
  border: 2px solid rgba(210,190,150,.9); animation: fxRing .5s ease-out forwards; }
.fx-hoof { width: 34px; height: 34px; border-radius: 50%;
  border: 2px dashed rgba(180,140,90,.9); animation: fxRing .8s ease-out forwards; }
.fx-seal { width: 44px; height: 44px; border-radius: 8px;
  border: 2px solid rgba(150,190,230,.85); animation: fxSeal .6s ease-out forwards; }
@keyframes fxSeal { 0% { opacity: .9; transform: translate(-50%,-50%) rotate(0) scale(.4); }
  100% { opacity: 0; transform: translate(-50%,-50%) rotate(90deg) scale(1.4); } }
.fx-gold { width: 60px; height: 60px; border-radius: 50%;
  background: radial-gradient(circle, rgba(255,215,90,.85), rgba(255,215,90,0) 70%);
  animation: fxRing .8s ease-out forwards; }
.fx-checkring { width: 70px; height: 70px; border-radius: 50%;
  border: 4px solid rgba(240,80,70,.95); box-shadow: 0 0 20px rgba(240,80,70,.7);
  animation: fxCheck 1.2s ease-out forwards; }
@keyframes fxCheck { 0%,30% { transform: translate(-50%,-50%) scale(1); opacity: 1; }
  60% { transform: translate(-50%,-50%) scale(1.15); opacity: .8; }
  100% { transform: translate(-50%,-50%) scale(1); opacity: 0; } }
@keyframes fxShake { 0%,100% { transform: translateX(0); }
  20% { transform: translateX(-4px); } 40% { transform: translateX(4px); }
  60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }
body.fx-shake .board-wrapper { animation: fxShake .35s; }
@keyframes fxPulse { 0% { opacity: .55; } 100% { opacity: 0; } }
body.fx-checkpulse::after { content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 3500;
  box-shadow: inset 0 0 90px 30px rgba(240,60,50,.55); animation: fxPulse .7s ease-out forwards; }

/* ---- 赢棋/输棋结算 ---- */
.winfx { position: fixed; inset: 0; z-index: 4200; display: flex; align-items: center;
  justify-content: center; background: rgba(8,6,3,.78); cursor: pointer; overflow: hidden; }
.winfx-card { text-align: center; animation: winPop .35s cubic-bezier(.2,1.4,.4,1);
  padding: 28px 34px; max-width: 86vw; }
@keyframes winPop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.winfx-big { font-size: 88px; font-weight: 900; letter-spacing: 4px;
  text-shadow: 0 6px 24px rgba(0,0,0,.6); }
.winfx-win .winfx-big { color: #ffd54a; }
.winfx-lose .winfx-big { color: #9fb0c8; }
.winfx-sub { color: #dfe5ef; font-size: 16px; margin-top: 6px; }
.winfx-pts { font-size: 18px; font-weight: 700; margin-top: 12px; }
.winfx-pts.up { color: #7dd89a; } .winfx-pts.down { color: #f08d86; }
.winfx-rankup { margin-top: 10px; color: #ffd54a; font-weight: 800; font-size: 17px; }
.winfx-locks { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
.winfx-badge, .winfx-skin { color: #fff; background: rgba(255,255,255,.12);
  border-radius: 8px; padding: 6px 12px; font-size: 14px; }
.winfx-tip { margin-top: 18px; color: rgba(255,255,255,.5); font-size: 12px; }
@keyframes confFall { to { top: 108vh; transform: rotate(var(--r)); } }
.winfx-conf { position: absolute; top: -6vh; width: var(--w); height: calc(var(--w) * .45);
  background: var(--c); border-radius: 2px; animation: confFall 2.8s linear var(--d) infinite; }

/* ---- 棋子皮肤（滤镜换装，零布局风险） ---- */
body[data-skin-p="moonyu"] .piece img, body[data-skin-p="moonyu"] .piece-fallback {
  filter: grayscale(.5) brightness(.82) contrast(1.25) sepia(.12); }
body[data-skin-p="moonyu"] .piece { box-shadow: 0 0 0 2px rgba(95,145,135,.6), 0 4px 10px rgba(0,0,0,.45); }
body[data-skin-p="candy"] .piece img, body[data-skin-p="candy"] .piece-fallback {
  filter: saturate(1.75) brightness(1.14) hue-rotate(-12deg); }
body[data-skin-p="candy"] .piece { box-shadow: 0 3px 8px rgba(230,120,150,.4); }
body[data-skin-p="chijin"] .piece img, body[data-skin-p="chijin"] .piece-fallback {
  filter: sepia(.5) saturate(1.65) brightness(1.05); }
body[data-skin-p="chijin"] .piece { box-shadow: 0 0 0 2px rgba(212,160,23,.65), 0 4px 10px rgba(0,0,0,.45); }
body[data-skin-p="neon"] .piece img, body[data-skin-p="neon"] .piece-fallback {
  filter: brightness(.85) saturate(2.4) contrast(1.12); }
body[data-skin-p="neon"] .piece.red { box-shadow: 0 0 12px rgba(255,45,120,.8); }
body[data-skin-p="neon"] .piece.black { box-shadow: 0 0 12px rgba(22,215,255,.8); }

/* ---- 棋盘皮肤 ---- */
body[data-skin-b="bamboo"] .board-bg { filter: hue-rotate(72deg) saturate(.85) brightness(1.02); }
body[data-skin-b="night"] .board-bg { filter: brightness(.58) saturate(.75) contrast(1.08); }
body[data-skin-b="ice"] .board-bg { filter: hue-rotate(165deg) saturate(.55) brightness(1.12); }
body[data-skin-b="dojo"] .board-bg { filter: sepia(.55) hue-rotate(-20deg) saturate(1.15) contrast(1.05); }

/* ---- 成就页 ---- */
.fun-rankcard { display: flex; align-items: center; gap: 18px; padding: 14px 16px;
  background: rgba(255,255,255,.05); border-radius: 12px; margin-bottom: 12px; }
.fun-rankbadge { min-width: 84px; text-align: center; font-size: 22px; font-weight: 900;
  padding: 14px 10px; border: 2px solid; border-radius: 12px; letter-spacing: 2px; }
.fun-pts { font-size: 15px; font-weight: 700; color: #eee; }
.fun-next { color: rgba(255,255,255,.65); font-size: 13px; margin-top: 6px; }
.fun-bar { height: 8px; background: rgba(255,255,255,.12); border-radius: 5px; margin-top: 6px; overflow: hidden; }
.fun-bar div { height: 100%; background: linear-gradient(90deg, #4f8ef7, #7dd89a); border-radius: 5px; }
.fun-streak { margin-top: 8px; color: #f0a13c; font-size: 13px; }
.fun-badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; margin-bottom: 14px; }
.fun-badge { background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
  border-radius: 10px; padding: 10px 6px; text-align: center; opacity: .45; }
.fun-badge.on { opacity: 1; border-color: rgba(255,213,74,.5); background: rgba(255,213,74,.08); }
.fun-bicon { font-size: 24px; }
.fun-bname { font-size: 13px; font-weight: 700; margin-top: 4px; color: #eee; }
.fun-bdesc { font-size: 11px; color: rgba(255,255,255,.55); margin-top: 2px; }
.fun-skins { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; margin-bottom: 14px; }
.fun-skin { background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
  border-radius: 10px; padding: 10px 6px; text-align: center; font-size: 12px; color: #ddd;
  cursor: pointer; }
.fun-skin.locked { opacity: .45; cursor: default; }
.fun-sreq { font-size: 10px; color: rgba(255,255,255,.5); margin-top: 3px; }
.fun-pvs { display: inline-flex; width: 40px; height: 40px; border-radius: 50%;
  align-items: center; justify-content: center; font-size: 20px; font-weight: 800; color: #b03a2e;
  background: radial-gradient(circle at 35% 30%, #f6e3b8, #e0c184 70%, #c9a86a);
  border: 2px solid #a8834b; margin-bottom: 6px; }
.fun-pvs.pv-moonyu { filter: grayscale(.5) brightness(.82) contrast(1.25) sepia(.12); }
.fun-pvs.pv-candy { filter: saturate(1.75) brightness(1.14) hue-rotate(-12deg); }
.fun-pvs.pv-chijin { filter: sepia(.5) saturate(1.65) brightness(1.05); }
.fun-pvs.pv-neon { filter: brightness(.85) saturate(2.4) contrast(1.12);
  box-shadow: 0 0 10px rgba(255,45,120,.7); }
.fun-bswatch { display: block; width: 100%; max-width: 64px; height: 40px; margin: 0 auto 6px;
  border-radius: 6px; background-image: url(../images/bg.png); background-size: cover; background-position: center; }
.fun-bswatch.bs-bamboo { filter: hue-rotate(72deg) saturate(.85) brightness(1.02); }
.fun-bswatch.bs-night { filter: brightness(.58) saturate(.75) contrast(1.08); }
.fun-bswatch.bs-ice { filter: hue-rotate(165deg) saturate(.55) brightness(1.12); }
.fun-bswatch.bs-dojo { filter: sepia(.55) hue-rotate(-20deg) saturate(1.15) contrast(1.05); }

/* ---- 提示气泡 ---- */
.fun-toast { position: fixed; left: 50%; bottom: calc(80px + env(safe-area-inset-bottom));
  transform: translateX(-50%) translateY(20px); z-index: 4300;
  background: rgba(20,16,8,.94); color: #f5e9c8; border: 1px solid rgba(255,213,74,.4);
  padding: 9px 18px; border-radius: 999px; font-size: 14px; opacity: 0; pointer-events: none;
  transition: opacity .25s, transform .25s; max-width: 86vw; text-align: center; }
.fun-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
'''
io.open('app/css/style.css', 'a', encoding='utf-8').write(css)
print('style.css OK')
print('ALL_OK')
