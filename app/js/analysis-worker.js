/**
 * analysis-worker.js — 复盘分析引擎 Worker
 * 用 wukong（MIT, Code Monkey King）做参考引擎：
 * 每个局面搜索到指定深度/时限，捕获其 console.log 的 UCI info 行，
 * 取最后一个完成深度的 score/pv 作为该局面的参考评估。
 */

importScripts('engines/wukong.js');

var engine = Engine();

var lastInfo = null;
var origLog = console.log;
console.log = function () {
  var first = arguments[0];
  if (typeof first === 'string' && first.indexOf('info score') === 0) {
    lastInfo = first;
  }
};

function parseInfo(info) {
  if (!info) return null;
  var m = { cp: null, mate: null, depth: 0, nodes: 0, pv: [] };
  var cp = /score cp (-?\d+)/.exec(info);
  var mate = /score mate (-?\d+)/.exec(info);
  if (cp) m.cp = parseInt(cp[1], 10);
  if (mate) m.mate = parseInt(mate[1], 10);
  var d = /depth (\d+)/.exec(info);
  if (d) m.depth = parseInt(d[1], 10);
  var n = /nodes (\d+)/.exec(info);
  if (n) m.nodes = parseInt(n[1], 10);
  var pv = /pv (.*)$/.exec(info);
  if (pv) m.pv = pv[1].trim().split(/\s+/).filter(function (x) { return /^[a-i][0-9][a-i][0-9]$/.test(x); });
  if (m.cp === null && m.mate === null) return null;
  return m;
}

/** 将参考评估归一为 cp（mate 折算为 ±(3000 - 步数*20)） */
function toCp(score) {
  if (!score) return null;
  if (score.cp !== null) return score.cp;
  if (score.mate !== null) {
    return score.mate > 0 ? 3000 - score.mate * 20 : -(3000 + score.mate * 20);
  }
  return null;
}

self.onmessage = function (e) {
  var m = e.data;
  if (m.type !== 'eval') return;
  try {
    var fen = m.fen;
    var depth = Math.max(1, Math.min(12, m.depth || 9));
    var movetime = Math.max(300, Math.min(5000, m.movetime || 900));

    engine.setBoard(fen);
    engine.resetSearchPly();
    engine.setTimeControl({ timeSet: 0, stopTime: Date.now() + movetime, stopped: 0, time: movetime });

    lastInfo = null;
    engine.search(depth);
    var parsed = parseInfo(lastInfo);

    // 时限太短导致没有任何完整深度：降深度重试一次
    if (!parsed) {
      engine.setBoard(fen);
      engine.resetSearchPly();
      engine.setTimeControl({ timeSet: 0, stopTime: Date.now() + movetime * 3, stopped: 0, time: movetime * 3 });
      lastInfo = null;
      engine.search(Math.min(4, depth));
      parsed = parseInfo(lastInfo);
    }

    self.postMessage({
      type: 'eval_result',
      id: m.id,
      fen: fen,
      ok: !!parsed,
      score: parsed,
      cp: parsed ? toCp(parsed) : null
    });
  } catch (err) {
    self.postMessage({ type: 'eval_result', id: m.id, fen: m.fen, ok: false, error: String(err && err.message || err) });
  }
};

postMessage({ type: 'ready' });
