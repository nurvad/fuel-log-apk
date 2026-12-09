/* dashboard.js — главный экран: показатели, графики, разбивки, таблица, commit */
"use strict";

window.FL = window.FL || {};

function emptyJournal(a){
  var total = (FL.entries || []).length;
  var active = (a && a.rows) ? a.rows.length : 0;
  var others = Math.max(0, total - active);
  if(!total){
    return {title: "Журнал пуст — добавьте первую заправку", text: "Нажмите «+» в правом нижнем углу и введите пробег, литры, топливо и цену."};
  }
  if(others > 0){
    return {title: "У этого автомобиля нет записей", text: "Всего " + total + " " + FL.plural(total, "запись", "записи", "записей") + " в других авто. Переключите автомобиль в «Гараже» или нажмите «+»."};
  }
  return {title: "Записей пока нет", text: "Нажмите «+» в правом нижнем углу и введите пробег, литры, топливо и цену."};
}
function basisNote(){
  return "Расход и ₽/км — по полным отрезкам; пробег, литры, траты и цена — по всем заправкам.";
}
function basisNoteHtml(){
  return "<div class='basis-note'>" + FL.esc(basisNote()) + "</div>";
}
function anomalyMarginPct(){
  return (FL.ANOMALY && FL.ANOMALY.marginPct) || 25;
}

function renderVehicle(){
  var parts = [FL.vehicle.name, FL.vehicle.model].filter(function(x){ return x && x.trim(); });
  FL.el("brandSub").textContent = parts.length ? parts.join(" · ") : "журнал заправок и расхода";
}
function renderTank(a){
  var est = FL.analyze.tankEstimate(a);
  var line = FL.el("tankLine");
  if(!est){ line.hidden = true; return; }
  line.hidden = false;
  FL.el("tankNow").innerHTML = "В баке ≈ <b>" + FL.fmt(est.level, 1) + " л</b>";
  if(est.range !== null && est.level > 1){
    FL.el("tankRange").textContent = "хватит на ~" + FL.fmt(Math.round(est.range / 10) * 10) + " км";
  }else{
    FL.el("tankRange").textContent = "пора на заправку";
  }
  FL.el("tankFill").style.width = Math.max(1.5, Math.min(100, est.pct)).toFixed(1) + "%";
  FL.el("tankMark").style.left = Math.min(98, Math.max(2, FL.vehicle.tank / est.cap * 100)).toFixed(1) + "%";
  FL.el("tankLine").title = "Бак " + FL.fmt(FL.vehicle.tank, 0) + " л по паспорту, до " + FL.fmt(est.cap, 0) + " л под пробку. Оценка по последним заправкам.";
}
function renderKpis(a){
  FL.lastAnalyze = a;
  FL.el("kpiConsumption").textContent = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  FL.el("methodNote").textContent = a.avg === null ? "нужно минимум две заправки с пробегом" : (a.method === "full" ? "по полным отрезкам" : "по всем отрезкам (нет двух полных баков)");

  var dEl = FL.el("consumptionDelta");
  dEl.className = "pill";
  if(a.delta === null){
    dEl.textContent = a.ff.length ? "первый замер" : "нет данных";
  }else if(a.delta <= 0){
    dEl.className = "pill down";
    dEl.textContent = "▼ " + FL.fmt(Math.abs(a.delta), 2) + " к прошлому отрезку";
  }else{
    dEl.className = "pill up";
    dEl.textContent = "▲ " + FL.fmt(a.delta, 2) + " к прошлому отрезку";
  }

  FL.el("kpiDistance").textContent = a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist);
  FL.el("kpiDistanceSub").textContent = (a.odoMin !== null && a.odoMax !== null && a.totalDist > 0)
    ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км"
    : "укажите пробег в записи";

  FL.el("kpiVolume").textContent = a.fills ? FL.fmt(a.totalVol, 1) : "—";
  FL.el("kpiFills").textContent = a.fills ? a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") : "пока пусто";

  FL.el("kpiCost").textContent = a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—";
  FL.el("kpiCostSub").textContent = a.fills ? "по всем заправкам · чек ≈ " + FL.fmt(Math.round(a.totalCost / FL.analyze.countCosted()), 0) + " ₽" : "—";

  FL.el("kpiPerKm").textContent = a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2);
  FL.el("kpiPriceSub").textContent = a.avgPrice === null ? "—" : "по всем заправкам · " + FL.fmt(a.avgPrice, 2) + " ₽/л";

  var bn = FL.el("basisNote");
  if(bn) bn.textContent = basisNote();

  FL.charts.renderGauge(a.avg);
}
var _gaugeAnim = null;
function paintGaugeValue(a, v){
  if(FL.el("kpiConsumption")) FL.el("kpiConsumption").textContent = FL.fmt(v, 2);
  if(FL.el("kpiPerKm")) FL.el("kpiPerKm").textContent = a.avgPrice === null ? "—" : FL.fmt(a.avgPrice * v / 100, 2);
  FL.charts.renderGauge(a.avg, v);
}
function animateGauge(){
  var a = FL.lastAnalyze;
  if(!a || a.avg === null || !isFinite(a.avg)) return;
  if(_gaugeAnim) _gaugeAnim();
  var now = function(){ return (window.performance && performance.now) ? performance.now() : Date.now(); };
  var start = now(), timer = 0, stopped = false, to = a.avg;
  var step = function(){
    if(stopped) return;
    var p = Math.min(1, (now() - start) / 900);
    var e = 1 - Math.pow(1 - p, 3);
    paintGaugeValue(a, to * e);
    if(p < 1){
      timer = setTimeout(step, 16);
    }else{
      stopped = true;
      paintGaugeValue(a, to);
      FL.log && FL.log("I", "gauge: animate -> " + FL.fmt(to, 2));
    }
  };
  _gaugeAnim = function(){ stopped = true; clearTimeout(timer); };
  step();
}
FL.animateGauge = animateGauge;
function renderMainChart(a){
  var host = FL.el("chartMain");
  var pts = [], foot = "";
  if(FL.chartMode === "consumption"){
    var src = a.ff.length ? a.ff : a.rows.filter(function(r){ return r.l100 !== null; });
    pts = src.map(function(s){
      var l100 = s.l100;
      if(s.to){
        return {
          y: l100,
          label: s.label,
          tip: s.label + " · " + FL.fmt(l100, 2) + " л/100 км · " + FL.fmt(s.dist) + " км · " + FL.fmt(s.vol, 1) + " л"
        };
      }
      return {
        y: l100,
        label: FL.dateShort(s.e.date),
        tip: FL.dateShort(s.e.date) + " · " + FL.fmt(l100, 2) + " л/100 км · " + FL.fmt(s.dist) + " км"
      };
    });
    FL.charts.renderLine(host, pts, {
      zero: false, color: "#146c4a", fmtY: function(v){ return FL.fmt(v, 1); }, fmtAvg: FL.fmt(a.avg, 2), avg: a.avg,
      label: "Динамика расхода топлива",
      empty: "Добавьте две заправки с пробегом — появится график расхода."
    });
    if(a.ff.length){
      foot = "<span>" + a.ff.length + " " + FL.plural(a.ff.length, "отрезок", "отрезка", "отрезков") + " полный–полный</span>";
      if(a.best) foot += "<span>минимум " + FL.fmt(a.best.l100, 2) + " · " + FL.dateShort(a.best.to.date) + "</span>";
      if(a.worst) foot += "<span>максимум " + FL.fmt(a.worst.l100, 2) + " · " + FL.dateShort(a.worst.to.date) + "</span>";
    }else{
      foot = "<span>Полных баков пока нет — значения по каждому отрезку приблизительные.</span>";
    }
  }else if(FL.chartMode === "price"){
    var dated = FL.store.activeList().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = dated.map(function(e){
      var ppl = e.cost !== null ? e.cost / e.vol : null;
      return ppl === null ? null : {
        y: ppl, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(ppl, 2) + " ₽/л · " + e.fuel
      };
    }).filter(Boolean);
    FL.charts.renderLine(host, pts, {
      color: "#b4610f", fmtY: function(v){ return FL.fmt(v, 0); }, fmtAvg: FL.fmt(a.avgPrice, 2), avg: a.avgPrice,
      label: "Динамика цены за литр",
      empty: "Укажите стоимость топлива — появится график цены."
    });
    foot = pts.length ? "<span>последняя " + FL.fmt(pts[pts.length-1].y, 2) + " ₽/л</span><span>первая " + FL.fmt(pts[0].y, 2) + " ₽/л</span>" : "";
  }else if(FL.chartMode === "odo"){
    var d3 = FL.store.activeList().filter(function(e){ return e.odo !== null && e.odo > 0; })
      .sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = d3.map(function(e){
      return {
        y: e.odo, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(e.odo) + " км"
      };
    });
    FL.charts.renderLine(host, pts, {
      color: "#2c5f8a", fmtY: function(v){ return FL.fmt(v, 0); },
      label: "Накопленный пробег",
      empty: "Внесите заправку с пробегом — появится график пробега."
    });
    if(pts.length >= 2){
      var first = pts[0].y, last = pts[pts.length-1].y;
      foot = "<span>сейчас " + FL.fmt(last) + " км</span><span>пройдено " + FL.fmt(last - first) + " км</span><span>за " + pts.length + " " + FL.plural(pts.length, "запись", "записи", "записей") + "</span>";
    }else if(pts.length === 1){
      foot = "<span>одна точка — " + FL.fmt(pts[0].y) + " км</span>";
    }
  }else{
    var d2 = FL.store.activeList().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = d2.map(function(e){
      return e.cost === null ? null : {
        y: e.cost, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(e.cost) + " ₽ · " + FL.fmt(e.vol, 1) + " л " + e.fuel
      };
    }).filter(Boolean);
    FL.charts.renderLine(host, pts, {
      zero: true, color: "#2c5f8a", fmtY: function(v){ return FL.fmt(v, 0); },
      label: "Динамика суммы чека",
      empty: "Укажите стоимость — появится график чеков."
    });
    if(pts.length){
      var avgCheck = pts.reduce(function(s, p){ return s + p.y; }, 0) / pts.length;
      foot = "<span>средний чек " + FL.fmt(Math.round(avgCheck)) + " ₽</span><span>максимум " + FL.fmt(Math.round(Math.max.apply(null, pts.map(function(p){ return p.y; })))) + " ₽</span>";
    }
  }
  FL.el("chartFoot").innerHTML = foot;
}
function renderMonths(){
  var map = {};
  FL.store.activeList().forEach(function(e){
    if(e.cost === null) return;
    var d = new Date(e.date);
    if(isNaN(d.getTime())) return;
    var k = d.getFullYear() + "-" + FL.pad2(d.getMonth()+1);
    if(!map[k]) map[k] = {label: FL.monthShort(d.getMonth()), value: 0, key: k};
    map[k].value += e.cost;
  });
  var items = Object.keys(map).sort().map(function(k){
    var it = map[k];
    return {label: it.label, value: Math.round(it.value), tip: it.label + " · " + FL.fmt(Math.round(it.value)) + " ₽"};
  });
  FL.charts.renderBars(FL.el("chartMonths"), items, {
    color: "#146c4a", fmtY: function(v){ return v >= 1000 ? Math.round(v/1000) + "к" : FL.fmt(v); },
    fmtVal: function(v){ return FL.fmt(Math.round(v/1000)) + "к"; },
    label: "Расходы по месяцам"
  });
}
function renderBreakdown(){
  var host = FL.el("fuelBreakdown");
  var map = {};
  FL.store.activeList().forEach(function(e){
    if(!map[e.fuel]) map[e.fuel] = {vol:0, cost:0, costVol:0, fills:0};
    map[e.fuel].vol += e.vol;
    map[e.fuel].fills++;
    if(e.cost !== null){ map[e.fuel].cost += e.cost; map[e.fuel].costVol += e.vol; }
  });
  var keys = Object.keys(map).sort(function(a, b){ return map[b].vol - map[a].vol; });
  if(!keys.length){
    host.innerHTML = '<div class="breakdown-empty">Нет записей.</div>';
    return;
  }
  var total = 0;
  keys.forEach(function(k){ total += map[k].vol; });
  host.innerHTML = keys.map(function(k){
    var d = map[k];
    var share = total > 0 ? d.vol / total * 100 : 0;
    var ppl = d.costVol > 0 ? d.cost / d.costVol : null;
    return '<div class="fuel-row">' +
      '<span class="swatch" style="background:' + (FL.FUEL_COLORS[k] || "#146c4a") + '"></span>' +
      '<span class="fuel-name">' + FL.esc(k) + ' <span class="fuel-meta">· ' + d.fills + " " + FL.plural(d.fills, "заправка", "заправки", "заправок") + '</span></span>' +
      '<span class="fuel-share">' + FL.fmt(share, 0) + "%</span>" +
      '<div class="track"><i style="width:' + Math.max(2, share).toFixed(1) + "%;background:" + (FL.FUEL_COLORS[k] || "#146c4a") + '"></i></div>' +
      '<span class="fuel-meta">' + FL.fmt(d.vol, 1) + " л · " + (ppl === null ? "—" : FL.fmt(ppl, 2) + " ₽/л") + "</span>" +
      "</div>";
  }).join("");
}
function renderOwnership(){
  var s = FL.analyze.ownershipStats();
  FL.el("ownTotal").textContent = FL.fmt(s.total, 0) + " ₽";
  FL.el("ownPerKm").textContent = s.perKm === null ? "—" : FL.fmt(s.perKm, 2) + " ₽/км";
  FL.el("ownPerMonth").textContent = FL.fmt(s.perMonth, 0) + " ₽/мес";
  FL.el("ownOther").textContent = FL.fmt(s.other, 0) + " ₽";
  var map = {};
  if(s.fuel > 0) map["__fuel"] = {label:"Топливо", color:"#146c4a", amount:s.fuel, count:FL.store.activeList().length};
  FL.store.activeExpenses().forEach(function(x){
    if(!map[x.category]) map[x.category] = {label:FL.store.expenseLabel(x.category), color:FL.store.expenseColor(x.category), amount:0, count:0};
    map[x.category].amount += x.amount;
    map[x.category].count++;
  });
  breakdownRows(FL.el("ownBreakdown"), map, function(v){ return FL.fmt(v, 0) + " ₽"; });
}

function tableMatches(r, q){
  var e = r.e;
  var hay = [FL.dateShort(e.date), FL.dateFull(e.date), e.fuel, e.cost === null ? "" : String(e.cost), e.odo === null ? "" : String(e.odo), e.full ? "полный" : "неполный"].join(" ").toLowerCase();
  return hay.indexOf(q) >= 0;
}
function renderTable(a){
  var body = FL.el("tableBody");
  var rows = a.rows.slice().reverse();
  var q = (FL.tableQuery || "").trim().toLowerCase();
  if(q) rows = rows.filter(function(r){ return tableMatches(r, q); });

  if(!rows.length && a.rows.length){
    FL.log && FL.log("W", "table: filter '" + q + "' hid all " + a.rows.length + " rows");
    body.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--muted);padding:18px 8px">' +
      'По запросу «' + FL.esc(q) + '» ничего не найдено. Всего записей: ' + a.rows.length + '.</td></tr>';
    FL.el("emptyState").hidden = true;
    FL.el("tableWrap").style.display = "";
    FL.el("tableNote").textContent = "0 из " + a.rows.length;
    return;
  }

  var has = rows.length > 0;
  var empty = emptyJournal(a);
  FL.el("emptyState").innerHTML = "<b>" + FL.esc(empty.title) + "</b>" + FL.esc(empty.text);
  FL.el("emptyState").hidden = has;
  FL.el("tableWrap").style.display = has ? "" : "none";
  FL.el("tableNote").textContent = has ? rows.length + " " + FL.plural(rows.length, "запись", "записи", "записей") : "";
  body.innerHTML = rows.map(function(r){
    var e = r.e;
    var ppl = e.cost !== null ? e.cost / e.vol : null;
    return "<tr>" +
      "<td>" + (e.photo ? '<img class="thumb" src="' + e.photo + '" alt="Чек" data-photo="' + FL.esc(e.id) + '">' : "") + FL.dateShort(e.date) + ' <span class="fuel-meta">' + new Date(e.date).getFullYear() + "</span></td>" +
      '<td class="ta-r num">' + (e.odo === null ? "—" : FL.fmt(e.odo)) + "</td>" +
      '<td class="ta-r num" style="color:' + (r.dist ? "var(--ink-2)" : "var(--muted)") + '">' + (r.dist ? "+" + FL.fmt(r.dist) : "—") + "</td>" +
      '<td class="ta-r num">' + FL.fmt(e.vol, 1) + "</td>" +
      '<td><span class="fuel-tag"><span class="dot" style="background:' + (FL.FUEL_COLORS[e.fuel] || "#146c4a") + '"></span>' + FL.esc(e.fuel) + "</span></td>" +
      '<td><span class="badge ' + (e.full ? "full" : "part") + '">' + (e.full ? "полный" : "неполный") + "</span></td>" +
      '<td class="ta-r num">' + (ppl === null ? "—" : FL.fmt(ppl, 2)) + "</td>" +
      '<td class="ta-r num">' + (e.cost === null ? "—" : FL.fmt(e.cost, 0)) + "</td>" +
      '<td class="ta-r num">' + (r.l100 === null ? "—" : FL.fmt(r.l100, 2)) + "</td>" +
      '<td class="row-actions">' +
        '<button class="icon-btn" type="button" data-act="edit" data-id="' + FL.esc(e.id) + '" aria-label="Изменить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_EDIT + "</button>" +
        '<button class="icon-btn" type="button" data-act="del" data-id="' + FL.esc(e.id) + '" aria-label="Удалить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_DEL + "</button>" +
      "</td></tr>";
  }).join("");
}
function renderDemoBanner(){
  var hasDemo = FL.store.activeList().some(function(e){ return e.demo; });
  FL.el("demoBanner").hidden = !hasDemo;
}

/* ===== Стили главного экрана (2.0.1) ===== */
function maxTankCap(){ return FL.analyze.maxTank ? FL.analyze.maxTank() : 60; }
function segStats(a, segs){
  var list = FL.store.activeList().slice().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
  var vol = 0, dist = 0, cost = 0, costVol = 0, fills = 0;
  segs.forEach(function(s){
    vol += s.vol;
    dist += s.dist;
    var i0 = list.indexOf(s.from), i1 = list.indexOf(s.to);
    for(var k = i0 + 1; i0 >= 0 && k <= i1; k++){
      var e = list[k];
      if(!e) break;
      fills++;
      if(e.cost !== null){ cost += e.cost; costVol += e.vol; }
    }
  });
  return {
    vol: vol, dist: dist, fills: fills,
    l100: dist > 0 ? vol / dist * 100 : null,
    ppl: costVol > 0 ? cost / costVol : null,
    cost: cost > 0 ? cost : null,
    perKm: (dist > 0 && cost > 0) ? cost / dist : null
  };
}
function prevStats(a){
  if(!a.ff.length) return null;
  var segs = a.ff.slice(0, a.ff.length - 1);
  if(!segs.length) return null;
  return segStats(a, segs);
}
function curStats(a){
  if(!a.ff.length) return null;
  return segStats(a, [a.ff[a.ff.length - 1]]);
}
function stylePrev(a){
  var p = prevStats(a);
  return p && p.l100 !== null ? p.l100 : null;
}

function esc(s){ return FL.esc(s); }

function renderGaugesStyle(a){
  var host = FL.el("dashAlt");
  var prev = stylePrev(a);
  var parts = [];
  if(a.ff.length){
    parts = a.ff.slice(-6).map(function(s){ var h = FL.analyze.segmentHigh(s.l100, a.avg); return {v: s.l100, hi: h, tip: s.label + " " + FL.fmt(s.l100, 1) + (h ? " · проверьте" : "")}; });
  }else if(a.rows.length){
    parts = a.rows.filter(function(r){ return r.l100 !== null; }).slice(-6).map(function(r){
      var h = FL.analyze.segmentHigh(r.l100, a.avg);
      return {v: r.l100, hi: h, tip: FL.dateShort(r.e.date) + " " + FL.fmt(r.l100, 1) + (h ? " · проверьте" : "")};
    });
  }
  var bars = parts.length ? parts.map(function(p){
    return "<i" + (p.hi ? " class='hi'" : "") + " title='" + esc(p.tip) + "' style='height:" + (35 + (p.v - 4) / 12 * 60) + "%'></i>";
  }).join("") : "";
  var avgHtml = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  var legend = "";
  if(a.avg !== null){
    legend = "<div class='st-layers-legend'><span><s style='background:#6c7363'></s>прошлый " + (prev === null ? "—" : FL.fmt(prev, 2)) + "</span>" +
      "<span><s style='background:#e8c547'></s>текущий " + avgHtml + "</span></div>" +
      "<div class='st-layers-legend'><span><s style='background:var(--danger)'></s>выше среднего на " + anomalyMarginPct() + "% — проверьте</span></div>";
  }
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Средний расход</div>" +
        "<div class='hero-value'><span class='big num' style='font-size:46px'>" + avgHtml + "</span><span class='unit'>л / 100 км</span></div>" +
        legend +
      "</div>" +
      "<div class='st-perfill' id='stPerfill'>" + bars + "</div>" +
      "<div class='hero-meta' style='padding:0 18px 14px'>" +
        "<span class='pill" + (a.delta !== null && a.delta > 0 ? " up" : (a.delta !== null && a.delta < 0 ? " down" : "")) + "'>" +
        (a.delta === null ? (a.ff.length ? "первый замер" : "нет данных") : (a.delta > 0 ? "▲ " : "▼ ") + FL.fmt(Math.abs(a.delta), 2) + " к прошлому отрезку") +
        "</span><span id='methodNote2' class=''>" + (a.method === "full" ? "по методу полного бака" : "по всем отрезкам") + "</span></div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile("Пробег", a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist), "км", a.odoMin !== null ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км" : "укажите пробег") +
      stTile("Залито", a.fills ? FL.fmt(a.totalVol, 1) : "—", "л", a.fills ? a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") + " · по всем" : "пока пусто") +
      stTile("Расходы", a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—", "₽", a.fills ? "по всем · чек " + FL.fmt(Math.round(a.totalCost / FL.analyze.countCosted()), 0) + " ₽" : "—") +
      stTile("Цена км", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", a.avgPrice === null ? "—" : "по полным · цена " + FL.fmt(a.avgPrice, 2) + " ₽/л") +
    "</div>" + basisNoteHtml();
}
function stTile(l, v, u, sub){
  return "<div class='st-tile panel'><div class='tl'>" + esc(l) + "</div><div class='tv'>" + v + (u ? "<small>" + esc(u) + "</small>" : "") + "</div><div class='ts'>" + esc(sub || "") + "</div></div>";
}

function renderBucketsStyle(a){
  var host = FL.el("dashAlt");
  var cap = maxTankCap();
  var litres = a.totalVol || 0;
  var money = Math.round(a.totalCost || 0);
  var full = Math.floor(litres / cap), rem = litres - full * cap;
  var tanks = [];
  for(var i = 0; i < full; i++) tanks.push(1);
  if(rem > 0.05) tanks.push(rem / cap);
  if(!tanks.length) tanks.push(0);
  while(tanks.length < 3) tanks.push(0);
  var barRows = tanks.map(function(w, idx){
    var cls = w > 0.9 ? "on" : (w > 0 ? "p" : "");
    return "<i class='" + cls + "' title='Бак " + (idx + 1) + " · " + FL.fmt(w * cap, 1) + " л'></i>";
  }).join("");
  var avgHtml = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Сожжено за период</div>" +
        "<div class='st-big'>" + FL.fmt(litres / cap, 1) + " <small>бака · " + FL.fmt(litres, 1) + " л</small></div>" +
        "<span class='st-pill'>≈ " + FL.fmt(money, 0) + " ₽</span>" +
        "<div class='st-tanks'>" + barRows + "</div>" +
        "<div class='hero-meta'><span id='methodNote3'>Бак " + FL.fmt(cap, 0) + " л · средний расход " + avgHtml + " л/100 км</span></div>" +
      "</div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile("Полных баков", String(full), "", rem > 0.05 ? "и ещё " + FL.fmt(rem, 1) + " л" : "ровно по баку") +
      stTile("Дорога до дачи", "≈ " + FL.fmt(cap, 0) + " л", "", "1 бак · ≈ " + FL.fmt(Math.round(cap * (a.avgPrice || 0)), 0) + " ₽") +
      stTile("До работы и обратно", "≈ " + FL.fmt(Math.max(3.4, (a.avg || 0) / 100 * 40), 1), "л", "на день") +
      stTile("Стоимость", FL.fmt(money, 0), "₽", "за " + a.fills + " " + FL.plural(a.fills, "заправку", "заправки", "заправок")) +
    "</div>" + basisNoteHtml();
}

function renderDiagnosticStyle(a){
  var host = FL.el("dashAlt");
  var avgHtml = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  var prev = stylePrev(a);
  var margin = anomalyMarginPct();
  var growPct = (prev && a.avg !== null && prev > 0) ? (a.avg - prev) / prev * 100 : 0;
  var warn = a.avg !== null && prev !== null && growPct > margin;
  var alerts = "";
  if(warn){
    alerts += "<div class='st-alert warn'><div class='at'>Расход выше вашего среднего на " + FL.fmt(growPct, 0) + "% — проверьте</div>" +
      "Давление в шинах и воздушный фильтр — частые причины роста." +
      "<div class='af'>Сейчас " + avgHtml + " л/100км · прошлые отрезки " + FL.fmt(prev, 2) + "</div></div>";
  }else if(a.avg !== null){
    alerts += "<div class='st-alert info'><div class='at'>Расход на уровне вашего среднего</div>" +
      "Сейчас " + avgHtml + " л/100км" + (prev !== null ? " · прошлые отрезки " + FL.fmt(prev, 2) : "") + ".</div>";
  }
  alerts += "<div class='st-alert info'><div class='at'>Короткие поездки и зимний прогрев</div>" +
    "Дорога короче 5 км и долгий прогрев на месте поднимают средний расход на 1–3 л/100 км: двигатель не успевает выйти на рабочую температуру. Зимой это нормально." +
    "<div class='af'>Совет: не грейте долго на месте, начинайте движение плавно.</div></div>";
  alerts += "<div class='st-alert info'><div class='at'>Цена литра " + (a.avgPrice === null ? "—" : FL.fmt(a.avgPrice, 2)) + " ₽/л</div>" +
    "Средний чек " + FL.fmt(Math.round(a.totalCost || 0), 0) + " ₽ за период." +
    "<div class='af'>" + a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") + " с ценой</div></div>";
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Средний расход</div>" +
        "<div class='hero-value'><span class='big num' style='font-size:46px'>" + avgHtml + "</span><span class='unit'>л / 100 км</span></div>" +
        "<div class='alerts' style='margin-top:14px'>" + alerts + "</div>" +
      "</div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile("Пробег", a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist), "км", a.odoMin !== null ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км" : "укажите пробег") +
      stTile("Залито", a.fills ? FL.fmt(a.totalVol, 1) : "—", "л", a.fills ? a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") + " · по всем" : "пока пусто") +
      stTile("Расходы", a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—", "₽", "по всем · чеков " + FL.analyze.countCosted()) +
      stTile("Цена км", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", a.avgPrice === null ? "—" : "по полным · цена " + FL.fmt(a.avgPrice, 2) + " ₽/л") +
    "</div>" + basisNoteHtml();
}

function renderCompareStyle(a){
  var host = FL.el("dashAlt");
  var past = prevStats(a), now = curStats(a);
  function cmpRow(name, valA, valB, fmt2){
    var A = (valA === null || valA === undefined) ? "—" : (fmt2 ? fmt2(valA) : FL.fmt(valA, 2));
    var B = (valB === null || valB === undefined) ? "—" : (fmt2 ? fmt2(valB) : FL.fmt(valB, 2));
    var d = (valA !== null && valA !== undefined && valB !== null && valB !== undefined) ? valB - valA : null;
    var cls = d === null ? "" : (d >= 0 ? "st-delta-up" : "st-delta-down");
    var sym = d === null ? "" : (d >= 0 ? "▲ " : "▼ ");
    var txt = d === null ? "" : (Math.abs(d) >= 1000 ? FL.fmt(Math.round(Math.abs(d) / 1000)) + "к" : FL.fmt(Math.round(Math.abs(d) * 100) / 100, Math.abs(d) < 10 ? 2 : 0));
    return "<div class='st-cmp-row'><span>" + esc(name) + "</span><b>" + A + "</b><b>" + B + "</b><b class='" + cls + "'>" + sym + txt + "</b></div>";
  }
  var rows = cmpRow("Расход", past && past.l100, now && now.l100) +
    cmpRow("Цена литра", past && past.ppl, now && now.ppl) +
    cmpRow("Траты", past && past.cost, now && now.cost, function(v){ return FL.fmt(Math.round(v / 1000)) + "к ₽"; }) +
    cmpRow("Пробег", past && past.dist, now && now.dist, function(v){ return FL.fmt(v) + " км"; }) +
    cmpRow("Цена км", past && past.perKm, now && now.perKm);
  var note = (past && now) ? "прошлые отрезки ↦ последний" : "нужно два отрезка полного бака";
  host.innerHTML =
    "<div class='panel'>" +
      "<div class='panel-head'><h2>Сравнение периодов</h2><span class='aside-note'>" + note + "</span></div>" +
      "<div class='st-cmp-head'><span>Показатель</span><b>ранее</b><b>сейчас</b><b>Δ</b></div>" +
      "<div class='st-cmp-rows'>" + rows + "</div>" +
      "</div>" +
    "<div class='st-grid'>" +
      stTile("Заправок сейчас", String(now ? now.fills : 0), "", past ? "в прошлом периоде " + past.fills : "нет прошлого периода") +
      stTile("Средний расход", a.avg === null ? "—" : FL.fmt(a.avg, 2), "л/100", "по полным отрезкам") +
      stTile("Средняя цена", a.avgPrice === null ? "—" : FL.fmt(a.avgPrice, 2), "₽/л", "по всем заправкам") +
      stTile("Цена километра", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", "по полным · всего " + FL.fmt(a.totalCost ? Math.round(a.totalCost) : 0, 0) + " ₽") +
    "</div>" + basisNoteHtml();
}

function renderPanelStyle(a){
  var host = FL.el("dashAlt");
  var out = "";
  var prev = stylePrev(a);
  var drift = (prev !== null && a.avg !== null) ? a.avg - prev : null;
  var pls = [];
  if(a.avg === null){
    pls.push({cls:"ok", title:"Нет данных о расходе", d:"Добавьте две заправки с пробегом — появится оценка."});
  }else if(drift !== null && drift < 0){
    pls.push({cls:"ok", title:"Расход в норме", d:"Сейчас " + FL.fmt(a.avg, 2) + " л/100км · ниже прошлого на " + FL.fmt(Math.abs(drift), 2)});
  }else if(drift !== null && drift > anomalyMarginPct() * 0.01 * prev){
    pls.push({cls:"warn", title:"Расход растёт — проверьте", d:"Сейчас " + FL.fmt(a.avg, 2) + " л/100км, выше среднего на " + FL.fmt(drift / prev * 100, 0) + "%"});
  }else{
    pls.push({cls:"ok", title:"Расход в норме", d:"Сейчас " + FL.fmt(a.avg, 2) + " л/100км — в пределах вашего среднего"});
  }
  pls.push({cls:a.avgPrice !== null && a.avgPrice > 60 ? "warn" : "ok", title:"Цена " + (a.avgPrice === null ? "топлива" : FL.fmt(a.avgPrice, 2) + " ₽/л"), d:a.avgPrice === null ? "нет данных о цене" : "≈ " + FL.fmt(Math.round(a.totalCost || 0), 0) + " ₽ за период"});
  var hot = FL.store.activeReminders().filter(function(r){ return FL.analyze.reminderStatus(r, a).level > 0; });
  pls.push({cls: hot.length ? "bad" : "ok", title: hot.length ? "Пора по срокам" : "Сроки в норме", d: hot.length ? hot.slice(0,3).map(function(r){ return esc(r.title) + " — " + esc(FL.analyze.reminderStatus(r, a).text); }).join("; ") : "напоминания не горят"});
  out = pls.map(function(p){
    return "<div class='st-pl " + p.cls + "'><div class='q'><span class='dot'></span>" + esc(p.title) + "</div><div class='d'>" + p.d + "</div></div>";
  }).join("");
  if(out){
    host.innerHTML = "<div class='panel'><div class='panel-head'><h2>Пульт</h2><span class='aside-note'>Три ответа вместо отчёта</span></div><div style='padding:12px 16px 16px'>" + out + "</div></div>" + basisNoteHtml();
  }else{
    host.innerHTML = "<div class='st-empty'>Нет данных — добавьте заправки.</div>";
  }
}

function renderByStyle(){
  var a = FL.analyze.analyze();
  var style = FL.styleMode || FL.DEFAULT_STYLE || "classic";
  var classic = FL.el("dashClassic"), alt = FL.el("dashAlt");
  if(style === "classic"){
    if(classic) classic.hidden = false;
    if(alt) alt.hidden = true;
    renderVehicle();
    renderKpis(a);
    renderTank(a);
    renderOwnership();
    renderMainChart(a);
    renderMonths();
    renderBreakdown();
    renderTable(a);
  }else{
    if(classic) classic.hidden = true;
    if(alt) alt.hidden = false;
    if(!a.fills && alt){
      var em = emptyJournal(a);
      alt.innerHTML = "<div class='panel'><div class='st-empty'><b>" + FL.esc(em.title) + "</b><div>" + FL.esc(em.text) + "</div></div></div>";
    }else if(style === "gauges") renderGaugesStyle(a);
    else if(style === "buckets") renderBucketsStyle(a);
    else if(style === "diagnostic") renderDiagnosticStyle(a);
    else if(style === "compare") renderCompareStyle(a);
    else if(style === "panel") renderPanelStyle(a);
    else renderGaugesStyle(a);
  }
  renderDemoBanner();
  renderReminderBanner();
}

function renderAll(){
  renderByStyle();
}

function commit(){
  FL.analyze.invalidate();
  FL.log && FL.log("I", "commit: saving " + FL.entries.length + " entries, vehicle=" + FL.vehicle.id);
  FL.store.saveState("commit");
  renderAll();
  FL.report.autoBackup();
}
