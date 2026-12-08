/* 象棋工坊 · 首页数据面板 + 古战场氛围层
 * - 首页覆盖层：评分/等级/称号/经验值/战绩/积分曲线/收集进度，开始挑战按钮
 * - 氛围层：fog + vignette（背景）、尘埃火星粒（棋盘上方，极低透明度）
 */
window.XQHome = (function () {
  var TITLES = ['初出茅庐', '初窥门径', '登堂入室', '炉火纯青', '出神入化', '一代宗师', '天下棋尊', '棋道至尊'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function dbSummary() {
    try {
      var db = JSON.parse(localStorage.getItem('xq_db_v1')) || { games: [] };
      var g = db.games || [], n = g.length;
      var avg = n ? Math.round(g.reduce(function (s, x) { return s + (x.acc || 0); }, 0) / n) : 0;
      var rec = g.slice(-5);
      var recAvg = rec.length ? Math.round(rec.reduce(function (s, x) { return s + (x.acc || 0); }, 0) / rec.length) : 0;
      return { n: n, avg: avg, recAvg: recAvg, curve: g.map(function (x) { return x.acc || 0; }) };
    } catch (e) { return { n: 0, avg: 0, recAvg: 0, curve: [] }; }
  }

  function statTile(num, label, cls) {
    return '<div class="home-tile' + (cls ? ' ' + cls : '') + '"><b>' + num + '</b><span>' + label + '</span></div>';
  }

  function bar(label, have, total) {
    var pct = total ? Math.round(have / total * 100) : 0;
    return '<div class="home-bar"><span class="home-bar-label">' + label +
      ' <i>' + have + '/' + total + '</i></span><div class="home-bar-track"><i style="width:' + pct + '%"></i></div></div>';
  }

  function render() {
    var a = XQFun.api();
    var S = a.state;
    var ri = S.rankIdx;
    var rankObj = a.ranks[Math.min(ri, a.ranks.length - 1)];
    var next = a.ranks[Math.min(ri + 1, a.ranks.length - 1)];
    var xpMax = next.min > rankObj.min ? next.min : rankObj.min + 1;
    var pct = Math.max(2, Math.min(100, Math.round((S.pts - rankObj.min) / (xpMax - rankObj.min) * 100)));
    var winRate = S.games ? Math.round(S.wins / S.games * 100) : 0;
    var db = dbSummary();
    var skinsTotal = a.skinsP.length + a.skinsB.length - 2; // 默认两款不计数
    var skinsHave = a.skinsP.filter(function (k) { return k.unlocked; }).length +
      a.skinsB.filter(function (k) { return k.unlocked; }).length - 2;
    var patHave = a.patterns.filter(function (k) { return k.unlocked; }).length;
    var badgeHave = a.badges.filter(function (b) { return b.earned; }).length;
    var diffCur = (document.getElementById('difficultySelect') || {}).value || '3';
    var handCur = (document.getElementById('handicapSelect') || {}).value || 'none';

    var diffBtns = '';
    ['1', '2', '3', '4', '5'].forEach(function (d) {
      var names = { 1: '入门', 2: '初级', 3: '中级', 4: '高级', 5: '大师' };
      diffBtns += '<button class="home-diff' + (d === diffCur ? ' on' : '') + '" data-d="' + d + '">' + names[d] + '</button>';
    });

    var html =
      '<div class="home-manga"></div>' +
      '<div class="home-inner">' +
      '<div class="home-logo"><b>成长象棋</b><span>每一局，都在变强</span></div>' +

      '<div class="home-me">' +
      '<div class="home-av">' + esc(S.profile.avatar) + '</div>' +
      '<div class="home-me-txt"><div class="home-name">' + esc(S.profile.name || '小棋手') + '</div>' +
      '<div class="home-rankline"><span class="home-rank" style="color:' + rankObj.c + '">' + rankObj.n + '</span>' +
      '<span class="home-title">称号 · ' + TITLES[Math.min(ri, TITLES.length - 1)] + '</span></div></div>' +
      '<div class="home-pts"><b>' + S.pts + '</b><span>积分</span></div>' +
      '</div>' +

      '<div class="home-prof-edit" id="homeProfEdit" style="display:none;">' +
      '<div class="hpe-label">选择头像</div><div class="hpe-grid">' +
      a.avatars.map(function (av) {
        return '<button type="button" class="hpe-av' + (av === S.profile.avatar ? ' on' : '') + '" data-av="' + av + '">' + av + '</button>';
      }).join('') + '</div>' +
      '<div class="hpe-label">昵称</div>' +
      '<input id="hpeNick" class="hpe-input" maxlength="10" value="' + esc(S.profile.name || '小棋手') + '">' +
      '<div class="hpe-btns"><button type="button" id="hpeSave" class="hpe-btn primary">保存</button>' +
      '<button type="button" id="hpeCancel" class="hpe-btn">取消</button></div>' +
      '</div>' +

      '<div class="home-xp">' +
      '<div class="home-xp-top"><span>经验值</span><span>' +
      (ri >= a.ranks.length - 1 ? '已达最高段位' : S.pts + ' / ' + xpMax + ' · 距「' + next.n + '」还需 ' + Math.max(0, xpMax - S.pts) + ' 分') +
      '</span></div>' +
      '<div class="home-xpbar"><i style="width:' + pct + '%;background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.2) 0 6px,transparent 6px 12px),linear-gradient(90deg,#d99e2e,#ffd67a)"></i></div>' +
      '</div>' +

      '<div class="home-stats">' +
      statTile(S.games, '对局') +
      statTile(winRate + '%', '胜率', winRate >= 50 ? 'good' : '') +
      statTile(S.bestStreak, '最长连胜') +
      statTile(S.caps, '累计吃子') +
      statTile(S.checks, '将军') +
      statTile(db.recAvg || db.avg, '近期精度') +
      '</div>' +

      '<div class="home-setup">' +
      '<div class="home-setup-label">对手难度</div><div class="home-diffs">' + diffBtns + '</div>' +
      '<div class="home-setup-row"><span>让子</span>' +
      '<select id="homeHandicap" class="home-select">' +
      '<option value="none">不让</option><option value="ma">AI让单马</option><option value="ju">AI让单车</option>' +
      '</select></div>' +
      '</div>' +

      '<canvas id="homeCurve" class="home-canvas" width="640" height="150"></canvas>' +

      '<div class="home-collect">' +
      bar('招式图鉴', patHave, a.patterns.length) +
      bar('皮肤收藏', skinsHave, skinsTotal) +
      bar('徽章', badgeHave, a.badges.length) +
      '</div>' +
      '<div class="home-collect-hint">点收集卡进秘笈 · 点头像卡换头像</div>' +

      '<button id="homeStartBtn" class="home-start"><span>开始挑战</span></button>' +
      '<div class="home-foot">无广告 · 无内购 · 数据仅存本机</div>' +
      '</div>';

    var home = document.getElementById('homeScreen');
    home.innerHTML = html;
    var hh = document.getElementById('homeHandicap');
    if (hh) hh.value = handCur;

    // 难度按钮
    home.querySelectorAll('.home-diff').forEach(function (b) {
      b.addEventListener('click', function () {
        home.querySelectorAll('.home-diff').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      });
    });

    // 档案卡 → 头像/昵称编辑
    var pe = document.getElementById('homeProfEdit');
    home.querySelector('.home-me').addEventListener('click', function () {
      pe.style.display = (pe.style.display === 'none') ? 'block' : 'none';
    });
    home.querySelectorAll('.hpe-av').forEach(function (b) {
      b.addEventListener('click', function () {
        home.querySelectorAll('.hpe-av').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      });
    });
    document.getElementById('hpeSave').addEventListener('click', function () {
      var sel = home.querySelector('.hpe-av.on');
      try { XQFun.saveProfile(document.getElementById('hpeNick').value, sel && sel.getAttribute('data-av')); } catch (e) {}
      render();
    });
    document.getElementById('hpeCancel').addEventListener('click', function () { pe.style.display = 'none'; });

    // 收集条 → 成就页（图鉴/徽章/皮肤）
    home.querySelector('.home-collect').addEventListener('click', function () {
      window.__funBackHome = true;
      hide();
      if (window.XQReview) XQReview.openFun();
    });

    // 开始挑战：写入难度/让子 → 新对局 → 漫画冲击
    var btn = document.getElementById('homeStartBtn');
    btn.addEventListener('click', function () {
      try {
        var d = home.querySelector('.home-diff.on');
        var dsel = document.getElementById('difficultySelect');
        if (d && dsel) { dsel.value = d.dataset.d; dsel.dispatchEvent(new Event('change')); }
        var hs = document.getElementById('homeHandicap');
        var hsel = document.getElementById('handicapSelect');
        if (hs && hsel) { hsel.value = hs.value; hsel.dispatchEvent(new Event('change')); }
        if (typeof initGame === 'function') initGame();
      } catch (e) {}
      homeBoom();
      hide();
    });

    drawCurve();
  }

  function drawCurve() {
    var cv = document.getElementById('homeCurve');
    if (!cv) return;
    var db = dbSummary();
    var data = db.curve.slice(-30);
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(0, H * p); ctx.lineTo(W, H * p); ctx.stroke();
    });
    if (data.length < 2) {
      ctx.fillStyle = 'rgba(245,233,207,.5)';
      ctx.font = '20px sans-serif';
      ctx.fillText('完成对局后，这里会显示你的精度曲线', 24, H / 2);
      return;
    }
    var max = 100, step = (W - 40) / (data.length - 1);
    ctx.beginPath();
    data.forEach(function (v, i) {
      var x = 20 + i * step, y = H - 12 - (v / max) * (H - 24);
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#f0a13c';
    ctx.lineWidth = 3;
    ctx.stroke();
    data.forEach(function (v, i) {
      var x = 20 + i * step, y = H - 12 - (v / max) * (H - 24);
      ctx.beginPath(); ctx.arc(x, y, 4, 0, 7);
      ctx.fillStyle = i === data.length - 1 ? '#ffd54a' : '#f0a13c';
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(245,233,207,.6)';
    ctx.font = '18px sans-serif';
    ctx.fillText('走子精度 ' + db.recAvg + '（近5局）', 20, 24);
  }

  // 开始挑战的漫画冲击
  function homeBoom() {
    var d = document.createElement('div');
    d.className = 'home-boom';
    d.innerHTML = '<span>开战 !</span><div class="home-boom-rays"></div>';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 1300);
  }

  function show() {
    render();
    var home = document.getElementById('homeScreen');
    home.classList.add('on');
    document.body.classList.add('home-mode');
  }
  function hide() {
    var home = document.getElementById('homeScreen');
    home.classList.remove('on');
    document.body.classList.remove('home-mode');
  }

  // ---------- 古战场氛围 ----------
  function buildAmbience() {
    var amb = document.getElementById('battleAmb');
    if (!amb) {
      amb = document.createElement('div');
      amb.id = 'battleAmb';
      document.body.appendChild(amb);
    }
    if (!amb.querySelector('.amb-fog')) {
      amb.innerHTML = '<div class="amb-fog f1"></div><div class="amb-fog f2"></div><div class="amb-vig"></div>';
    }
    if (!amb.querySelector('.amb-glow')) {
      amb.insertAdjacentHTML('beforeend', '<div class="amb-glow"></div>');
    }
    var bw = document.querySelector('.board-container');
    if (bw && !bw.querySelector('.amb-flag')) {
      bw.insertAdjacentHTML('beforeend',
        '<div class="amb-flag red"><i></i><b>帥</b></div>' +
        '<div class="amb-flag black"><i></i><b>將</b></div>' +
        '<div class="amb-beacon b1"></div><div class="amb-beacon b2"></div>');
    }
    var dust = document.getElementById('battleDust');
    if (!dust) {
      dust = document.createElement('div');
      dust.id = 'battleDust';
      document.body.appendChild(dust);
      for (var i = 0; i < 26; i++) {
        var p = document.createElement('i');
        p.style.setProperty('--x', (Math.random() * 100) + 'vw');
        p.style.setProperty('--dur', (11 + Math.random() * 10) + 's');
        p.style.setProperty('--delay', (-Math.random() * 18) + 's');
        p.style.setProperty('--drift', ((Math.random() - 0.5) * 40) + 'px');
        dust.appendChild(p);
      }
    }
  }

  function init() {
    try {
      buildAmbience();
      // 回主页悬浮按钮（游戏页）
      if (!document.getElementById('homeCornerBtn')) {
        var b = document.createElement('button');
        b.id = 'homeCornerBtn';
        b.textContent = '🏠';
        b.title = '回主页';
        b.addEventListener('click', show);
        document.body.appendChild(b);
      }
      show();
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { show: show, hide: hide, api: function () { return { titles: TITLES }; } };
})();
