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
function buildRows(list){
  var rows = [], prev = null;
  list.forEach(function(e){
    var dist = null, l100 = null;
    if(e.odo !== null && prev && prev.odo !== null && e.odo > prev.odo){
      dist = e.odo - prev.odo;
      l100 = entryEqVol(e) / dist * 100;
    }
    rows.push({e:e, dist:dist, l100:l100});
    if(e.odo !== null) prev = e;
  });
  return rows;
}
function buildSegments(rows){
  var ff = [], anchor = -1, ratio = fuelRatio();
  for(var i = 0; i < rows.length; i++){
    if(!rows[i].e.full || rows[i].e.odo === null) continue;
    if(anchor >= 0){
      var vol = 0, vol2 = 0, dist = 0, ok = true;
      for(var j = anchor + 1; j <= i; j++){
        vol += rows[j].e.vol;
        vol2 += rows[j].e.vol2 || 0;
        if(rows[j].dist === null){ ok = false; break; }
        dist += rows[j].dist;
      }
      var volEq = vol + vol2 * ratio;
      if(ok && dist > 0){
        ff.push({
          vol: vol, vol2: vol2, volEq: volEq, dist: dist, l100: volEq / dist * 100,
          from: rows[anchor].e, to: rows[i].e,
          label: FL.dateShort(rows[i].e.date)
        });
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
  var vol = 0, vol2 = 0, dist = 0, ratio = fuelRatio();
  ff.forEach(function(s){ vol += s.vol; vol2 += s.vol2 || 0; dist += s.dist; });
  var volEq = vol + vol2 * ratio;
  return {vol: vol, vol2: vol2, volEq: volEq, dist: dist, l100: dist > 0 ? volEq / dist * 100 : null};
}
function segmentHigh(l100, avg){
  if(l100 === null || !isFinite(l100) || avg === null || !isFinite(avg) || avg <= 0) return false;
  var margin = (FL.ANOMALY && FL.ANOMALY.marginPct) || 25;
  var floor = (FL.ANOMALY && FL.ANOMALY.minL100) || 0;
  return l100 > avg * (1 + margin / 100) && l100 >= floor;
}
function computeAnalyze(){
  var list = sortByTime(FL.store.activeList());
  var rows = buildRows(list);
  var ff = buildSegments(rows);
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

  var totalVol = 0, totalVol2 = 0, totalCost = 0, costLitres = 0, costEq = 0, odoMin = null, odoMax = null;
  var ratio = fuelRatio();
  FL.store.activeList().forEach(function(e){
    var v2 = e.vol2 || 0;
    totalVol += e.vol;
    totalVol2 += v2;
    if(e.cost !== null){ totalCost += e.cost; costLitres += e.vol + v2; costEq += e.vol + v2 * ratio; }
    if(e.odo !== null){
      if(odoMin === null || e.odo < odoMin) odoMin = e.odo;
      if(odoMax === null || e.odo > odoMax) odoMax = e.odo;
    }
  });
  var totalDist = (odoMin !== null && odoMax !== null) ? odoMax - odoMin : null;
  var totalLitres = totalVol + totalVol2;
  var totalEq = totalVol + totalVol2 * ratio;
  var avgPrice = costLitres > 0 ? totalCost / costLitres : null;
  var priceEq = costEq > 0 ? totalCost / costEq : null;
  var costPerKm = (avg !== null && priceEq !== null) ? avg / 100 * priceEq : null;

  var best = null, worst = null;
  ff.forEach(function(s){
    if(!best || s.l100 < best.l100) best = s;
    if(!worst || s.l100 > worst.l100) worst = s;
  });
  var delta = null;
  if(ff.length >= 2) delta = ff[ff.length-1].l100 - ff[ff.length-2].l100;

  return {
    rows: rows, ff: ff, avg: avg, method: ff.length ? "full" : "segment",
    totalVol: totalVol, totalVol2: totalVol2, totalLitres: totalLitres, totalEq: totalEq,
    totalCost: totalCost, avgPrice: avgPrice, priceEq: priceEq, ratio: ratio,
    totalDist: totalDist, odoMin: odoMin, odoMax: odoMax,
    costPerKm: costPerKm, fills: FL.store.activeList().length,
    best: best, worst: worst, delta: delta
  };
}

function maxTank(){ return (FL.num(FL.vehicle.tank) || 60) + (FL.num(FL.vehicle.extra) || 0); }
function maxTank2(){ return (FL.num(FL.vehicle.tank2) || 0) + (FL.num(FL.vehicle.extra2) || 0); }

function tankEstimate(a){
  var src = FL.store.activeList();
  if(!src.length) return null;
  var cap = maxTank(), cap2 = maxTank2(), ratio = fuelRatio();
  var list = src.slice().sort(function(x, y){ return (FL.timeOf(x) - FL.timeOf(y)) || ((x.odo || 0) - (y.odo || 0)); });
  var level = 0, level2 = 0;
  list.forEach(function(e){
    level = e.full ? Math.min(cap, Math.max(e.vol, FL.vehicle.tank)) : Math.min(cap, level + e.vol);
    if(cap2 > 0) level2 = Math.min(cap2, level2 + (e.vol2 || 0));
  });
  var last = list[list.length - 1];
  var dist = 0;
  if(last.odo !== null){
    var top = last.odo;
    for(var i = 0; i < list.length; i++){ if(list[i].odo !== null && list[i].odo > top) top = list[i].odo; }
    dist = Math.max(0, top - last.odo);
  }
  var perKm = a.avg !== null ? a.avg / 100 : null;
  var now = perKm !== null ? Math.max(0, level - dist * perKm) : level;
  var now2 = 0;
  if(cap2 > 0){
    var perKm2 = perKm !== null && ratio > 0 ? perKm / ratio : null;
    now2 = perKm2 !== null ? Math.max(0, level2 - dist * perKm2) : level2;
  }
  var eqNow = now + now2 * ratio;
  return {
    level: now,
    level2: now2,
    pct: cap > 0 ? now / cap * 100 : 0,
    pct2: cap2 > 0 ? now2 / cap2 * 100 : 0,
    range: perKm && perKm > 0 ? eqNow / perKm : null,
    cap: cap,
    cap2: cap2,
    ratio: ratio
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
      var days = Math.ceil((dd - Date.now()) / 86400000);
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
FL.analyze.fuelRatio = fuelRatio;
FL.analyze.entryEqVol = entryEqVol;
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