# -*- coding: utf-8 -*-
import io, sys, re

def rp(txt, old, new, label):
    c = txt.count(old)
    if c != 1:
        print(f"FAIL {label}: count={c}"); sys.exit(1)
    return txt.replace(old, new)

# ---------- index.html ----------
p = 'app/index.html'
t = io.open(p, encoding='utf-8').read()
if 'nickInput' not in t:
    t = rp(t, '''        <div class="difficulty-row">
          <label class="difficulty-label" for="skinPSel">棋子皮肤</label>''',
       '''        <div class="profile-title">个人档案</div>
        <div class="profile-row"><input id="nickInput" class="nick-input" maxlength="10" placeholder="输入昵称"></div>
        <div class="avatar-picker" id="avatarPicker"></div>
        <div class="difficulty-row">
          <label class="difficulty-label" for="skinPSel">棋子皮肤</label>''', 'html profile')
    t = rp(t, 'fun.js?v=2', 'fun.js?v=3', 'fun ver')
    t = rp(t, 'review.js?v=10', 'review.js?v=11', 'review ver')
    t = rp(t, 'style.css?v=28', 'style.css?v=29', 'css ver')
    io.open(p, 'w', encoding='utf-8').write(t)
    print("index.html OK")
else:
    print("index.html already patched, skip")

# ---------- review.js: 成就页顶部个人卡 + 曲线图例 ----------
p = 'app/js/review.js'
t = io.open(p, encoding='utf-8').read()
t = rp(t, "var html = '<div class=\"fun-rankcard\">' +",
       '''var me = a.profile || { name: '小棋手', avatar: '🦊' };
    var mname = String(me.name || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    var html = '<div class="fun-me"><div class="fun-me-av">' + (me.avatar || '🦊') + '</div><div class="fun-me-info">' +
      '<div class="fun-me-name">' + mname + '</div>' +
      '<div class="fun-me-sub">' + s.games + ' 局 · ' + s.wins + ' 胜 ' + s.losses + ' 负 · 最长连胜 ' + s.bestStreak + ' · 累计吃子 ' + s.caps + ' · 将军 ' + s.checks + '</div>' +
      '</div></div>' +
      '<div class="fun-rankcard">' +''', 'fun me card')
t = rp(t, "html += '<div class=\"rv-section-title\">段位成长曲线</div><canvas id=\"rvFunCanvas\" class=\"rv-canvas\"></canvas>';",
       "html += '<div class=\"rv-section-title\">段位成长曲线</div><canvas id=\"rvFunCanvas\" class=\"rv-canvas\"></canvas><div class=\"fun-curve-legend\">积分曲线：0 → ' + s.pts + '（每局一个点）</div>';", 'curve legend')
io.open(p, 'w', encoding='utf-8').write(t)
print("review.js OK")

# ---------- style.css: 整段替换 fun 样式 ----------
p = 'app/css/style.css'
t = io.open(p, encoding='utf-8').read()
idx = t.find('/* ==================== 趣味系统')
if idx < 0:
    print("FAIL css marker"); sys.exit(1)
t = t[:idx]
t += r'''/* ==================== 趣味系统 v2：酷炫特效 / 结算 / 档案 ==================== */
.rank-pill {
  display: inline-block; margin-top: 4px; padding: 3px 10px; border-radius: 999px;
  border: 1px solid; font-size: 12px; letter-spacing: 1px;
}

/* ---- 特效基础：外层定位、内层动画、翻转反旋转 ---- */
.fx { position: absolute; transform: translate(-50%, -50%); pointer-events: none; z-index: 100; }
.fx .fxi { position: relative; width: 100%; height: 100%; }
#boardContainer.flipped .fx .fxrot { transform: rotate(180deg); }

.fx-typeRing {
  border: 4px solid #fff; border-radius: 50%; opacity: 0;
  animation: fxRingOut .7s ease-out;
}
@keyframes fxRingOut {
  0% { transform: scale(.35); opacity: 0; }
  14% { opacity: 1; }
  55% { opacity: .8; }
  100% { transform: scale(1.95); opacity: 0; }
}

.fx-boom2 {
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255,255,255,.9) 0%, rgba(255,220,120,.55) 35%, rgba(255,120,60,0) 70%);
  animation: fxBoom2 .85s ease-out;
}
@keyframes fxBoom2 {
  0% { transform: scale(.25); opacity: 1; }
  35% { transform: scale(1.12); opacity: .92; }
  100% { transform: scale(1.65); opacity: 0; }
}

.fx-ghost { z-index: 1; }
.fx-ghost img {
  width: 100%; display: block; opacity: 0;
  filter: drop-shadow(0 0 10px rgba(255,255,255,.6));
  animation: fxDissolve .5s ease-out forwards;
}
@keyframes fxDissolve { 0% { opacity: .5; } 100% { opacity: 0; transform: scale(.92); } }

.fx-slashbeam {
  height: 16px; border-radius: 10px; z-index: 98;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,.85) 35%, #a5d8ff 90%);
  transform: translate(-50%, -50%) rotate(var(--ang, 0deg));
  filter: blur(.6px) drop-shadow(0 0 10px #8fd0ff);
  animation: fxBeam .65s ease-out;
}
@keyframes fxBeam {
  0% { opacity: 0; } 12% { opacity: .95; } 100% { opacity: 0; }
}

.fx-slam { z-index: 130; }
.fx-bigtext {
  display: block; white-space: nowrap; font-weight: 900; line-height: 1.05;
  -webkit-text-stroke: 3px rgba(255,255,255,.92); paint-order: stroke fill;
  text-shadow: 0 5px 18px rgba(0,0,0,.55);
  animation: fxSlam 1s cubic-bezier(.2,1.5,.4,1) forwards;
}
.fx-pop-red { font-size: 58px; color: #e8452c; }
.fx-pop-black { font-size: 58px; color: #33383f; }
.fx-checktext { font-size: 76px; color: #ff3b30; -webkit-text-stroke-width: 4px; animation-duration: 1.25s; }
.fx-matetext { font-size: 92px; color: #ffd54a; -webkit-text-stroke: 5px #8a2417; animation-duration: 1.55s; }
@keyframes fxSlam {
  0% { transform: scale(2.7) rotate(-9deg); opacity: 0; }
  16% { opacity: 1; }
  30% { transform: scale(.9) rotate(2.5deg); }
  44% { transform: scale(1.08) rotate(-1.5deg); }
  70% { transform: scale(1); opacity: 1; }
  100% { transform: scale(1.04) translateY(-16px); opacity: 0; }
}

.fx-checkring {
  border: 5px double #ff3b30; border-radius: 50%;
  box-shadow: 0 0 22px rgba(255,59,48,.9), inset 0 0 14px rgba(255,59,48,.7);
  animation: fxCheckRing .9s ease-out 2;
}
@keyframes fxCheckRing {
  0% { transform: scale(.5); opacity: 0; }
  20% { opacity: 1; }
  100% { transform: scale(1.35); opacity: 0; }
}

/* ---- 冲击帧：白闪 + 放射速度线 ---- */
.fx-impact { position: absolute; inset: 0; z-index: 150; pointer-events: none; }
.fx-impact-flash {
  position: absolute; inset: 0; background: #fff; opacity: 0;
  mix-blend-mode: overlay; animation: fxBlink .24s ease-out;
}
.fx-impact-strong .fx-impact-flash { mix-blend-mode: normal; animation-duration: .3s; }
@keyframes fxBlink { 0% { opacity: 0; } 18% { opacity: .9; } 100% { opacity: 0; } }
.fx-impact-lines {
  position: absolute; inset: -25%;
  background: repeating-conic-gradient(from 0deg, rgba(255,255,255,.34) 0deg 1.6deg, transparent 1.6deg 8deg);
  -webkit-mask: radial-gradient(circle at center, transparent 16%, #000 52%, transparent 84%);
  mask: radial-gradient(circle at center, transparent 16%, #000 52%, transparent 84%);
  opacity: 0; transform-origin: center; animation: fxLines .5s ease-out;
}
.fx-impact:not(.fx-impact-strong) .fx-impact-lines { display: none; }
@keyframes fxLines {
  0% { opacity: 0; transform: scale(1.7) rotate(0deg); }
  25% { opacity: .95; }
  100% { opacity: 0; transform: scale(1.02) rotate(7deg); }
}

/* ---- 震屏（作用于 board-wrapper，带旋转衰减） ---- */
.board-wrapper.fx-shake-sm { animation: fxShakeSm .3s ease-out; }
.board-wrapper.fx-shake-md { animation: fxShakeMd .4s ease-out; }
.board-wrapper.fx-shake-lg { animation: fxShakeLg .55s ease-out; }
@keyframes fxShakeSm { 0%,100% { transform: translate(0,0) rotate(0); } 25% { transform: translate(-2px,1px); } 50% { transform: translate(2px,-1px); } 75% { transform: translate(-1px,1px); } }
@keyframes fxShakeMd { 0%,100% { transform: translate(0,0) rotate(0); } 15% { transform: translate(-5px,2px) rotate(.3deg); } 35% { transform: translate(5px,-3px) rotate(-.3deg); } 55% { transform: translate(-4px,2px) rotate(.2deg); } 75% { transform: translate(3px,-1px); } }
@keyframes fxShakeLg { 0%,100% { transform: translate(0,0) rotate(0); } 12% { transform: translate(-9px,4px) rotate(.6deg); } 28% { transform: translate(9px,-5px) rotate(-.6deg); } 45% { transform: translate(-7px,3px) rotate(.4deg); } 62% { transform: translate(5px,-2px) rotate(-.25deg); } 80% { transform: translate(-3px,1px); } }

.board-wrapper.fx-invert { filter: invert(1) contrast(1.25) saturate(1.6); }

body.fx-checkpulse::after {
  content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 4100;
  background: radial-gradient(circle at center, transparent 52%, rgba(255,40,40,.34) 100%);
  animation: checkPulse .42s ease-in-out 2;
}
@keyframes checkPulse { 0%,100% { opacity: 0; } 50% { opacity: 1; } }

/* ---- 赢棋/输棋全屏结算 ---- */
.winfx { position: fixed; inset: 0; z-index: 4200; display: flex; align-items: center;
  justify-content: center; overflow: hidden; cursor: pointer;
  background: radial-gradient(circle at 50% 42%, rgba(30,22,6,.88), rgba(6,6,6,.96));
  animation: winFade .25s ease-out; }
.winfx-lose { background: radial-gradient(circle at 50% 42%, rgba(14,18,30,.9), rgba(4,6,10,.96)); }
@keyframes winFade { from { opacity: 0; } to { opacity: 1; } }
.winfx-card { text-align: center; animation: winPop .35s cubic-bezier(.2,1.4,.4,1);
  padding: 28px 34px; max-width: 86vw;
  background: rgba(22,17,9,.96); border: 1px solid rgba(255,213,74,.25);
  border-radius: 16px; box-shadow: 0 12px 48px rgba(0,0,0,.6); }
@keyframes winPop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.winfx-who { color: #ffd88a; font-size: 14px; margin-bottom: 8px; }
.winfx-big { font-size: 96px; font-weight: 700; line-height: 1.15;
  background: linear-gradient(160deg, #ffe9a8, #f7b731);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  text-shadow: 0 0 32px rgba(247,183,49,.38); }
.winfx-lose .winfx-big { background: linear-gradient(160deg, #9aa7b8, #5f6b7a);
  -webkit-background-clip: text; background-clip: text; }
.winfx-sub { font-size: 17px; margin: 4px 0 10px; color: #f5e9cf; }
.winfx-pts { font-size: 24px; font-weight: 600; }
.winfx-pts.up { color: #ffd54a; }
.winfx-pts.down { color: #ff8a80; }
.winfx-rankup { margin-top: 10px; font-size: 18px; color: #ffd54a; animation: rankBlink .5s ease-in-out infinite alternate; }
@keyframes rankBlink { from { opacity: .55; } to { opacity: 1; } }
.winfx-locks { margin-top: 10px; display: flex; flex-direction: column; gap: 4px; }
.winfx-badge, .winfx-skin { font-size: 14px; color: #ffe9b0; animation: badgePop .4s cubic-bezier(.2,1.5,.4,1); }
@keyframes badgePop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.winfx-tip { margin-top: 16px; font-size: 12px; color: #9a8f74; }
.winfx-conf { position: absolute; top: -16px; width: var(--w, 8px); height: calc(var(--w, 8px) * 1.7);
  background: var(--c, #f7d154); border-radius: 2px;
  animation: confFall 2.4s linear var(--d, 0s) forwards; }
@keyframes confFall {
  0% { transform: translateY(-30px) rotate(0); opacity: 1; }
  100% { transform: translateY(105vh) rotate(var(--r, 360deg)); opacity: .6; }
}

/* ---- 个人档案（设置面板） ---- */
.profile-title { font-size: 13px; color: #c9b98f; letter-spacing: 2px; margin: 12px 0 6px; }
.profile-row { margin: 6px 0 8px; }
.nick-input { width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 10px;
  border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.07); color: #f2e8d5; font-size: 15px; }
.avatar-picker { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.avatar-opt { width: 42px; height: 42px; font-size: 22px; border-radius: 10px; cursor: pointer;
  background: rgba(255,255,255,.06); border: 1px solid transparent; color: inherit; }
.avatar-opt.on { border-color: #f7d154; background: rgba(247,209,84,.14); }

/* ---- 成就页 ---- */
.fun-me { display: flex; align-items: center; gap: 14px; margin-bottom: 14px;
  background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); border-radius: 14px; padding: 14px; }
.fun-me-av { width: 62px; height: 62px; border-radius: 50%; flex: 0 0 auto;
  display: flex; align-items: center; justify-content: center; font-size: 36px;
  background: rgba(247,209,84,.12); border: 2px solid rgba(247,209,84,.4); }
.fun-me-name { font-size: 18px; font-weight: 600; color: #f5e9cf; }
.fun-me-sub { font-size: 12.5px; color: #9a8f74; margin-top: 4px; }

.fun-rankcard { display: flex; flex-direction: column; gap: 6px; align-items: flex-start;
  background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); border-radius: 14px; padding: 14px 16px; }
.fun-rankbadge { padding: 6px 16px; border-radius: 999px; border: 1.5px solid; font-size: 18px; font-weight: 600; }
.fun-pts { color: #f5e9cf; font-size: 14px; }
.fun-next { color: #9a8f74; font-size: 12.5px; }
.fun-sect { margin: 18px 0 8px; font-size: 14px; color: #c9b98f; letter-spacing: 2px; }
.fun-curve { width: 100%; height: 150px; background: rgba(0,0,0,.22); border-radius: 10px; }
.fun-curve-legend { font-size: 11.5px; color: #877c63; margin-top: 4px; }
.fun-badges { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.fun-badge { background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); border-radius: 10px;
  padding: 10px 6px; text-align: center; opacity: .45; }
.fun-badge.on { opacity: 1; border-color: rgba(247,209,84,.5); background: rgba(247,209,84,.08); }
.fun-badge i { display: block; font-size: 24px; font-style: normal; }
.fun-badge b { display: block; font-size: 12.5px; margin: 4px 0 2px; color: #f5e9cf; }
.fun-badge span { display: block; font-size: 11px; color: #9a8f74; line-height: 1.35; }
.fun-skins { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.fun-skin { background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); border-radius: 10px;
  padding: 8px 4px; text-align: center; cursor: pointer; position: relative; }
.fun-skin.locked { opacity: .45; }
.fun-skin.cur { border-color: #f7d154; background: rgba(247,209,84,.12); }
.fun-skin b { display: block; font-size: 12px; margin-top: 6px; color: #f5e9cf; }
.fun-skin small { display: block; font-size: 10px; color: #9a8f74; }
.fun-pvs { display: inline-flex; gap: 2px; }
.fun-pvs i { font-style: normal; width: 22px; height: 22px; border-radius: 50%; display: inline-flex;
  align-items: center; justify-content: center; font-size: 13px; font-weight: 700; border: 1px solid rgba(0,0,0,.4); }
.pv-classic i { background: #e8d5b0; color: #2b2f36; }
.pv-classic i.r { color: #a2231d; }
.pv-moonyu i { background: #3c4a44; color: #dfe8e2; border-color: #5f9187; }
.pv-candy i { background: #ffd9e4; color: #c2456b; border-color: #f0a1b8; }
.pv-chijin i { background: #e8c96a; color: #5a3d12; border-color: #d4a017; }
.pv-neon i { background: #241b2f; color: #ff2d78; border-color: #37e0ff; }
.fun-bswatch { display: block; height: 34px; border-radius: 6px; background-size: cover; background-position: center;
  background-image: url(../images/bg.png); }
.bs-classic { }
.bs-bamboo { filter: sepia(.35) saturate(1.4) hue-rotate(35deg) brightness(1.02); }
.bs-night { filter: grayscale(.55) brightness(.55) contrast(1.2) hue-rotate(190deg) saturate(1.6); }
.bs-ice { filter: sepia(.25) hue-rotate(160deg) saturate(.8) brightness(1.28); }
.bs-dojo { filter: sepia(.6) saturate(.7) brightness(.85) contrast(1.15); }
.fun-toast { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%) translateY(20px);
  background: rgba(20,16,8,.92); color: #ffe9b0; border: 1px solid rgba(247,209,84,.4);
  padding: 10px 18px; border-radius: 10px; font-size: 14px; z-index: 5000; opacity: 0;
  transition: opacity .25s, transform .25s; pointer-events: none; }
.fun-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

/* ---- 棋子皮肤光晕 ---- */
body[data-skin-p]:not([data-skin-p="classic"]) .piece { border-radius: 50%; }
body[data-skin-p="moonyu"] .piece { box-shadow: 0 0 0 2px rgba(95,145,135,.6), 0 4px 10px rgba(0,0,0,.45); }
body[data-skin-p="moonyu"] .piece img { filter: saturate(.55) brightness(.82) contrast(1.12); }
body[data-skin-p="candy"] .piece { box-shadow: 0 3px 8px rgba(230,120,150,.4); }
body[data-skin-p="candy"] .piece img { filter: saturate(1.6) brightness(1.12); }
body[data-skin-p="chijin"] .piece { box-shadow: 0 0 0 2px rgba(212,160,23,.65), 0 4px 10px rgba(0,0,0,.45); }
body[data-skin-p="chijin"] .piece img { filter: saturate(1.25) sepia(.22) brightness(1.06); }
body[data-skin-p="neon"] .piece.red { box-shadow: 0 0 12px rgba(255,45,120,.8); }
body[data-skin-p="neon"] .piece.black { box-shadow: 0 0 12px rgba(55,224,255,.8); }
body[data-skin-p="neon"] .piece img { filter: contrast(1.3) saturate(1.4); }

/* ---- 棋盘皮肤 ---- */
body[data-skin-b="bamboo"] .board-bg { filter: sepia(.35) saturate(1.4) hue-rotate(35deg) brightness(1.02); }
body[data-skin-b="night"] .board-bg { filter: grayscale(.55) brightness(.55) contrast(1.2) hue-rotate(190deg) saturate(1.6); }
body[data-skin-b="ice"] .board-bg { filter: sepia(.25) hue-rotate(160deg) saturate(.8) brightness(1.28); }
body[data-skin-b="dojo"] .board-bg { filter: sepia(.6) saturate(.7) brightness(.85) contrast(1.15); }
'''
io.open(p, 'w', encoding='utf-8').write(t)
print("style.css OK")
