/* dashboard.js — главный экран: показатели, графики, разбивки, таблица, commit */
"use strict";

window.FL = window.FL || {};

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
  FL.el("kpiConsumption").textContent = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  FL.el("methodNote").textContent = a.avg === null ? "нужно минимум две заправки с пробегом" : (a.method === "full" ? "по методу полного бака" : "по всем отрезкам (нет двух полных баков)");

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
  FL.el("kpiCostSub").textContent = a.fills ? "средний чек " + FL.fmt(Math.round(a.totalCost / FL.analyze.countCosted()), 0) + " ₽" : "—";

  FL.el("kpiPerKm").textContent = a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2);
  FL.el("kpiPriceSub").textContent = a.avgPrice === null ? "—" : "средняя цена " + FL.fmt(a.avgPrice, 2) + " ₽/л";

  FL.charts.renderGauge(a.avg);
}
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
  FL.el("emptyState").hidden = has;
  FL.el("tableWrap").style.display = has ? "" : "none";
  FL.el("tableNote").textContent = has ? rows.length + " " + FL.plural(rows.length, "запись", "записи", "записей") : "";
  body.innerHTML = rows.map(function(r){
    var e = r.e;
    var ppl = e.cost !== null ? e.cost / e.vol : null;
    return "<tr>" +
      "<td>" + (e.photo ? '<img class="thumb" src="' + e.photo + '" alt="Чек" data-photo="' + e.id + '">' : "") + FL.dateShort(e.date) + ' <span class="fuel-meta">' + new Date(e.date).getFullYear() + "</span></td>" +
      '<td class="ta-r num">' + (e.odo === null ? "—" : FL.fmt(e.odo)) + "</td>" +
      '<td class="ta-r num" style="color:' + (r.dist ? "var(--ink-2)" : "var(--muted)") + '">' + (r.dist ? "+" + FL.fmt(r.dist) : "—") + "</td>" +
      '<td class="ta-r num">' + FL.fmt(e.vol, 1) + "</td>" +
      '<td><span class="fuel-tag"><span class="dot" style="background:' + (FL.FUEL_COLORS[e.fuel] || "#146c4a") + '"></span>' + FL.esc(e.fuel) + "</span></td>" +
      '<td><span class="badge ' + (e.full ? "full" : "part") + '">' + (e.full ? "полный" : "неполный") + "</span></td>" +
      '<td class="ta-r num">' + (ppl === null ? "—" : FL.fmt(ppl, 2)) + "</td>" +
      '<td class="ta-r num">' + (e.cost === null ? "—" : FL.fmt(e.cost, 0)) + "</td>" +
      '<td class="ta-r num">' + (r.l100 === null ? "—" : FL.fmt(r.l100, 2)) + "</td>" +
      '<td class="row-actions">' +
        '<button class="icon-btn" type="button" data-act="edit" data-id="' + e.id + '" aria-label="Изменить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_EDIT + "</button>" +
        '<button class="icon-btn" type="button" data-act="del" data-id="' + e.id + '" aria-label="Удалить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_DEL + "</button>" +
      "</td></tr>";
  }).join("");
}
function renderDemoBanner(){
  var hasDemo = FL.store.activeList().some(function(e){ return e.demo; });
  FL.el("demoBanner").hidden = !hasDemo;
}
function renderAll(){
  var a = FL.analyze.analyze();
  renderVehicle();
  renderKpis(a);
  renderTank(a);
  renderOwnership();
  renderMainChart(a);
  renderMonths();
  renderBreakdown();
  renderTable(a);
  renderDemoBanner();
  renderReminderBanner();
}
function commit(){
  FL.analyze.invalidate();
  FL.log && FL.log("I", "commit: saving " + FL.entries.length + " entries, vehicle=" + FL.vehicle.id);
  FL.store.saveState("commit");
  renderAll();
  FL.report.autoBackup();
}
