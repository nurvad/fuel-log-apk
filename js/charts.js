/* charts.js — SVG-графики: линейный, столбчатый, спидометр расхода */
"use strict";

window.FL = window.FL || {};

function r1(v){ return Math.round(v * 10) / 10; }
function niceTicks(min, max, count){
  if(!isFinite(min) || !isFinite(max)){ min = 0; max = 1; }
  if(min === max){ max = max + 1; min = min - 1; }
  var span = max - min, raw = span / count;
  var mag = Math.pow(10, Math.floor(Math.log10(raw)));
  var norm = raw / mag;
  var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  var start = Math.floor(min / step) * step;
  var end = Math.ceil(max / step) * step;
  var out = [];
  for(var v = start; v <= end + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
function linePath(p){
  if(!p.length) return "";
  if(p.length === 1) return "M" + r1(p[0][0]) + " " + r1(p[0][1]);
  var d = "M" + r1(p[0][0]) + " " + r1(p[0][1]);
  for(var i = 0; i < p.length - 1; i++){
    var p0 = p[i-1] || p[i], p1 = p[i], p2 = p[i+1], p3 = p[i+2] || p2;
    var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += " C" + r1(c1x) + " " + r1(c1y) + " " + r1(c2x) + " " + r1(c2y) + " " + r1(p2[0]) + " " + r1(p2[1]);
  }
  return d;
}
function renderLine(host, pts, o){
  o = o || {};
  var w = Math.max(host.clientWidth || 640, 240);
  var h = o.height || 264;
  if(!pts.length){
    host.innerHTML = '<div class="chart-empty">' + (o.empty || "Пока нет данных для графика") + "</div>";
    return;
  }
  var pad = {l:46, r:18, t:18, b:32};
  var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  var vals = pts.map(function(p){ return p.y; });
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if(o.zero) lo = 0;
  var ticks = niceTicks(lo, hi, 4);
  lo = ticks[0]; hi = ticks[ticks.length - 1];
  var X = function(i){ return pts.length === 1 ? pad.l + iw / 2 : pad.l + iw * i / (pts.length - 1); };
  var Y = function(v){ return pad.t + ih - (v - lo) / (hi - lo) * ih; };

  var g = "";
  ticks.forEach(function(t){
    var y = r1(Y(t));
    g += '<line class="grid" x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '"/>';
    g += '<text class="axis" x="' + (pad.l - 10) + '" y="' + (y + 4) + '" text-anchor="end">' + (o.fmtY ? o.fmtY(t) : t) + "</text>";
  });

  var xy = pts.map(function(p, i){ return [X(i), Y(p.y)]; });
  var d = linePath(xy);
  var base = pad.t + ih;
  var area = d + " L" + r1(xy[xy.length-1][0]) + " " + base + " L" + r1(xy[0][0]) + " " + base + " Z";
  var gid = "grad" + (host.id || "c") + Math.round(w);

  var s = '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + FL.esc(o.label || "График") + '">';
  s += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">';
  s += '<stop offset="0%" stop-color="' + (o.color || "#146c4a") + '" stop-opacity=".26"/>';
  s += '<stop offset="100%" stop-color="' + (o.color || "#146c4a") + '" stop-opacity="0"/>';
  s += "</linearGradient></defs>";
  s += g;
  s += '<path d="' + area + '" fill="url(#' + gid + ')"/>';
  s += '<path d="' + d + '" fill="none" stroke="' + (o.color || "#146c4a") + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';

  if(o.avg !== null && o.avg !== undefined && isFinite(o.avg)){
    var ay = r1(Y(o.avg));
    var avgText = o.fmtAvg || (o.fmtY ? o.fmtY(o.avg) : FL.fmt(o.avg, 2));
    s += '<line x1="' + pad.l + '" y1="' + ay + '" x2="' + (w - pad.r) + '" y2="' + ay + '" stroke="var(--amber)" stroke-width="1.4" stroke-dasharray="5 5" opacity=".75"/>';
    s += '<text class="val" x="' + (w - pad.r) + '" y="' + (ay - 7) + '" text-anchor="end" fill="var(--amber)" stroke="var(--surface)" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">средний ' + avgText + "</text>";
  }

  var maxLabels = Math.max(2, Math.floor(iw / 62));
  var stepL = Math.max(1, Math.ceil(pts.length / maxLabels));
  pts.forEach(function(p, i){
    var showLabel = (i % stepL === 0) || i === pts.length - 1;
    if(showLabel && i === pts.length - 1 && (pts.length - 1) % stepL !== 0 && (pts.length - 1) % stepL < stepL * 0.55){
      showLabel = true;
    }
    if(showLabel){
      s += '<text class="xl" x="' + r1(X(i)) + '" y="' + (h - 10) + '" text-anchor="' + (i === 0 ? "start" : i === pts.length-1 ? "end" : "middle") + '">' + FL.esc(p.label) + "</text>";
    }
    var cx = r1(X(i)), cy = r1(Y(p.y));
    s += '<g><circle cx="' + cx + '" cy="' + cy + '" r="8" fill="transparent"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="3.2" fill="#fcfdf9" stroke="' + (o.color || "#146c4a") + '" stroke-width="2"/>';
    if(p.tip) s += "<title>" + FL.esc(p.tip) + "</title>";
    s += "</g>";
  });
  s += "</svg>";
  host.innerHTML = s;
}
function renderBars(host, items, o){
  o = o || {};
  var w = Math.max(host.clientWidth || 400, 240);
  var h = o.height || 196;
  if(!items.length){
    host.innerHTML = '<div class="chart-empty">Нет данных</div>';
    return;
  }
  var pad = {l:46, r:14, t:16, b:30};
  var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  var max = Math.max.apply(null, items.map(function(i){ return i.value; })) || 1;
  var ticks = niceTicks(0, max, 3);
  var top = ticks[ticks.length - 1];
  var Y = function(v){ return pad.t + ih - v / top * ih; };
  var slot = iw / items.length;
  var bw = Math.min(52, slot * 0.56);
  var s = '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + FL.esc(o.label || "Столбчатый график") + '">';
  ticks.forEach(function(t){
    var y = r1(Y(t));
    if(t > 0) s += '<line class="grid" x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '"/>';
    s += '<text class="axis" x="' + (pad.l - 9) + '" y="' + (y + 4) + '" text-anchor="end">' + (o.fmtY ? o.fmtY(t) : t) + "</text>";
  });
  items.forEach(function(it, i){
    var x = pad.l + slot * i + (slot - bw) / 2;
    var y = Y(it.value);
    var hh = Math.max(2, pad.t + ih - y);
    s += '<g><rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(bw) + '" height="' + r1(hh) + '" rx="4" fill="' + (o.color || "#146c4a") + '" opacity=".82"/>';
    if(it.tip) s += "<title>" + FL.esc(it.tip) + "</title>";
    s += "</g>";
    s += '<text class="xl" x="' + r1(x + bw/2) + '" y="' + (h - 10) + '" text-anchor="middle">' + FL.esc(it.label) + "</text>";
    if(items.length <= 8){
      s += '<text class="val" x="' + r1(x + bw/2) + '" y="' + r1(y - 6) + '" text-anchor="middle">' + (o.fmtVal ? o.fmtVal(it.value) : FL.fmt(it.value)) + "</text>";
    }
  });
  s += "</svg>";
  host.innerHTML = s;
}
function bindGaugeClick(host){
  if(host._gaugeBound) return;
  host._gaugeBound = true;
  host.addEventListener("click", function(){
    if(FL.animateGauge) FL.animateGauge();
  });
}
/* baseAvg — фиксированная шкала (целевой расход основного вида, чтобы при
   анимации не прыгала), shown1/shown2 — положения стрелок. */
/* primary — расход основного вида (большая янтарная стрелка),
   secondary — второго вида (меньшая синяя стрелка); одна общая шкала. */
function renderGauge(primary, secondary){
  var host = FL.el("gauge");
  if(!host) return;
  var W = 300, H = 172, cx = 150, cy = 148, R = 108;
  var s1 = (typeof primary === "number" && isFinite(primary)) ? primary : null;
  var s2 = (typeof secondary === "number" && isFinite(secondary)) ? secondary : null;
  var refs = [];
  if(s1 !== null) refs.push(s1);
  if(s2 !== null) refs.push(s2);
  var MIN = 4, MAX = 16;
  if(refs.length){
    var lo = Math.min.apply(null, refs), hi = Math.max.apply(null, refs);
    var pad = Math.max(2, hi * 0.3);
    MIN = Math.max(0, Math.floor((lo - pad) / 2) * 2);
    MAX = Math.ceil((hi + pad) / 2) * 2;
    if(MAX - MIN < 4) MAX = MIN + 4;
  }
  var step = Math.max(2, Math.ceil((MAX - MIN) / 10) * 2);
  var ang = function(v){
    var c = Math.min(Math.max(v, MIN), MAX);
    return Math.PI + (c - MIN) / (MAX - MIN) * Math.PI;
  };
  var pt = function(a, r){ return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  var arc = function(a, b, r){
    var p1 = pt(a, r), p2 = pt(b, r);
    var large = (b - a) > Math.PI ? 1 : 0;
    return "M" + r1(p1[0]) + " " + r1(p1[1]) + " A" + r + " " + r + " 0 " + large + " 1 " + r1(p2[0]) + " " + r1(p2[1]);
  };
  var label = (s1 === null)
    ? "Расход ещё не рассчитан"
    : "Средний расход " + FL.fmt(s1, 1) + " литра на 100 километров" + (s2 !== null ? ", газа " + FL.fmt(s2, 1) : "");
  var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + label + '">';
  s += '<path d="' + arc(Math.PI, 2 * Math.PI, R) + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="13" stroke-linecap="round"/>';

  function needle(v, color, radius, width){
    var a = ang(v);
    var n = pt(a, radius);
    return '<path d="' + arc(Math.PI, a, R) + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round"/>' +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + r1(n[0]) + '" y2="' + r1(n[1]) + '" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round"/>';
  }
  if(s1 !== null){
    s += needle(s1, "#f0a92a", R - 26, 3);
  }
  if(s2 !== null){
    // второй вид — меньшая (короче) стрелка, другой цвет
    s += needle(s2, "#4aa3df", R - 38, 2.2);
  }
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="5.5" fill="#f0a92a"/>';
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="2" fill="#0f1410"/>';

  for(var v = MIN; v <= MAX + 1e-6; v += step){
    var ta = ang(v);
    var t1 = pt(ta, R + 3), t2 = pt(ta, R + 11), tl = pt(ta, R + 25);
    s += '<line x1="' + r1(t1[0]) + '" y1="' + r1(t1[1]) + '" x2="' + r1(t2[0]) + '" y2="' + r1(t2[1]) + '" stroke="rgba(255,255,255,.24)" stroke-width="1.4"/>';
    s += '<text class="g-tick" x="' + r1(tl[0]) + '" y="' + r1(tl[1] + 3.5) + '" text-anchor="middle">' + v + "</text>";
  }
  s += "</svg>";
  host.innerHTML = s;
  bindGaugeClick(host);
}
FL.charts = {
  renderLine: renderLine,
  renderBars: renderBars,
  renderGauge: renderGauge
};