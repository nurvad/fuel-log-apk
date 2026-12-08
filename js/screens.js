/* screens.js — экраны расходов, напоминаний, гаража, настроек и правки записи */
"use strict";

window.FL = window.FL || {};

function fillExpenseCategories(){
  var sel = FL.el("expenseForm").elements.category;
  if(sel.options.length) return;
  sel.innerHTML = FL.EXPENSE_CATEGORIES.map(function(c){ return '<option value="' + c.id + '">' + FL.esc(c.label) + "</option>"; }).join("");
}
function renderExpensesScreen(){
  var list = FL.store.activeExpenses().slice().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
  var total = 0;
  list.forEach(function(x){ total += x.amount; });
  FL.el("expTotal").textContent = FL.fmt(total, 0) + " ₽";
  FL.el("expCount").textContent = String(list.length);
  FL.el("expEmpty").hidden = list.length > 0;
  FL.el("expTableBody").innerHTML = list.map(function(x){
    return "<tr>" +
      '<td class="num">' + FL.dateShort(x.date) + "</td>" +
      '<td><span class="badge" style="background:' + FL.store.expenseColor(x.category) + '22;color:' + FL.store.expenseColor(x.category) + '">' + FL.esc(FL.store.expenseLabel(x.category)) + "</span>" +
      (x.note ? ' <span class="fuel-meta">' + FL.esc(x.note) + "</span>" : "") + "</td>" +
      '<td class="ta-r num">' + FL.fmt(x.amount, 0) + " ₽</td>" +
      '<td class="row-actions">' +
        '<button class="icon-btn" type="button" data-exp-act="edit" data-exp-id="' + x.id + '" aria-label="Изменить расход">' + FL.ICON_EDIT + "</button>" +
        '<button class="icon-btn" type="button" data-exp-act="del" data-exp-id="' + x.id + '" aria-label="Удалить расход">' + FL.ICON_DEL + "</button>" +
      "</td></tr>";
  }).join("");
  var map = {};
  list.forEach(function(x){
    if(!map[x.category]) map[x.category] = {label:FL.store.expenseLabel(x.category), color:FL.store.expenseColor(x.category), amount:0, count:0};
    map[x.category].amount += x.amount;
    map[x.category].count++;
  });
  breakdownRows(FL.el("expBreakdown"), map, function(v){ return FL.fmt(v, 0) + " ₽"; });
}
function renderReminderBanner(){
  var a = FL.analyze.analyze();
  var hot = FL.store.activeReminders().filter(function(r){ return FL.analyze.reminderStatus(r, a).level > 0; });
  var host = FL.el("reminderBanner");
  if(!hot.length){ host.hidden = true; host.innerHTML = ""; return; }
  host.hidden = false;
  host.innerHTML = "<span><b>Сроки:</b> " + hot.map(function(r){
    return FL.esc(r.title) + " — " + FL.esc(FL.analyze.reminderStatus(r, a).text);
  }).join("; ") + '</span><button type="button" id="btnOpenReminders">Открыть</button>';
  var b = FL.el("btnOpenReminders");
  if(b) b.onclick = openReminders;
}
function renderRemindersScreen(){
  var a = FL.analyze.analyze();
  var list = FL.store.activeReminders().slice().sort(function(x, y){
    var sx = FL.analyze.reminderStatus(x, a).level, sy = FL.analyze.reminderStatus(y, a).level;
    if(sx !== sy) return sy - sx;
    var dx = FL.analyze.reminderDue(x).date, dy = FL.analyze.reminderDue(y).date;
    var tx = dx ? new Date(dx + "T09:00").getTime() : Infinity;
    var ty = dy ? new Date(dy + "T09:00").getTime() : Infinity;
    return tx - ty;
  });
  var host = FL.el("remindersList");
  if(!list.length){
    host.innerHTML = '<div class="breakdown-empty">Напоминаний пока нет — добавьте ТО, страховку или налог.</div>';
    return;
  }
  host.innerHTML = list.map(function(r){
    var s = FL.analyze.reminderStatus(r, a);
    var color = s.level === 2 ? "#c0392b" : s.level === 1 ? "#b4610f" : "#146c4a";
    return '<div class="fuel-row" style="grid-template-columns:1fr auto">' +
      '<span class="fuel-name">' + FL.esc(r.title) + ' <span class="fuel-meta">· ' + FL.esc(FL.REMINDER_BY_ID[r.type].label) + '</span><br><span class="fuel-meta">' + FL.esc(FL.analyze.reminderTarget(r) || "без срока") + (s.text ? ' · <b style="color:' + color + '">' + FL.esc(s.text) + "</b>" : "") + '</span></span>' +
      '<span class="row-actions">' +
        '<button class="ghost" type="button" data-rem-act="done" data-rem-id="' + r.id + '">Готово</button>' +
        '<button class="icon-btn" type="button" data-rem-act="edit" data-rem-id="' + r.id + '" aria-label="Изменить">' + FL.ICON_EDIT + '</button>' +
        '<button class="icon-btn" type="button" data-rem-act="del" data-rem-id="' + r.id + '" aria-label="Удалить">' + FL.ICON_DEL + '</button>' +
      '</span></div>';
  }).join("");
}
function openExpenses(){ FL.log && FL.log("I", "screen: expenses"); fillExpenseCategories(); renderExpensesScreen(); FL.el("expensesScreen").hidden = false; }
function closeExpenses(){ FL.el("expensesScreen").hidden = true; }
function openExpense(id){
  fillExpenseCategories();
  var form = FL.el("expenseForm");
  var x = null;
  if(id) FL.expenses.forEach(function(it){ if(it.id === id) x = it; });
  FL.el("expenseTitle").textContent = x ? "Изменить расход" : "Новый расход";
  form.dataset.editId = x ? x.id : "";
  form.elements.date.value = x ? x.date.slice(0, 10) : FL.isoLocal(new Date()).slice(0, 10);
  form.elements.category.value = x ? x.category : "to";
  form.elements.amount.value = x ? x.amount : "";
  form.elements.odo.value = x && x.odo !== null ? x.odo : "";
  form.elements.note.value = x ? x.note : "";
  var d = FL.el("expenseDialog");
  FL.openDialog(d);
}
function deleteExpense(id){
  var victim = null;
  FL.expenses.forEach(function(x){ if(x.id === id) victim = x; });
  FL.expenses = FL.expenses.filter(function(x){ return x.id !== id; });
  commit();
  FL.log && FL.log("I", "deleteExpense: id=" + id + (victim ? " amount=" + victim.amount + " cat=" + victim.category : "") + ", total=" + FL.expenses.length);
  renderExpensesScreen();
}
function openReminders(){ FL.log && FL.log("I", "screen: reminders"); fillReminderTypes(); renderRemindersScreen(); FL.el("remindersScreen").hidden = false; }
function closeReminders(){ FL.el("remindersScreen").hidden = true; }
function fillReminderTypes(){
  var sel = FL.el("reminderForm").elements.type;
  if(sel.options.length) return;
  sel.innerHTML = FL.REMINDER_TYPES.map(function(t){ return '<option value="' + t.id + '">' + FL.esc(t.label) + "</option>"; }).join("");
}
function openReminder(id){
  fillReminderTypes();
  var f = FL.el("reminderForm");
  var r = null;
  if(id) FL.reminders.forEach(function(it){ if(it.id === id) r = it; });
  FL.el("reminderTitle").textContent = r ? "Изменить напоминание" : "Новое напоминание";
  f.dataset.editId = r ? r.id : "";
  f.elements.title.value = r ? r.title : "";
  f.elements.type.value = r ? r.type : "to";
  f.elements.dueDate.value = r && r.dueDate ? r.dueDate.slice(0, 10) : "";
  f.elements.dueOdo.value = r && r.dueOdo !== null ? r.dueOdo : "";
  f.elements.everyKm.value = r && r.everyKm !== null ? r.everyKm : "";
  f.elements.everyMonths.value = r && r.everyMonths !== null ? r.everyMonths : "";
  f.elements.note.value = r ? r.note : "";
  var d = FL.el("reminderDialog");
  FL.openDialog(d);
}
function completeReminder(id){
  var a = FL.analyze.analyze();
  var today = FL.isoLocal(new Date()).slice(0, 10);
  var curOdo = a.odoMax;
  FL.reminders.forEach(function(r){
    if(r.id !== id) return;
    var byDate = r.everyMonths !== null && r.everyMonths > 0;
    var byOdo = r.everyKm !== null && r.everyKm > 0;
    if(byDate){
      r.lastDone = today;
      if(r.dueDate) r.dueDate = FL.analyze.addMonthsIso(today, r.everyMonths) || r.dueDate;
    }
    if(byOdo){
      if(curOdo !== null) r.lastOdo = curOdo;
      var base = curOdo !== null ? curOdo : r.dueOdo;
      if(base !== null) r.dueOdo = base + r.everyKm;
    }
    if(!byDate && !byOdo) r.doneDate = today;
  });
  commit();
  FL.log && FL.log("I", "completeReminder: id=" + id);
  renderRemindersScreen();
  FL.toast("Отмечено готовым");
}
function deleteReminder(id){
  var victim = null;
  FL.reminders.forEach(function(r){ if(r.id === id) victim = r; });
  FL.reminders = FL.reminders.filter(function(r){ return r.id !== id; });
  commit();
  FL.log && FL.log("I", "deleteReminder: id=" + id + (victim ? " title=" + victim.title : "") + ", total=" + FL.reminders.length);
  renderRemindersScreen();
}

function openGarage(){
  FL.log && FL.log("I", "screen: garage");
  renderGarage();
  var d = FL.el("garageDialog");
  FL.openDialog(d);
}
function closeGarage(){ FL.closeDialog(FL.el("garageDialog")); }
function renderGarage(){
  var host = FL.el("garageList");
  host.innerHTML = FL.vehicles.map(function(v){
    var on = v.id === FL.activeVehicleId;
    var cnt = FL.store.vehicleEntriesCount(v.id);
    return '<button type="button" class="garage-item ' + (on ? "on" : "") + '" data-veh="' + FL.esc(v.id) + '" aria-pressed="' + on + '">' +
      '<span class="gv-body"><span class="gv-name">' + FL.esc(v.name || "Без названия") + '</span>' +
      '<span class="gv-meta">' + FL.esc(v.model || "модель не указана") + " · бак " + FL.fmt((FL.num(v.tank) || 0) + (FL.num(v.extra) || 0), 0) + ' л</span></span>' +
      '<span class="gv-count">' + cnt + " " + FL.plural(cnt, "запись", "записи", "записей") + "</span>" +
      (on ? '<span class="gv-check">✓</span>' : "") +
      "</button>";
  }).join("");
  FL.el("garageDelete").disabled = FL.vehicles.length <= 1;
}
function setActiveVehicle(id){
  if(!FL.store.getVehicleById(id) || id === FL.activeVehicleId) return;
  FL.activeVehicleId = id;
  FL.store.syncVehicle();
  commit();
  FL.log && FL.log("I", "vehicle: switch -> " + id + " (" + FL.store.vehicleLabel(FL.vehicle) + ")");
  renderGarage();
  FL.toast("Авто: " + FL.store.vehicleLabel(FL.vehicle));
}
function openVehicle(id){
  FL.editingVehicleId = id && FL.store.getVehicleById(id) ? id : null;
  var v = FL.editingVehicleId ? FL.store.getVehicleById(FL.editingVehicleId) : {name:"", model:"", tank:60, extra:8};
  var f = FL.el("vehicleForm");
  FL.el("vehicleTitle").textContent = FL.editingVehicleId ? "Изменить авто" : "Новое авто";
  f.elements.name.value = v.name || "";
  f.elements.model.value = v.model || "";
  f.elements.tank.value = v.tank;
  f.elements.extra.value = v.extra;
  updateVehicleNote();
  var d = FL.el("vehicleDialog");
  FL.openDialog(d);
}
function updateVehicleNote(){
  var f = FL.el("vehicleForm");
  var tank = FL.num(f.elements.tank.value) || 0;
  var extra = FL.num(f.elements.extra.value) || 0;
  FL.el("vehicleNote").textContent = "Максимум под пробку: " + FL.fmt(tank + extra, 0) + " л";
}

function renderLogMeta(){
  var host = FL.el("logMeta");
  if(!host) return;
  if(!(window.AndroidFiles && typeof window.AndroidFiles.getLog === "function")){
    host.textContent = "";
    return;
  }
  var t = "";
  try{ t = window.AndroidFiles.getLog() || ""; }catch(err){}
  t = t.trim();
  if(!t){
    host.textContent = "пусто";
    return;
  }
  var lines = t.split(/\r?\n/).length;
  var bytes = t.length;
  try{ bytes = new Blob([t]).size; }catch(err){}
  var size = bytes < 1024 ? bytes + " Б" : FL.fmt(bytes / 1024, 1) + " КБ";
  host.textContent = lines + " " + FL.plural(lines, "строка", "строки", "строк") + " · " + size;
}

function openSettings(){
  FL.log && FL.log("I", "screen: settings");
  FL.el("appVersion").textContent = FL.APP_VERSION;
  renderLogMeta();
  initTheme();
  renderStyleSelect();
  FL.el("autoBackupToggle").checked = localStorage.getItem("fuel-log.autoBackup") !== "0";
  FL.el("btnBackupNow").disabled = !FL.report.canAutoBackup();
  FL.el("changelog").innerHTML = FL.CHANGELOG.map(function(g, i){
    var open = i === 0 ? " open" : "";
    return '<li class="changelog-group' + open + '" id="clg-' + i + '">' +
      '<button type="button" class="changelog-group-title" aria-expanded="' + (i === 0 ? "true" : "false") + '" onclick="FL.toggleChangelog(' + i + ')">' +
      '<span class="changelog-toggle">' + (i === 0 ? "−" : "+") + "</span>" +
      'Версия ' + FL.esc(g.version) +
      (g.date ? ' <span class="changelog-date">' + FL.esc(g.date) + "</span>" : "") +
      "</button>" +
      '<ul class="changelog-body">' + (g.items || []).map(function(x){ return "<li>" + FL.esc(x) + "</li>"; }).join("") + "</ul>" +
      "</li>";
  }).join("");
  FL.toggleChangelog = function(i){
    var g = FL.el("clg-" + i);
    if(!g) return;
    var open = g.classList.contains("open");
    var t = g.querySelector(".changelog-group-title");
    var s = g.querySelector(".changelog-toggle");
    if(open){
      g.classList.remove("open");
      if(s) s.textContent = "+";
      if(t) t.setAttribute("aria-expanded", "false");
    }else{
      g.classList.add("open");
      if(s) s.textContent = "−";
      if(t) t.setAttribute("aria-expanded", "true");
    }
  };
  FL.el("settingsScreen").hidden = false;
}
function renderStyleSelect(){
  var sel = FL.el("styleSelect");
  if(!sel) return;
  var cur = FL.styleMode || FL.DEFAULT_STYLE || "classic";
  sel.innerHTML = (FL.STYLES || []).map(function(s){
    return '<option value="' + s.id + '"' + (s.id === cur ? " selected" : "") + '>' +
      FL.esc(s.name) + ' — ' + FL.esc(s.desc) + '</option>';
  }).join("");
}
function closeSettings(){ FL.el("settingsScreen").hidden = true; }

/* ---- Поддержка автора: шторка с СБП и реквизитами ---- */
function donateBankText(b){
  return "Получатель: " + FL.DONATE.recipient + "\n" +
    "Счёт: " + b.account + "\n" +
    "БИК: " + b.bik + "\n" +
    "Корсчёт: " + b.corr + "\n" +
    "Банк: " + b.bank;
}
function renderDonate(){
  var host = FL.el("donateReqs");
  if(!host) return;
  var banks = (FL.DONATE && FL.DONATE.banks) || [];
  host.innerHTML = banks.map(function(b, i){
    return '<div class="donate-bank">' +
      '<button class="donate-bank-btn" type="button" aria-expanded="false">' +
        '<span class="dm">' + FL.esc(b.mark) + '</span>' +
        '<span class="nm">' + FL.esc(b.name) + '<small>Перевод по реквизитам</small></span>' +
        '<span class="chev">▼</span>' +
      '</button>' +
      '<div class="donate-req" hidden>' +
        '<dl>' +
          '<dt>Получатель</dt><dd>' + FL.esc(FL.DONATE.recipient) + '</dd>' +
          '<dt>Счёт</dt><dd>' + FL.esc(b.account) + '</dd>' +
          '<dt>БИК</dt><dd>' + FL.esc(b.bik) + '</dd>' +
          '<dt>Корсчёт</dt><dd>' + FL.esc(b.corr) + '</dd>' +
          '<dt>Банк</dt><dd>' + FL.esc(b.bank) + '</dd>' +
        '</dl>' +
        '<button class="donate-copy" type="button" data-copy="' + i + '">Скопировать реквизиты</button>' +
      '</div>' +
    '</div>';
  }).join("");
}
function openDonate(){
  renderDonate();
  FL.log && FL.log("I", "screen: donate");
  var d = FL.el("donateDialog");
  FL.openDialog(d);
  if(d && typeof d.focus === "function"){ try{ d.focus(); }catch(err){} }
}
function closeDonate(){ FL.closeDialog(FL.el("donateDialog")); }
function openDonateUrl(url){
  if(!url){ FL.toast("Ссылка на перевод не настроена"); return; }
  if(window.AndroidFiles && typeof window.AndroidFiles.openUrl === "function"){
    try{ window.AndroidFiles.openUrl(url); return; }catch(err){}
  }
  try{ window.open(url, "_blank"); }catch(err){}
}
function openDonateSbp(){ openDonateUrl(FL.DONATE && FL.DONATE.sbp); }
function openDonateSber(){ openDonateUrl(FL.DONATE && FL.DONATE.sbpSber); }
function openEdit(id){
  var e = null;
  FL.entries.forEach(function(x){ if(x.id === id) e = x; });
  if(!e) return;
  FL.editingId = id;
  var f = FL.el("editForm");
  f.elements.date.value = e.date.slice(0, 10);
  f.elements.odo.value = e.odo === null ? "" : e.odo;
  f.elements.vol.value = e.vol;
  f.elements.fuel.value = e.fuel;
  f.elements.cost.value = e.cost === null ? "" : e.cost;
  f.elements.full.checked = !!e.full;
  var dlg = FL.el("editDialog");
  FL.openDialog(dlg);
}
function deleteEntry(id){
  var victim = null;
  FL.entries.forEach(function(e){ if(e.id === id) victim = e; });
  FL.entries = FL.entries.filter(function(e){ return e.id !== id; });
  commit();
  FL.log && FL.log("I", "deleteEntry: id=" + id + (victim ? " vol=" + victim.vol + " fuel=" + victim.fuel + " odo=" + victim.odo : "") + ", total=" + FL.entries.length);
}
