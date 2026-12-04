/* import.js — импорт JSON: разбор файла и защита от двойной обработки */
"use strict";

window.FL = window.FL || {};

function importTextFile(text){
  var raw = String(text || "").replace(/^\ufeff/, "").trim();
  if(!raw) throw new Error("empty");
  var data = JSON.parse(raw);
  var arr;
  if(Array.isArray(data)){
    arr = data;
    data = {entries: arr, expenses: [], reminders: []};
  }else if(Array.isArray(data.entries)){
    arr = data.entries;
    if(!Array.isArray(data.expenses)) data.expenses = [];
    if(!Array.isArray(data.reminders)) data.reminders = [];
  }else{
    throw new Error("bad format");
  }
  if(Array.isArray(data.vehicles) && data.vehicles.length){
    data.vehicles.forEach(function(rawV){
      var v = FL.store.normalizeVehicle(rawV);
      if(!FL.store.getVehicleById(v.id)) FL.vehicles.push(v);
    });
    if(typeof data.activeVehicleId === "string" && FL.store.getVehicleById(data.activeVehicleId)) FL.activeVehicleId = data.activeVehicleId;
    FL.store.syncVehicle();
  }
  var addedEntries = 0, addedExpenses = 0, addedReminders = 0, skipped = 0;
  data.expenses.forEach(function(rawX){
    var x = FL.store.normalizeExpense(rawX);
    if(!x){ skipped++; return; }
    if(!FL.store.getVehicleById(x.vehicleId)) x.vehicleId = FL.activeVehicleId;
    var dupX = FL.expenses.some(function(y){
      return y.vehicleId === x.vehicleId && y.amount === x.amount && y.date === x.date && y.category === x.category;
    });
    if(dupX){ skipped++; return; }
    FL.expenses.push(x);
    addedExpenses++;
  });
  arr.forEach(function(rawE){
    var e = FL.store.normalizeEntry(rawE);
    if(!e){ skipped++; return; }
    if(!FL.store.getVehicleById(e.vehicleId)) e.vehicleId = FL.activeVehicleId;
    var dup = FL.entries.some(function(x){
      return x.vehicleId === e.vehicleId && x.vol === e.vol && x.date === e.date && x.odo === e.odo;
    });
    if(dup){ skipped++; return; }
    delete e.demo;
    FL.entries.push(e);
    addedEntries++;
  });
  data.reminders.forEach(function(rawR){
    var r = FL.store.normalizeReminder(rawR);
    if(!r){ skipped++; return; }
    if(!FL.store.getVehicleById(r.vehicleId)) r.vehicleId = FL.activeVehicleId;
    var dupR = FL.reminders.some(function(z){
      return z.vehicleId === r.vehicleId && z.title === r.title && z.dueDate === r.dueDate;
    });
    if(dupR){ skipped++; return; }
    FL.reminders.push(r);
    addedReminders++;
  });
  commit();
  renderGarage();
  var total = addedEntries + addedExpenses + addedReminders;
  var msg = "Импорт: добавлено " + total;
  if(total > 0){
    var parts = [];
    if(addedEntries) parts.push("заправок " + addedEntries);
    if(addedExpenses) parts.push("расходов " + addedExpenses);
    if(addedReminders) parts.push("напоминаний " + addedReminders);
    msg += " (" + parts.join(", ") + ")";
  }
  if(skipped) msg += ", уже было " + skipped;
  FL.toast(msg);
  FL.log && FL.log("I", "import: entries+" + addedEntries + " expenses+" + addedExpenses + " reminders+" + addedReminders + " skipped=" + skipped);
  markOnboarded();
  try{ FL.closeDialog(FL.el("onboardingDialog")); }catch(err){}
}
