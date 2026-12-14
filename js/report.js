/* report.js — экспорт/импорт, автобэкап, PDF-отчёт, скачивание файлов */
"use strict";

window.FL = window.FL || {};

function toBase64(str){
  var bytes = new TextEncoder().encode(str);
  var bin = "";
  for(var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function download(name, content, type){
  var mime = type || "application/json";
  var plainMime = mime.split(";")[0];
  if(window.AndroidFiles && typeof window.AndroidFiles.save === "function"){
    try{
      window.AndroidFiles.save(name, plainMime, toBase64(content));
      return;
    }catch(err){}
  }
  try{
    var blob = new Blob([content], {type: plainMime + ";charset=utf-8"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 0);
  }catch(err){
    FL.toast && FL.toast("Браузер заблокировал скачивание. Откройте файл в обычном окне и повторите.");
  }
}
function backupPayload(){
  return JSON.stringify({exported:new Date().toISOString(), version: FL.APP_VERSION, vehicles: FL.vehicles, activeVehicleId: FL.activeVehicleId, entries: FL.entries, expenses: FL.expenses, reminders: FL.reminders}, null, 2);
}
function exportJSON(){
  download("fuel-log.json", backupPayload());
  FL.log && FL.log("I", "exportJSON: fuel-log.json (" + FL.entries.length + " entries, active " + FL.store.activeList().length + ", " + FL.expenses.length + " exp, " + FL.reminders.length + " rem)");
}
function canAutoBackup(){
  return !!(window.AndroidFiles && typeof window.AndroidFiles.saveToDownloads === "function");
}
function writeToDownloads(name, content, mime){
  if(!canAutoBackup()) return false;
  try{ return window.AndroidFiles.saveToDownloads(name, mime, toBase64(content)) !== false; }
  catch(err){ return false; }
}
function autoBackup(force){
  try{
    if(!canAutoBackup()){
      if(force) FL.toast && FL.toast("Сохранение в Downloads недоступно — откройте приложение на телефоне");
      return false;
    }
    if(!force && FL.lsGet("fuel-log.autoBackup", "") !== "1") return false;
    var stamp = FL.dateStamp(new Date());
    if(!force && FL.lsGet("fuel-log.lastBackup", "") === stamp) return true;
    var okJson = writeToDownloads("fuel-log-" + stamp + ".json", backupPayload(), "application/json");
    if(okJson){
      FL.lsSet("fuel-log.lastBackup", stamp);
      FL.log && FL.log("I", "autoBackup: wrote fuel-log-" + stamp + ".json (" + FL.entries.length + " entries)");
      FL.toast && FL.toast("Копия сохранена в Downloads");
      return true;
    }
    if(force){
      FL.log && FL.log("W", "autoBackup: failed to write fuel-log-" + stamp + ".json");
      FL.toast && FL.toast("Не удалось сохранить копию");
    }
    return false;
  }catch(err){
    FL.log && FL.log("E", "autoBackup: " + (err && err.message ? err.message : err));
    return false;
  }
}
function reportRange(period){
  var now = new Date();
  if(period === "month") return {from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth() + 1, 1)};
  if(period === "year") return {from: new Date(now.getFullYear(), 0, 1), to: new Date(now.getFullYear() + 1, 0, 1)};
  return {from: new Date(2000, 0, 1), to: new Date(2100, 0, 1)};
}
function buildReportHtml(period){
  var r = reportRange(period);
  var inR = function(d){ var t = new Date(d).getTime(); return t >= r.from.getTime() && t < r.to.getTime(); };
  var list = FL.store.activeList().filter(function(e){ return inR(e.date); }).sort(function(a, b){ return FL.timeOf(a) - FL.timeOf(b); });
  var ex = FL.store.activeExpenses().filter(function(x){ return inR(x.date); }).sort(function(a, b){ return FL.timeOf(a) - FL.timeOf(b); });
  var fuelCost = 0, litres = 0, energy = 0, costed = 0, odoMin = null, odoMax = null;
  list.forEach(function(e){
    var v2 = e.vol2 || 0;
    if(e.cost !== null){ fuelCost += e.cost; costed++; }
    /* Литры и кВт·ч — раздельно: сумма разных единиц не «залито». */
    if(FL.isEnergy(e.fuel)) energy += e.vol; else litres += e.vol;
    if(v2 > 0){ if(FL.isEnergy(e.fuel2)) energy += v2; else litres += v2; }
    if(e.odo !== null){
      if(odoMin === null || e.odo < odoMin) odoMin = e.odo;
      if(odoMax === null || e.odo > odoMax) odoMax = e.odo;
    }
  });
  var other = 0;
  ex.forEach(function(x){ other += x.amount; });
  /* Расход в отчёте — по каждому виду отдельно: цепочки не смешиваются
     (2.0.23), а кВт·ч/100 нельзя складывать с л/100. */
  var byLabel = {}, mainLabel = null, mainVol = -1;
  list.forEach(function(e){ (byLabel[e.fuel] = byLabel[e.fuel] || []).push(e); });
  Object.keys(byLabel).forEach(function(k){
    var s = 0;
    byLabel[k].forEach(function(e){ s += e.vol; });
    if(s > mainVol){ mainVol = s; mainLabel = k; }
  });
  var consumption = Object.keys(byLabel).map(function(k){
    var f = FL.analyze.fuelConsumption ? FL.analyze.fuelConsumption(k, byLabel[k]) : null;
    return {label: k, avg: f ? f.avg : null};
  }).filter(function(x){ return x.avg !== null; });
  consumption.sort(function(a, b){
    return (b.label === mainLabel ? 1 : 0) - (a.label === mainLabel ? 1 : 0);
  });
  /* Пробег — суммой приростов, как на дашборде: odoMax − odoMin после замены
     приборки давал в PDF другое число, чем на экране. */
  var dist = (odoMin !== null && odoMax !== null && FL.analyze.totalDistance)
    ? FL.analyze.totalDistance(list) : null;
  var total = fuelCost + other;
  /* 2.2.1: суммы указаны не у всех заправок — ₽/км неполная, помечаем «≈». */
  var costPartial = costed < list.length;
  /* ₽/км — как на дашборде: только топливо на весь пробег (расходы в отчёте
     показаны отдельной строкой). */
  var perKm = (dist && dist > 0 && fuelCost > 0) ? fuelCost / dist : null;
  var periodLabel = period === "month" ? r.from.toLocaleDateString("ru-RU", {month: "long", year: "numeric"})
                  : period === "year" ? String(r.from.getFullYear())
                  : "всё время";
  var rows = list.map(function(e){
    var volume = e.vol + (e.vol2 || 0);
    var ppl = e.cost !== null && volume > 0 ? e.cost / volume : null;
    var volCell = FL.fmt(e.vol, 1) + " " + FL.esc(FL.fuelUnit(e.fuel)) +
      (e.vol2 > 0 ? " + " + FL.fmt(e.vol2, 1) + " " + FL.esc(FL.fuelUnit(e.fuel2)) : "");
    var fuel = FL.esc(e.fuel) + (e.vol2 > 0 ? " + " + FL.esc(e.fuel2) : "");
    return "<tr><td>" + FL.dateFull(e.date) + "</td><td>" + (e.odo === null ? "—" : FL.fmt(e.odo)) + "</td><td>" + volCell + "</td><td>" + fuel + "</td><td>" + (e.station ? FL.esc(e.station) : "—") + "</td><td>" + (e.full ? "полный" : "неполный") + "</td><td>" + (ppl === null ? "—" : (e.vol2 > 0 ? "≈" : "") + FL.fmt(ppl, 2)) + "</td><td>" + (e.cost === null ? "—" : FL.fmt(e.cost, 0)) + "</td></tr>";
  }).join("");
  var expRows = ex.map(function(x){
    return "<tr><td>" + FL.dateFull(x.date) + "</td><td>" + FL.esc(FL.store.expenseLabel(x.category)) + "</td><td>" + FL.esc(x.note || "") + "</td><td>" + FL.fmt(x.amount, 0) + "</td></tr>";
  }).join("");
  return "<!doctype html><html lang=\"ru\"><head><meta charset=\"utf-8\"><title>Отчёт Топливо</title><style>" +
    "body{font-family:Arial,Helvetica,sans-serif;color:#1c241d;margin:24px;font-size:12px}" +
    "h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 8px}" +
    ".muted{color:#6d776e}.kpis{display:flex;gap:12px;flex-wrap:wrap;margin:10px 0}" +
    ".kpi{border:1px solid #d7ddd7;border-radius:8px;padding:8px 12px;min-width:120px}" +
    ".kpi b{display:block;font-size:16px}" +
    ".kpi small{display:block;color:#6d776e;font-size:10px;margin-top:2px}" +
    "table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border-bottom:1px solid #d7ddd7;padding:4px 6px;text-align:left}th{background:#f2f4f2;font-size:11px}" +
    "</style></head><body>" +
    "<h1>Топливо — отчёт</h1>" +
    "<div class=\"muted\">" + FL.esc(FL.store.vehicleLabel(FL.vehicle)) + " · " + FL.esc(periodLabel) + " · сформирован " + FL.dateFull(FL.isoLocal(new Date())) + "</div>" +
    "<div class=\"kpis\">" +
    "<div class=\"kpi\">Пробег<b>" + (dist === null ? "—" : FL.fmt(dist) + " км") + "</b><small>по всем заправкам</small></div>" +
    "<div class=\"kpi\">Заправок<b>" + list.length + "</b><small>за период</small></div>" +
    "<div class=\"kpi\">Залито<b>" + (energy > 0 && !litres ? FL.fmt(energy, 1) + " кВт·ч"
      : FL.fmt(litres, 1) + " л" + (energy > 0 ? " + " + FL.fmt(energy, 1) + " кВт·ч" : "")) +
      "</b><small>по всем заправкам</small></div>" +
    "<div class=\"kpi\">Топливо<b>" + FL.fmt(fuelCost, 0) + " ₽</b><small>по всем заправкам</small></div>" +
    "<div class=\"kpi\">Прочие расходы<b>" + FL.fmt(other, 0) + " ₽</b></div>" +
    "<div class=\"kpi\">Всего<b>" + FL.fmt(total, 0) + " ₽</b></div>" +
    "<div class=\"kpi\">Расход<b>" + (consumption.length
        ? consumption.map(function(c){ return FL.fmt(c.avg, 2) + " " + FL.fuelPer100(c.label); }).join("<br>")
        : "—") + "</b><small>по полным отрезкам" +
      (consumption.length > 1 ? " · каждый вид отдельно" : "") + "</small></div>" +
    "<div class=\"kpi\">₽/км<b>" + (costPartial ? "≈" : "") + (perKm === null ? "—" : FL.fmt(perKm, 2)) + "</b><small>топливо на весь пробег</small></div>" +
    "</div>" +
    "<div class=\"muted\" style=\"margin-top:8px\">Расход — по отрезкам «полный бак → полный бак», у каждого вида своя единица. Пробег, объём, траты и цена единицы — по всем заправкам периода." +
    (FL.vehicle && FL.vehicle.fuel2 ? " Второе топливо (" + FL.esc(FL.vehicle.fuel2) + ") учитывается отдельно." : "") + "</div>" +
    "<h2>Заправки</h2>" +
    (list.length ? "<table><thead><tr><th>Дата</th><th>Пробег</th><th>Объём</th><th>Топливо</th><th>АЗС</th><th>Бак</th><th>Цена</th><th>Сумма</th></tr></thead><tbody>" + rows + "</tbody></table>" : "<div class=\"muted\">Нет заправок за период.</div>") +
    "<h2>Прочие расходы</h2>" +
    (ex.length ? "<table><thead><tr><th>Дата</th><th>Категория</th><th>Заметка</th><th>Сумма</th></tr></thead><tbody>" + expRows + "</tbody></table>" : "<div class=\"muted\">Нет расходов за период.</div>") +
    "</body></html>";
}
function printReport(){
  var period = (FL.el("reportPeriod") || {}).value || "month";
  var html = buildReportHtml(period);
  FL.log && FL.log("I", "printReport: period=" + period);
  if(window.AndroidFiles && typeof window.AndroidFiles.printHtml === "function"){
    try{ window.AndroidFiles.printHtml(toBase64(html)); return; }catch(err){}
  }
  var w = window.open("", "_blank");
  if(w){
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(function(){ try{ w.print(); }catch(e){} }, 300);
  }else{
    FL.toast && FL.toast("Откройте приложение на телефоне — печать недоступна в этом окне");
  }
}
function compareVersions(a, b){
  var pa = String(a).split(".").map(function(x){ return parseInt(x, 10) || 0; });
  var pb = String(b).split(".").map(function(x){ return parseInt(x, 10) || 0; });
  for(var i = 0; i < Math.max(pa.length, pb.length); i++){
    if((pa[i] || 0) > (pb[i] || 0)) return 1;
    if((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}
FL.report = {
  exportJSON: exportJSON,
  autoBackup: autoBackup,
  canAutoBackup: canAutoBackup,
  printReport: printReport,
  download: download,
  compareVersions: compareVersions
};