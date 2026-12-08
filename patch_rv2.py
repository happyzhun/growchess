# -*- coding: utf-8 -*-
# 复盘 UI 重写补丁：index.html / game.js / style.css
import re

base = r"D:/work/xiangqi-pro/app"

# ---------- 1) index.html ----------
p = base + "/index.html"
src = open(p, "r", encoding="utf-8").read()

new_rv = '''  <!-- 复盘分析面板（总览/逐着/成长 三页签；回看模式不关闭面板） -->
  <div class="rv-overlay" id="rvOverlay">
    <div class="rv-header">
      <button class="btn btn-secondary rv-backlist" id="rvBackList" style="display:none;">&lsaquo; 返回列表</button>
      <h2 class="rv-title" id="rvTitle">复盘分析</h2>
      <button class="btn btn-secondary rv-close" id="rvClose">关闭</button>
    </div>
    <div class="rv-progress" id="rvProgress" style="display:none;"></div>
    <div class="rv-tabs" id="rvTabs">
      <button class="rv-tab active" data-tab="overview">总览</button>
      <button class="rv-tab" data-tab="moves">逐着</button>
      <button class="rv-tab" data-tab="growth">成长</button>
    </div>
    <div class="rv-page rv-page-overview" id="rvPageOverview">
      <div class="rv-hero" id="rvHero"></div>
      <div class="rv-chips" id="rvChips"></div>
      <div class="rv-section-title">形势曲线（正=红优 · 底部圆点：绿最佳 / 紫好棋 / 橙错着 / 红大漏）</div>
      <canvas id="rvCanvas" class="rv-canvas"></canvas>
      <div id="rvQuickErr"></div>
    </div>
    <div class="rv-page rv-page-moves" id="rvPageMoves" style="display:none">
      <div class="rv-filters" id="rvFilters">
        <button class="rv-chip active" data-f="all">全部</button>
        <button class="rv-chip" data-f="bad">只看问题着</button>
        <button class="rv-chip" data-f="mine">只看我走的</button>
      </div>
      <div class="rv-moves" id="rvMoves"></div>
    </div>
    <div class="rv-page rv-page-growth" id="rvPageGrowth" style="display:none">
      <div id="rvGrowth"></div>
    </div>
    <div class="rv-player" id="rvPlayer">
      <button class="btn btn-secondary" id="rvPrev">&#9664;</button>
      <div class="rv-pos"><b id="rvPosLabel"></b><span id="rvPosNote"></span></div>
      <button class="btn btn-secondary" id="rvNext">&#9654;</button>
    </div>
  </div>'''

pat = re.compile(r'(<!-- 复盘分析面板[\s\S]*?)<div class="rv-overlay"[\s\S]*?</div>\s*(?=\n\s*<script)', re.M)
src2, n1 = pat.subn(lambda m: m.group(1) + new_rv + "\n", src, count=1)
assert n1 == 1, "rv block not replaced"

old_ctl = '<button class="btn btn-secondary" id="resignBtn">认输</button>'
assert old_ctl in src2, "resignBtn not found"
src2 = src2.replace(old_ctl, old_ctl + '\n        <button class="btn btn-secondary" id="openReviewBtn" style="display:none;">复盘</button>', 1)

src2 = src2.replace('js/review.js?v=6', 'js/review.js?v=7')
src2 = src2.replace('js/game.js?v=31', 'js/game.js?v=32')
src2 = src2.replace('css/style.css?v=22', 'css/style.css?v=23')
open(p, "w", encoding="utf-8", newline="").write(src2)
print("index.html OK")

# ---------- 2) game.js ----------
p = base + "/js/game.js"
src = open(p, "r", encoding="utf-8").read()

old = "    resignBtn: document.getElementById('resignBtn'),"
assert old in src, "el map resignBtn"
src = src.replace(old, old + "\n    openReviewBtn: document.getElementById('openReviewBtn'),", 1)

old = """  if (el.modalReviewBtn) {
    el.modalReviewBtn.style.display = (hasHuman && game.moveHistory.length >= 4) ? 'inline-block' : 'none';
  }"""
assert old in src, "showModal review block"
new = old + """
  if (el.openReviewBtn) {
    el.openReviewBtn.style.display = (hasHuman && game.moveHistory.length >= 4) ? '' : 'none';
  }"""
src = src.replace(old, new, 1)

old = "function initGame() {"
assert old in src, "initGame"
src = src.replace(old, old + "\n  if (window.el && el.openReviewBtn) el.openReviewBtn.style.display = 'none';", 1)

old = """  // 复盘分析
  if (el.modalReviewBtn) {"""
assert old in src, "review listener anchor"
new = """  // 复盘分析（对局结束后可随时从底部栏回看）
  if (el.openReviewBtn) {
    el.openReviewBtn.addEventListener('click', () => {
      if (window.XQReview) XQReview.smartOpen();
    });
  }
  if (el.modalReviewBtn) {"""
src = src.replace(old, new, 1)

open(p, "w", encoding="utf-8", newline="").write(src)
print("game.js OK")

# ---------- 3) style.css ----------
p = base + "/css/style.css"
src = open(p, "r", encoding="utf-8").read()
marker = "/* ==================== 复盘分析面板 ==================== */"
i = src.index(marker)
head = src[:i]

# 移动端旧 rv 规则替换为新版
old_mobile = """  /* 复盘面板避开安全区 */
  .rv-overlay {
    padding: calc(12px + env(safe-area-inset-top)) 12px calc(12px + env(safe-area-inset-bottom));
  }
  .rv-nav { position: sticky; top: 0; background: rgba(20,16,10,.98); padding: 6px 0; z-index: 5; }
  /* 宜走提示换行显示，避免挤压 */
  .rv-row { flex-wrap: wrap; }
  .rv-bmv { flex-basis: 100%; text-align: right; opacity: .75; font-family: inherit; }"""
new_mobile = """  /* 复盘面板：全屏、避开安全区 */
  .rv-header { padding-top: calc(12px + env(safe-area-inset-top)); }
  .rv-hero { flex-direction: column; align-items: flex-start; gap: 14px; }
  .rv-player { padding-bottom: calc(8px + env(safe-area-inset-bottom)); }
  .rv-row { flex-wrap: wrap; }
  .rv-bmv { flex-basis: 100%; text-align: right; opacity: .8; }
  .rv-gstats { grid-template-columns: repeat(2, 1fr) !important; }
  .rv-tab { flex: 1; text-align: center; padding: 8px 0; }"""
assert old_mobile in head, "mobile rv block"
head = head.replace(old_mobile, new_mobile, 1)

new_css = marker + r'''
.rv-overlay {
  position: fixed; inset: 0; z-index: 300;
  background: #171208; color: #ece5d8;
  display: none; flex-direction: column;
}
.rv-overlay.show { display: flex; }
.rv-header {
  display: flex; align-items: center; gap: 12px;
  padding: 12px 16px 8px; border-bottom: 1px solid rgba(255,255,255,.08);
}
.rv-title { margin: 0 auto; font-size: 18px; font-weight: 600; letter-spacing: 2px; }
.rv-backlist { padding: 6px 10px; flex: 0 0 auto; }
.rv-close { padding: 6px 14px; flex: 0 0 auto; }
.rv-tabs { display: flex; gap: 4px; padding: 8px 16px 0; }
.rv-tab {
  padding: 8px 22px; border: none; border-radius: 8px 8px 0 0; cursor: pointer;
  background: rgba(255,255,255,.06); color: #b9b0a0; font-size: 15px;
}
.rv-tab.active { background: #d4a017; color: #171208; font-weight: 700; }
.rv-page { flex: 1; overflow-y: auto; padding: 14px 16px 20px; -webkit-overflow-scrolling: touch; }
.rv-overlay.rv-review .rv-tabs, .rv-overlay.rv-review .rv-page { display: none; }
.rv-progress { margin: 10px 16px 0; }
.rv-bar { height: 8px; background: rgba(255,255,255,.12); border-radius: 4px; overflow: hidden; }
.rv-bar-fill { height: 100%; background: #d4a017; transition: width .2s; }
.rv-prog-text { font-size: 12px; opacity: .7; }

/* 总览 */
.rv-hero { display: flex; align-items: center; gap: 22px; margin: 6px 0 14px; }
.rv-ring {
  width: 116px; height: 116px; border-radius: 50%; flex: 0 0 auto;
  background: conic-gradient(#d4a017 calc(var(--p, 0) * 1%), rgba(255,255,255,.10) 0);
  display: grid; place-items: center;
}
.rv-ring-in {
  width: 92px; height: 92px; border-radius: 50%; background: #171208;
  display: grid; place-items: center; text-align: center;
}
.rv-acc { font-size: 34px; font-weight: 700; color: #d4a017; line-height: 1.1; }
.rv-acc-label { font-size: 11px; opacity: .6; }
.rv-hero-side { display: flex; flex-direction: column; gap: 8px; }
.rv-grade-badge {
  display: inline-block; width: max-content; padding: 4px 14px; border-radius: 999px;
  background: #1d4d2b; color: #7fd08a; font-size: 16px; font-weight: 700;
}
.rv-meta { font-size: 14px; opacity: .85; }
.rv-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 12px; }
.rv-chip.cnt { padding: 3px 10px; border-radius: 999px; background: rgba(255,255,255,.07); font-size: 13px; }
.rv-best-c { color: #7fd08a; } .rv-good-c { color: #b4a7ff; } .rv-soft-c { color: #d9c76a; }
.rv-mist-c { color: #f0a35c; } .rv-blun-c { color: #f27272; }
.rv-section-title { font-size: 13px; opacity: .65; margin: 14px 0 6px; letter-spacing: 1px; }
.rv-canvas { width: 100%; height: 150px; background: rgba(255,255,255,.04); border-radius: 8px; }
.rv-trend { height: 130px; }
.rv-errlist { display: flex; flex-direction: column; gap: 4px; }
.rv-erritem {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px;
  border-radius: 8px; background: rgba(255,255,255,.05); cursor: pointer; font-size: 14px;
}
.rv-erritem:hover { background: rgba(212,160,23,.15); }
.rv-erritem b { font-weight: 600; }
.rv-empty { padding: 14px; font-size: 13px; opacity: .55; }

/* 逐着 */
.rv-filters { display: flex; gap: 6px; margin-bottom: 8px; }
.rv-chip {
  padding: 5px 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,.15);
  background: transparent; color: #b9b0a0; font-size: 13px; cursor: pointer;
}
.rv-chip.active { background: #d4a017; color: #171208; border-color: #d4a017; font-weight: 600; }
.rv-moves { display: flex; flex-direction: column; gap: 2px; }
.rv-row { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 6px; cursor: pointer; font-size: 14px; }
.rv-row:nth-child(odd) { background: rgba(255,255,255,.04); }
.rv-row:active, .rv-row:hover { background: rgba(255,255,255,.1); }
.rv-row.cur { outline: 1px solid #d4a017; }
.rv-no { width: 28px; opacity: .5; font-size: 12px; }
.rv-side { width: 20px; font-weight: 700; }
.rv-side-red { color: #e87a7a; } .rv-side-black { color: #9aa5b1; }
.rv-notation { flex: 1; }
.rv-tag { padding: 1px 8px; border-radius: 4px; font-size: 12px; background: rgba(255,255,255,.08); }
.rv-best { background: #1d4d2b; color: #7fd08a; }
.rv-good { background: #2e2a55; color: #b4a7ff; }
.rv-soft { background: #4d4423; color: #d9c76a; }
.rv-mist { background: #59391d; color: #f0a35c; }
.rv-blun { background: #5c2222; color: #f27272; }
.rv-loss { font-size: 12px; opacity: .55; min-width: 40px; text-align: right; }
.rv-bmv { font-size: 12px; opacity: .85; color: #9ecbff; }

/* 回看模式底栏 */
.rv-player { display: none; align-items: center; gap: 10px; padding: 8px 14px; border-top: 1px solid rgba(255,255,255,.1); background: #1d1710; }
.rv-overlay.rv-review .rv-player { display: flex; }
.rv-player .btn { padding: 10px 18px; font-size: 16px; }
.rv-pos { flex: 1; text-align: center; display: flex; flex-direction: column; gap: 2px; }
.rv-pos b { font-size: 14px; }
.rv-pos span { font-size: 12px; opacity: .75; color: #9ecbff; }

/* 成长页 */
.rv-gstats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 4px 0 6px; }
.rv-gstat { background: rgba(255,255,255,.06); border-radius: 10px; padding: 10px 8px; text-align: center; }
.rv-gstat b { display: block; font-size: 20px; color: #d4a017; }
.rv-gstat span { font-size: 11px; opacity: .6; }
.rv-bars { display: flex; flex-direction: column; gap: 6px; }
.rv-barline { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.rv-barline span { width: 34px; opacity: .8; }
.rv-barline b { width: 32px; text-align: right; color: #d4a017; }
.rv-bar2 { flex: 1; height: 10px; border-radius: 5px; background: rgba(255,255,255,.1); overflow: hidden; }
.rv-bar2 i { display: block; height: 100%; background: linear-gradient(90deg, #8a6a12, #d4a017); border-radius: 5px; }
.rv-insights { margin: 4px 0; padding-left: 20px; font-size: 13.5px; line-height: 1.7; }
.rv-insights li { margin: 4px 0; }
.rv-games { display: flex; flex-direction: column; gap: 4px; }
.rv-gamerow { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,.05); font-size: 13px; }
.rv-gdate { opacity: .6; min-width: 82px; }
.rv-w { color: #7fd08a; font-weight: 700; } .rv-l { color: #f27272; font-weight: 700; } .rv-d { color: #b9b0a0; font-weight: 700; }
.rv-gacc { margin-left: auto; color: #d4a017; }
.rv-open { padding: 4px 12px; font-size: 12px; }
.btn-small { padding: 4px 10px; font-size: 12px; }
'''
open(p, "w", encoding="utf-8", newline="").write(head + new_css)
print("style.css OK")
