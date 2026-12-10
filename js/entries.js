/* entries.js — операции с записями: сохранение, отмена, черновики, онбординг */
"use strict";

window.FL = window.FL || {};

function recentEntries(){
  return FL.store.activeList().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
}
function lastFuel(){
  var list = recentEntries();
  for(var i = 0; i < list.length; i++) if(!list[i].demo) return list[i].fuel;
  return list.length ? list[0].fuel : null;
}
function lastPpl(){
  var list = recentEntries();
  for(var i = 0; i < list.length; i++){
    var e = list[i];
    if(!e.demo && e.cost && e.vol) return Math.round((e.cost / e.vol) * 100) / 100;
  }
  return null;
}
function saveEntry(entry){
  if(!entry.vehicleId) entry.vehicleId = FL.vehicle.id || FL.DEFAULT_VEHICLE_ID;
  /* Нормализация на входе: мастер и голос собирают объект вручную, а второе
     топливо должно попасть в базу только вместе с объёмом и валидной меткой. */
  var normalized = FL.store.normalizeEntry(entry);
  if(!normalized){ FL.toast("Проверьте литры — запись не сохранена"); return; }
  entry = normalized;
  FL.entries.push(entry);
  FL.store.noteAdded(entry.id);
  commit();
  var a = FL.analyze.analyze();
  var row = null;
  for(var i = 0; i < a.rows.length; i++) if(a.rows[i].e.id === entry.id) row = a.rows[i];
  var parts = [FL.fmt(entry.vol, 1) + (entry.vol2 ? " + " + FL.fmt(entry.vol2, 1) : "") + " л " + entry.fuel + (entry.vol2 ? " + " + entry.fuel2 : "")];
  if(row && row.l100 !== null) parts.push(FL.fmt(row.l100, 2) + " л/100 км");
  FL.log && FL.log("I", "saveEntry: OK id=" + entry.id + " vol=" + entry.vol + (entry.vol2 ? " vol2=" + entry.vol2 : "") + " fuel=" + entry.fuel + " odo=" + entry.odo + ", total=" + FL.entries.length);
  FL.toast("Записано · " + parts.join(" · "));
  var cap1 = FL.analyze.maxTank(), cap2 = FL.analyze.maxTank2 ? FL.analyze.maxTank2() : 0;
  var tooMuch = entry.vol > cap1 + 0.5 || (entry.vol2 > 0 && cap2 > 0 && entry.vol2 > cap2 + 0.5);
  if(tooMuch){
    setTimeout(function(){ FL.toast("Объём больше бака — проверьте цифры"); }, 2900);
  }
}
function undoLast(){
  var scoped = FL.store.activeList();
  if(!scoped.length){ FL.toast("Записывать пока нечего"); return; }
  var victim = null;
  var addedId = FL.store.lastAdded();
  if(addedId){
    for(var i = 0; i < scoped.length; i++){
      if(scoped[i].id === addedId){ victim = scoped[i]; break; }
    }
  }
  if(!victim){
    var list = scoped.slice().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
    victim = list[0];
  }
  FL.entries = FL.entries.filter(function(e){ return e.id !== victim.id; });
  FL.store.clearLastAdded();
  commit();
  FL.log && FL.log("I", "undoLast: removed id=" + victim.id + " vol=" + victim.vol + " fuel=" + victim.fuel + ", total=" + FL.entries.length);
  FL.toast("Удалено: " + FL.dateShort(victim.date) + " · " + FL.fmt(victim.vol, 1) + " л " + victim.fuel);
}
function markOnboarded(){ FL.lsSet("fuel-log.onboarded", "1"); }
function dropDemo(){
  if(FL.store.dropDemo()) commit();
}
function maybeOnboard(){
  try{
    if(FL.lsGet("fuel-log.onboarded", "") === "1") return;
    var d = FL.el("onboardingDialog");
    FL.openDialog(d);
  }catch(err){
    FL.err("ONBOARD_FAILED", "maybeOnboard", err);
  }
}

