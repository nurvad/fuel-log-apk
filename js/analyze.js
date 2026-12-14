/* analyze.js — расчёт расхода, остатка в баке, стоимости владения, статусов напоминаний */
"use strict";

window.FL = window.FL || {};

var _cache = {rev: -1, result: null};
FL.analyze = FL.analyze || {};
FL.analyze.invalidate = function(){ _cache.rev = -1; };
function analyze(){
  if(_cache.rev === FL.store.revision() && _cache.result !== null){ return _cache.result; }
  var result = computeAnalyze();
  _cache.rev = FL.store.revision();
  _cache.result = result;
  return result;
}
/* Коэффициент приведения второго топлива к основному (из настроек авто):
   1 л второго топлива = ratio л основного. По умолчанию 1 — тогда расчёт
   совпадает с однотопливным. */
function fuelRatio(){
  var r = (FL.vehicle && FL.num(FL.vehicle.ratio)) || null;
  return r !== null && r > 0 ? r : 1;
}
function entryEqVol(e){
  return e.vol + (e.vol2 || 0) * fuelRatio();
}
function sortByTime(list){
  return list.slice().sort(function(a, b){
    return (FL.timeOf(a) - FL.timeOf(b)) || ((a.odo || 0) - (b.odo || 0));
  });
}
function yearOf(date){ return String(date || "").slice(0, 4); }

/* Разбивка записей по видам: старый чек с двумя топливами разводится на две
   записи (id + ".g"), чтобы литры газа не терялись. Используется и дашбордом,
   и годовым обзором. */
function splitByFuel(src){
  var map = {};
  function push(e){ (map[e.fuel] = map[e.fuel] || []).push(e); }
  src.forEach(function(e){
    push(e);
    if(e.vol2 > 0 && e.fuel2 && e.fuel2 !== e.fuel){
      push({id: e.id + ".g", vehicleId: e.vehicleId, date: e.date, odo: e.odo,
            vol: e.vol2, fuel: e.fuel2, full: true, cost: null,
            photo: e.photo || "", demo: !!e.demo, vol2: 0, fuel2: ""});
    }
  });
  return map;
}

/* Пробег — сумма приростов по времени. После замены приборки (odoReset)
   прирост не считается, иначе разница даёт завышенный пробег. */
function totalDistance(list){
  var prev = null, acc = 0, has = false;
  sortByTime(list).forEach(function(e){
    if(e.odo === null) return;
    if(prev !== null && !e.odoReset && e.odo >= prev){ acc += e.odo - prev; has = true; }
    prev = e.odo;
  });
  return has ? acc : null;
}
function buildRows(list){
  var rows = [], prev = null;
  list.forEach(function(e){
    var dist = null, l100 = null, noOdo = false;
    if(e.odoReset) prev = null;
    if(e.odo === null){
      noOdo = true;
      if(prev) dist = 0;
    }else if(prev && prev.odo !== null && e.odo >= prev.odo){
      /* Пробег может совпасть с предыдущей записью: два вида топлива заливают
         на одной заправке. Тогда dist = 0 (отрезка нет), а не «нет данных»:
         иначе такая строка обнуляла бы весь отрезок полного бака (2.0.23). */
      dist = e.odo - prev.odo;
      /* 2.0.25: расход отрезка — только литры своего вида. Раньше сюда входил
         приведённый объём бензина и газа (`entryEqVol`), и в бензиновую цепочку
         попадали литры газа из чека с двумя видами. */
      l100 = dist > 0 ? e.vol / dist * 100 : null;
    }
    rows.push({e:e, dist:dist, l100:l100, noOdo:noOdo});
    if(e.odo !== null) prev = e;
  });
  return rows;
}
function buildSegments(rows){
  var ff = [], anchor = -1, carry = 0, carry2 = 0;
  for(var i = 0; i < rows.length; i++){
    if(!rows[i].e.full || rows[i].e.odo === null) continue;
    if(anchor >= 0){
      var vol = carry, vol2 = carry2, dist = 0, ok = true;
      for(var j = anchor + 1; j <= i; j++){
        vol += rows[j].e.vol;
        vol2 += rows[j].e.vol2 || 0;
        if(rows[j].dist === null && !rows[j].noOdo){ ok = false; break; }
        dist += rows[j].dist || 0;
      }
      if(ok && dist === 0){
        /* Две полные заправки на одном пробеге (долили на той же АЗС): отрезка
           нет, но литры реальные — переносим их в следующий отрезок, иначе
           объём молча терялся (2.0.23). */
        carry = vol;
        carry2 = vol2;
      }else if(ok){
        ff.push({
          vol: vol, vol2: vol2, volEq: vol, dist: dist, l100: vol / dist * 100,
          incomplete: !!rows[i].e.missed,
          from: rows[anchor].e, to: rows[i].e,
          label: FL.dateShort(rows[i].e.date)
        });
        carry = 0;
        carry2 = 0;
      }else{
        carry = 0;
        carry2 = 0;
      }
    }
    anchor = i;
  }
  return ff;
}
function segmentsFor(list){
  return buildSegments(buildRows(sortByTime(list || FL.store.activeList())));
}
function summarizeSegments(ff){
  var vol = 0, vol2 = 0, dist = 0;
  /* 2.0.25: отрезок считается только своим видом. Отрезки с незалогированной
     заправкой (`incomplete`) в средний расход не входят. */
  ff.forEach(function(s){
    if(s.incomplete) return;
    vol += s.vol; vol2 += s.vol2 || 0; dist += s.dist;
  });
  return {vol: vol, vol2: vol2, volEq: vol, dist: dist,
          l100: dist > 0 ? vol / dist * 100 : null};
}
function segmentHigh(l100, avg){
  if(l100 === null || !isFinite(l100) || avg === null || !isFinite(avg) || avg <= 0) return false;
  var margin = (FL.ANOMALY && FL.ANOMALY.marginPct) || 25;
  var floor = (FL.ANOMALY && FL.ANOMALY.minL100) || 0;
  return l100 > avg * (1 + margin / 100) && l100 >= floor;
}
/* Расход считается раздельно по каждому виду топлива: цепочка полных
   заправок строится внутри своей метки (бензин своим рядом, газ своим).
   Так заправка «50 л газа» не смешивается с бензиновой цепочкой. */
function fuelConsumption(label, list){
  var rows = buildRows(list);
  var ff = buildSegments(rows);
  var totalVol = 0, totalCost = 0, costLitres = 0;
  list.forEach(function(e){
    totalVol += e.vol;
    /* Чек с двумя видами общий: его сумма не делится на литры одного вида,
       иначе средняя цена вида завышается (напр. 4962 ₽ / 29 л = 171 ₽/л).
       Такие чеки в цену не входят — это видно и в разбивке «По видам». */
    if(e.cost !== null && !(e.vol2 > 0)){ totalCost += e.cost; costLitres += e.vol; }
  });
  var seg = summarizeSegments(ff);
  var avg = null;
  if(seg.dist > 0){
    avg = seg.l100;
  }else{
    var sumVol = 0, sumDist = 0;
    rows.forEach(function(r){
      if(r.dist !== null){ sumVol += r.e.vol; sumDist += r.dist; }
    });
    avg = sumDist > 0 ? sumVol / sumDist * 100 : null;
  }
  var best = null, worst = null;
  ff.forEach(function(s){
    if(!best || s.l100 < best.l100) best = s;
    if(!worst || s.l100 > worst.l100) worst = s;
  });
  var delta = null;
  if(ff.length >= 2) delta = ff[ff.length-1].l100 - ff[ff.length-2].l100;
  return {
    label: label, rows: rows, ff: ff, avg: avg, method: ff.length ? "full" : "segment",
    totalVol: totalVol, totalCost: totalCost, avgPrice: costLitres > 0 ? totalCost / costLitres : null,
    fills: list.length, best: best, worst: worst, delta: delta
  };
}
function computeAnalyze(){
  var src = FL.store.activeList();
  if(!src.length) return emptyResult();

  /* Каждый вид учитывается своей цепочкой заправок. Старые чеки с двумя
     топливами в одной записи (vol2/fuel2) разводятся на две записи, чтобы
     литры газа не терялись. */
  var byFuelMap = splitByFuel(src);
  var labels = Object.keys(byFuelMap);
  var byFuel = labels.map(function(label){ return fuelConsumption(label, sortByTime(byFuelMap[label])); });
  byFuel.sort(function(a, b){ return b.totalVol - a.totalVol; }); // доминантный вид — первый

  var primary = byFuel[0], secondary = byFuel[1] || null;

  var totalCost = 0, costLitres = 0, odoMin = null, odoMax = null;
  var totalVol2 = 0, costed = 0;
  src.forEach(function(e){
    if(e.cost !== null){ totalCost += e.cost; costLitres += e.vol + (e.vol2 || 0); costed++; }
    if(e.odo !== null){
      if(odoMin === null || e.odo < odoMin) odoMin = e.odo;
      if(odoMax === null || e.odo > odoMax) odoMax = e.odo;
    }
  });
  totalVol2 = secondary ? secondary.totalVol : 0;
  /* 2.0.26: пробег — сумма приростов по времени, а не odoMax − odoMin: после
     замены приборки (новый отсчёт одометра) разница давала завышенный пробег. */
  var totalDist = totalDistance(src);
  var totalLitres = byFuel.reduce(function(sum, f){ return sum + f.totalVol; }, 0);
  var avgPriceAll = costLitres > 0 ? totalCost / costLitres : null;
  /* «Средняя цена литра» по всем чекам при двух видах — смесь (78 и 54 → 60,9).
     Наружу отдаём цену доминантного вида, общая остаётся в avgPriceAll для
     графика цены, где в одной линии лежат все заправки. */
  var avgPrice = (byFuel.length > 1 && primary.avgPrice !== null) ? primary.avgPrice : avgPriceAll;

  /* ₽/км: при одном виде — как раньше (расход × средняя цена литра),
     при двух — честно делим общие траты на общий пробег. Если суммы указаны не
     у всех заправок, вывод — «≈» (см. costPartial), а не 0,00 ₽/км. */
  var costPerKm = null;
  if(totalDist !== null && totalDist > 0 && byFuel.length > 1){
    costPerKm = totalCost > 0 ? totalCost / totalDist : null;
  }else if(primary.avg !== null && primary.avgPrice !== null){
    costPerKm = primary.avg / 100 * (secondary ? (avgPrice !== null ? avgPrice : primary.avgPrice) : primary.avgPrice);
  }

  var rows = [];
  byFuel.forEach(function(f){ rows = rows.concat(f.rows); });
  rows.sort(function(a, b){ return (FL.timeOf(a.e) - FL.timeOf(b.e)) || ((a.e.odo || 0) - (b.e.odo || 0)); });

  return {
    rows: rows, ff: primary.ff, avg: primary.avg, method: primary.method,
    byFuel: byFuel, fuelLabels: labels,
    avg2: secondary ? secondary.avg : null, ff2: secondary ? secondary.ff : [],
    totalVol: primary.totalVol, totalVol2: totalVol2, totalLitres: totalLitres,
    totalCost: totalCost, avgPrice: avgPrice, avgPriceAll: avgPriceAll,
    totalDist: totalDist, odoMin: odoMin, odoMax: odoMax,
    costPerKm: costPerKm, costPartial: costed < src.length, fills: src.length,
    best: primary.best, worst: primary.worst, delta: primary.delta
  };
}
function emptyResult(){
  return {
    rows: [], ff: [], avg: null, method: "segment", byFuel: [], fuelLabels: [],
    avg2: null, ff2: [], totalVol: 0, totalVol2: 0, totalLitres: 0,
    totalCost: 0, avgPrice: null, avgPriceAll: null, totalDist: null, odoMin: null, odoMax: null,
    costPerKm: null, costPartial: true, fills: 0, best: null, worst: null, delta: null
  };
}
function maxTank(){ return (FL.num(FL.vehicle.tank) || FL.SYSTEM.DEFAULT_TANK_L) + (FL.num(FL.vehicle.extra) || 0); }
function maxTank2(){ return FL.num(FL.vehicle.tank2) || 0; }

/* ===== Годовой обзор «Мой год на дороге» (2.1.1) ===== */
var MONTHS = ["январь","февраль","март","апрель","май","июнь","июль",
              "август","сентябрь","октябрь","ноябрь","декабрь"];

function yearStats(year){
  var ys = String(year);
  var src = FL.store.activeList().filter(function(e){ return yearOf(e.date) === ys; });
  var expenses = FL.store.activeExpenses().filter(function(x){ return yearOf(x.date) === ys; });
  var res = {
    year: Number(year), empty: true, fills: 0, litres: 0,
    fuelCost: 0, otherCost: 0, totalCost: 0,
    dist: null, avg: null, avgPrice: null, check: null, perKm: null,
    byFuel: [], best: null, worst: null,
    months: [], month: null, monthSum: 0,
    firstDate: null, lastDate: null
  };
  if(!src.length) return res;

  var map = splitByFuel(src);
  var byFuel = Object.keys(map).map(function(label){
    var f = fuelConsumption(label, sortByTime(map[label]));
    return {label: label, avg: f.avg, totalVol: f.totalVol, totalCost: f.totalCost,
            avgPrice: f.avgPrice, fills: f.fills, ff: f.ff, best: f.best, worst: f.worst};
  });
  byFuel.sort(function(a, b){ return b.totalVol - a.totalVol; });

  var fuelCost = 0, costed = 0;
  var months = [];
  for(var m = 0; m < 12; m++) months.push({cost: 0, litres: 0, fills: 0});
  src.forEach(function(e){
    var mi = Number(String(e.date).slice(5, 7)) - 1;
    if(mi >= 0 && mi < 12){
      months[mi].litres += e.vol;
      months[mi].fills++;
      if(e.cost !== null) months[mi].cost += e.cost;
    }
    if(e.cost !== null){ fuelCost += e.cost; costed++; }
  });
  /* Легаси-чек с vol2: литры второго вида уже вошли в byFuel[].totalVol,
     поэтому общий объём берём по видам, а не по e.vol. */
  var litres = byFuel.reduce(function(sum, f){ return sum + f.totalVol; }, 0);

  var otherCost = expenses.reduce(function(sum, x){ return sum + x.amount; }, 0);
  var month = null, monthSum = 0;
  months.forEach(function(x, i){ if(x.cost > monthSum){ monthSum = x.cost; month = i; } });
  if(monthSum <= 0){ month = null; }

  var best = null, worst = null;
  byFuel.forEach(function(f){
    (f.ff || []).forEach(function(s){
      if(s.incomplete) return;
      var item = {l100: s.l100, date: s.to.date, fuel: f.label};
      if(!best || item.l100 < best.l100) best = item;
      if(!worst || item.l100 > worst.l100) worst = item;
    });
  });

  var sorted = sortByTime(src);
  var dist = totalDistance(src);
  var spent = fuelCost + otherCost;
  return {
    year: Number(year), empty: false,
    fills: src.length, litres: litres,
    fuelCost: fuelCost, otherCost: otherCost, totalCost: spent,
    dist: dist,
    avg: byFuel[0] ? byFuel[0].avg : null,
    avgPrice: byFuel[0] ? byFuel[0].avgPrice : null,
    check: costed > 0 ? fuelCost / costed : null,
    perKm: (dist && spent > 0) ? spent / dist : null,
    byFuel: byFuel, best: best, worst: worst,
    months: months, month: month, monthSum: monthSum,
    firstDate: sorted[0].date, lastDate: sorted[sorted.length - 1].date
  };
}

/* Годы, за которые есть записи, новые сверху. Для переключателя. */
function yearsWithData(){
  var set = {};
  FL.store.activeList().forEach(function(e){
    var y = yearOf(e.date);
    if(y) set[y] = true;
  });
  return Object.keys(set).sort().reverse();
}

/* Остаток по баку считается по заправкам своего вида: бензиновый бак —
   по не-газовым меткам, газовый — по метке второй заправки. */
function tankEstimate(a){
  var src = FL.store.activeList();
  if(!src.length) return null;
  var gasLabel = FL.vehicle.fuel2 || "";
  var isGas = function(e){ return gasLabel && e.fuel === gasLabel; };
  var cap = maxTank(), cap2 = maxTank2();
  /* расход для оценки остатка — по доминантному виду (PROJECT.md, «Остаток
     второго бака»: оба бака оцениваются одним расходом). Объявлен до levelFor,
     потому что levelFor читает pkm при каждом вызове. */
  var primary = a.byFuel && a.byFuel[0] ? a.byFuel[0] : null;
  var pkm = primary && primary.avg !== null ? primary.avg / 100 : null;
  /* 2.0.24: уровень идёт по записям и между заправками уменьшается на
     пройденный пробег. Раньше он только прибавлялся и упирался в ёмкость,
     поэтому «полный» бак навсегда оставался полным, а «хватит на ~N км»
     не реагировало на новые заправки. */
  function levelFor(list, capacity, nominal){
    if(!list.length) return null;
    var sorted = list.slice().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y) || ((x.odo||0) - (y.odo||0)); });
    var level = 0, prevOdo = null;
    sorted.forEach(function(e){
      if(prevOdo !== null && e.odo !== null && e.odo >= prevOdo && pkm){
        level = Math.max(0, level - (e.odo - prevOdo) * pkm);
      }
      level = e.full ? Math.min(capacity, Math.max(e.vol, nominal)) : Math.min(capacity, level + e.vol);
      if(e.odo !== null) prevOdo = e.odo;
    });
    return level;
  }
  var petroList = src.filter(function(e){ return !isGas(e); });
  var gasList = src.filter(isGas);
  /* Легаси-чеки держат газ в vol2 бензиновой записи: без этого газовый бак
     считался пустым («Газ ≈ 0,0 л» при залитых 75 л). */
  src.forEach(function(e){
    if(e.vol2 > 0 && gasLabel && e.fuel2 === gasLabel){
      gasList.push({date: e.date, odo: e.odo, vol: e.vol2, full: e.full});
    }
  });
  var level = levelFor(petroList, cap, FL.num(FL.vehicle.tank) || FL.SYSTEM.DEFAULT_TANK_L) || 0;
  var level2 = cap2 > 0 ? (levelFor(gasList, cap2, FL.num(FL.vehicle.tank2) || 0) || 0) : 0;

  /* 2.0.24: отдельного «догоняющего» вычитания top − last.odo больше нет.
     Расход уже учтён в levelFor, повторное списание давало двойной счёт
     при записи с меньшим пробегом. now2 тоже всегда из levelFor. */
  var now = level, now2 = level2;
  var gasPrimary = primary && primary.label === gasLabel;
  var eqNow = now + now2 * (gasPrimary ? 1 : (FL.analyze.fuelRatio ? FL.analyze.fuelRatio() : 1));
  return {
    level: now, level2: now2,
    pct: cap > 0 ? now / cap * 100 : 0,
    pct2: cap2 > 0 ? now2 / cap2 * 100 : 0,
    range: pkm && pkm > 0 ? eqNow / pkm : null,
    cap: cap, cap2: cap2,
    ratio: gasPrimary ? 1 : (FL.analyze.fuelRatio ? FL.analyze.fuelRatio() : 1),
    fuel: primary ? primary.label : "",
    fuel2: gasLabel
  };
}

function countCosted(){
  var n = 0;
  FL.store.activeList().forEach(function(e){ if(e.cost !== null) n++; });
  return n || 1;
}

function monthSpan(){
  var ds = [];
  FL.store.activeList().forEach(function(e){ ds.push(new Date(e.date).getTime()); });
  FL.store.activeExpenses().forEach(function(x){ ds.push(new Date(x.date).getTime()); });
  if(!ds.length) return 1;
  var min = Math.min.apply(null, ds), max = Math.max.apply(null, ds);
  var a = new Date(min), b = new Date(max);
  var months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
  return Math.max(1, months);
}

function ownershipStats(){
  var a = analyze();
  var other = 0;
  FL.store.activeExpenses().forEach(function(x){ other += x.amount; });
  var fuel = a.totalCost || 0;
  var total = fuel + other;
  var months = monthSpan();
  return {
    fuel: fuel, other: other, total: total, dist: a.totalDist,
    perKm: (a.totalDist && a.totalDist > 0) ? total / a.totalDist : null,
    perMonth: total / months, months: months,
    count: FL.store.activeExpenses().length
  };
}

function maxOdoValue(){
  var m = null;
  FL.store.activeList().forEach(function(e){ if(e.odo !== null && (m === null || e.odo > m)) m = e.odo; });
  return m;
}

function addMonthsIso(iso, months){
  var d = new Date(String(iso).slice(0, 10) + "T09:00");
  if(!isFinite(d.getTime()) || !(months > 0)) return null;
  var day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  var lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return FL.dateStamp(d);
}

function reminderDue(r){
  var date = null, odo = null, dateComputed = false, odoComputed = false;
  if(r.dueDate){
    date = r.dueDate.slice(0, 10);
  }else if(r.everyMonths > 0 && r.lastDone){
    date = addMonthsIso(r.lastDone, r.everyMonths);
    dateComputed = !!date;
  }
  if(r.dueOdo !== null){
    odo = r.dueOdo;
  }else if(r.everyKm > 0 && r.lastOdo !== null){
    odo = r.lastOdo + r.everyKm;
    odoComputed = true;
  }
  return {date: date, odo: odo, dateComputed: dateComputed, odoComputed: odoComputed};
}

function reminderStatus(r, a){
  var reasons = [], level = 0;
  if(r.doneDate) return {level: 0, text: ""};
  var due = reminderDue(r);
  if(due.date){
    var dd = new Date(due.date + "T09:00").getTime();
    if(isFinite(dd)){
      var days = Math.ceil((dd - Date.now()) / FL.SYSTEM.MS_PER_DAY);
      if(days < 0){ reasons.push("просрочено на " + Math.abs(days) + " " + FL.plural(Math.abs(days), "день", "дня", "дней")); level = Math.max(level, 2); }
      else if(days === 0){ reasons.push("сегодня"); level = Math.max(level, 1); }
      else if(days <= 30){ reasons.push("через " + days + " " + FL.plural(days, "день", "дня", "дней")); level = Math.max(level, 1); }
    }
  }
  if(due.odo !== null && a.odoMax !== null){
    var left = due.odo - a.odoMax;
    if(left <= 0){ reasons.push("пробег превышен на " + FL.fmt(Math.abs(left)) + " км"); level = Math.max(level, 2); }
    else if(left <= 500){ reasons.push("через " + FL.fmt(left) + " км"); level = Math.max(level, 1); }
  }
  return {level: level, text: reasons.join(", ")};
}

function reminderTarget(r){
  var due = reminderDue(r);
  var parts = [];
  if(due.date) parts.push("до " + FL.dateFull(due.date + "T09:00"));
  if(due.odo !== null) parts.push("на " + FL.fmt(due.odo) + " км");
  if(!parts.length) return "без срока";
  if(r.everyMonths > 0) parts.push("+" + r.everyMonths + " " + FL.plural(r.everyMonths, "мес", "мес", "мес"));
  if(r.everyKm > 0) parts.push("+" + FL.fmt(r.everyKm) + " км");
  return parts.join(" · ");
}

FL.analyze.analyze = analyze;
FL.analyze.segments = segmentsFor;
FL.analyze.summarizeSegments = summarizeSegments;
FL.analyze.segmentHigh = segmentHigh;
FL.analyze.fuelConsumption = fuelConsumption;
FL.analyze.buildRows = buildRows;
FL.analyze.buildSegments = buildSegments;
FL.analyze.fuelRatio = fuelRatio;
FL.analyze.entryEqVol = entryEqVol;
FL.analyze.yearStats = yearStats;
FL.analyze.yearsWithData = yearsWithData;
FL.analyze.yearMonths = MONTHS;
FL.analyze.maxTank = maxTank;
FL.analyze.maxTank2 = maxTank2;
FL.analyze.tankEstimate = tankEstimate;
FL.analyze.countCosted = countCosted;
FL.analyze.ownershipStats = ownershipStats;
FL.analyze.maxOdoValue = maxOdoValue;
FL.analyze.reminderStatus = reminderStatus;
FL.analyze.reminderTarget = reminderTarget;
FL.analyze.reminderDue = reminderDue;
FL.analyze.addMonthsIso = addMonthsIso;