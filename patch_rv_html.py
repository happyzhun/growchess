# -*- coding: utf-8 -*-
# 复盘 UI 重写补丁：index.html / game.js（style.css、review.js 另行处理）
import re

base = r"D:/work/xiangqi-pro/app"

# ---------- 1) index.html: 替换 rv-overlay 块 + 控制栏加复盘按钮 ----------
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

if "'resignBtn'" in src:
    src = src.replace("'resignBtn'", "'resignBtn','openReviewBtn'", 1)
elif '"resignBtn"' in src:
    src = src.replace('"resignBtn"', '"resignBtn","openReviewBtn"', 1)
else:
    raise SystemExit("resignBtn id list not found in game.js")

old = "if (el.modalReviewBtn && window.XQReview && hasHuman && game.moveHistory.filter(function (m) { return m.fenBefore && m.fenAfter; }).length >= 4) {"
assert old in src, "modalReviewBtn block not found"
new = old + "\n            if (el.openReviewBtn) el.openReviewBtn.style.display = '';\n        }\n        if (false) {"
src = src.replace(old, new, 1)

old = "function initGame() {"
assert old in src, "initGame not found"
src = src.replace(old, old + "\n        if (window.el && el.openReviewBtn) el.openReviewBtn.style.display = 'none';", 1)

old = "el.modalReviewBtn.addEventListener('click', function () {"
assert old in src, "modalReviewBtn listener not found"
new = ("el.openReviewBtn.addEventListener('click', function () {\n"
       "            if (window.XQReview) XQReview.smartOpen();\n"
       "        });\n        " + old)
src = src.replace(old, new, 1)

open(p, "w", encoding="utf-8", newline="").write(src)
print("game.js OK")
