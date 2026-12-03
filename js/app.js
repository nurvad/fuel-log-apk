/* app.js — рендер панелей, мастер ввода, настройки, обновления, обработчики событий */
"use strict";

window.FL = window.FL || {};

/* ---- переиспользуемый рендер «разбивки» (стоимость владения / топливо / расходы) ---- */
function breakdownRows(host, groups, totalFmt){
  var keys = Object.keys(groups).sort(function(a, b){ return groups[b].amount - groups[a].amount; });
  if(!keys.length){
    host.innerHTML = '<div class="breakdown-empty">Нет данных.</div>';
    return;
  }
  var total = 0;
  keys.forEach(function(k){ total += groups[k].amount; });
  host.innerHTML = keys.map(function(k){
    var d = groups[k];
    var share = total > 0 ? d.amount / total * 100 : 0;
    return '<div class="fuel-row">' +
      '<span class="swatch" style="background:' + d.color + '"></span>' +
      '<span class="fuel-name">' + FL.esc(d.label) + ' <span class="fuel-meta">· ' + d.count + " " + FL.plural(d.count, "запись", "записи", "записей") + '</span></span>' +
      '<span class="fuel-share">' + FL.fmt(share, 0) + "%</span>" +
      '<div class="track"><i style="width:' + Math.max(2, share).toFixed(1) + "%;background:" + d.color + '"></i></div>' +
      '<span class="fuel-meta">' + (totalFmt ? totalFmt(d.amount) : FL.fmt(d.amount, 0) + " ₽") + "</span>" +
      "</div>";
  }).join("");
}

FL.toast = function(text){
  var host = FL.el("toast");
  if(!host){ return; }
  host.textContent = text;
  host.classList.add("show");
  clearTimeout(FL.toast.timer);
  FL.toast.timer = setTimeout(function(){ host.classList.remove("show"); }, 2800);
};

function copyLegacy(text){
  var ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  var ok = false;
  try{ ok = document.execCommand("copy"); }catch(err){}
  document.body.removeChild(ta);
  FL.toast(ok ? "Лог скопирован" : "Не удалось скопировать — выделите текст вручную");
}
function shareText(title, text){
  if(window.AndroidFiles && typeof window.AndroidFiles.shareText === "function"){
    try{ window.AndroidFiles.shareText(title, text); return; }catch(err){}
  }
  if(navigator.share){
    navigator.share({title: title, text: text}).catch(function(){ });
    return;
  }
  copyLegacy(text);
  FL.toast("Системный обмен недоступен — лог скопирован");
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
    return (x.dueDate || "9999") < (y.dueDate || "9999") ? -1 : 1;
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
function openExpenses(){ fillExpenseCategories(); renderExpensesScreen(); FL.el("expensesScreen").hidden = false; }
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
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
}
function deleteExpense(id){
  FL.expenses = FL.expenses.filter(function(x){ return x.id !== id; });
  commit();
  renderExpensesScreen();
}
function openReminders(){ fillReminderTypes(); renderRemindersScreen(); FL.el("remindersScreen").hidden = false; }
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
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
}
function completeReminder(id){
  var a = FL.analyze.analyze();
  var today = FL.isoLocal(new Date()).slice(0, 10);
  FL.reminders.forEach(function(r){
    if(r.id !== id) return;
    if(r.everyMonths !== null && r.everyMonths > 0 && r.dueDate){
      var d = new Date(r.dueDate + "T09:00");
      d.setMonth(d.getMonth() + r.everyMonths);
      r.dueDate = d.getFullYear() + "-" + FL.pad2(d.getMonth() + 1) + "-" + FL.pad2(d.getDate());
    }
    if(r.everyKm !== null && r.everyKm > 0 && r.dueOdo !== null){
      r.dueOdo = (a.odoMax !== null ? Math.max(a.odoMax, r.dueOdo) : r.dueOdo) + r.everyKm;
    }
    if(!(r.everyMonths > 0) && !(r.everyKm > 0)) r.doneDate = today;
  });
  commit();
  renderRemindersScreen();
  FL.toast("Отмечено готовым");
}
function deleteReminder(id){
  FL.reminders = FL.reminders.filter(function(r){ return r.id !== id; });
  commit();
  renderRemindersScreen();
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
  FL.log && FL.log("I", "commit: saving " + FL.entries.length + " entries, vehicle=" + FL.vehicle.id);
  FL.store.saveState();
  renderAll();
  FL.report.autoBackup();
}
function openGarage(){
  renderGarage();
  var d = FL.el("garageDialog");
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
}
function closeGarage(){
  var d = FL.el("garageDialog");
  if(d.close) d.close(); else d.removeAttribute("open");
}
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
  FL.store.saveState();
  renderAll();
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
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
}
function updateVehicleNote(){
  var f = FL.el("vehicleForm");
  var tank = FL.num(f.elements.tank.value) || 0;
  var extra = FL.num(f.elements.extra.value) || 0;
  FL.el("vehicleNote").textContent = "Максимум под пробку: " + FL.fmt(tank + extra, 0) + " л";
}
function applyTheme(mode){
  var root = document.documentElement;
  if(mode === "dark" || mode === "light"){
    root.setAttribute("data-theme", mode);
  }else{
    root.removeAttribute("data-theme");
  }
  try{ localStorage.setItem("fuel-log.theme", mode); }catch(err){}
  var sel = FL.el("themeSelect");
  if(sel) sel.value = mode;
}
function initTheme(){
  var saved = null;
  try{ saved = localStorage.getItem("fuel-log.theme"); }catch(err){}
  applyTheme(saved === "dark" || saved === "light" ? saved : "auto");
}
function openSettings(){
  FL.el("appVersion").textContent = FL.APP_VERSION;
  initTheme();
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
  var rootBody = FL.el("changelogRootBody");
  FL.el("settingsScreen").hidden = false;
}
function closeSettings(){ FL.el("settingsScreen").hidden = true; }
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
  if(dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
}
function deleteEntry(id){
  FL.entries = FL.entries.filter(function(e){ return e.id !== id; });
  commit();
}
function lastFuel(){
  var list = FL.store.activeList().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
  for(var i = 0; i < list.length; i++) if(!list[i].demo) return list[i].fuel;
  return list.length ? list[0].fuel : null;
}
function lastPpl(){
  var list = FL.store.activeList().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
  for(var i = 0; i < list.length; i++){
    var e = list[i];
    if(!e.demo && e.cost && e.vol) return Math.round((e.cost / e.vol) * 100) / 100;
  }
  return null;
}
function saveEntry(entry){
  if(!entry.vehicleId) entry.vehicleId = FL.vehicle.id || FL.DEFAULT_VEHICLE_ID;
  FL.entries.push(entry);
  commit();
  var a = FL.analyze.analyze();
  var row = null;
  for(var i = 0; i < a.rows.length; i++) if(a.rows[i].e.id === entry.id) row = a.rows[i];
  var parts = [FL.fmt(entry.vol, 1) + " л " + entry.fuel];
  if(row && row.l100 !== null) parts.push(FL.fmt(row.l100, 2) + " л/100 км");
  FL.log && FL.log("I", "saveEntry: OK id=" + entry.id + " vol=" + entry.vol + " fuel=" + entry.fuel + " odo=" + entry.odo + ", total=" + FL.entries.length);
  FL.toast("Записано · " + parts.join(" · "));
  if(entry.vol > FL.analyze.maxTank() + 0.5){
    setTimeout(function(){ FL.toast("Объём больше бака (" + FL.fmt(FL.analyze.maxTank(), 0) + " л) — проверьте цифры"); }, 2900);
  }
}
function undoLast(){
  var scoped = FL.store.activeList();
  if(!scoped.length){ FL.toast("Записывать пока нечего"); return; }
  var list = scoped.slice().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
  var victim = list[0];
  FL.entries = FL.entries.filter(function(e){ return e.id !== victim.id; });
  commit();
  FL.toast("Удалено: " + FL.dateShort(victim.date) + " · " + FL.fmt(victim.vol, 1) + " л " + victim.fuel);
}
function markOnboarded(){ try{ localStorage.setItem("fuel-log.onboarded", "1"); }catch(err){} }
function dropDemo(){
  var before = FL.entries.length;
  FL.entries = FL.entries.filter(function(e){ return !e.demo; });
  if(FL.entries.length !== before){ commit(); }
}
function maybeOnboard(){
  try{
    if(localStorage.getItem("fuel-log.onboarded") === "1") return;
    var d = FL.el("onboardingDialog");
    if(d.showModal) d.showModal(); else d.setAttribute("open", "");
  }catch(err){}
}
function authHeaders(){
  var h = {cache: "no-store"};
  if(FL.UPDATE_TOKEN) h.Authorization = "Bearer " + FL.UPDATE_TOKEN;
  return h;
}
function checkUpdate(){
  var btn = FL.el("btnUpdate");
  if(btn) btn.disabled = true;
  var done = function(msg){ if(btn) btn.disabled = false; FL.toast(msg); };
  if(!window.fetch && !(window.AndroidFiles && typeof window.AndroidFiles.fetchText === "function")){ done("Проверка обновлений недоступна"); return; }

  var finish = function(txt){
    try{
      var lines = String(txt || "").trim().split(/\r?\n/).map(function(s){ return s.trim(); }).filter(Boolean);
      var latest = lines[0] || "";
      var apkUrl = lines[1] || "";
      if(!latest){ done("В файле обновления нет версии"); return; }
      if(FL.report.compareVersions(latest, FL.APP_VERSION) <= 0){ FL.log && FL.log("I", "checkUpdate: already latest (" + latest + ")"); done("У вас последняя версия " + FL.APP_VERSION); return; }
      FL.el("updateText").textContent = "Доступна версия " + latest + " (у вас " + FL.APP_VERSION + ").";
      FL.el("updateInstall").dataset.url = apkUrl;
      var d = FL.el("updateDialog");
      if(d.showModal) d.showModal(); else d.setAttribute("open", "");
      if(btn) btn.disabled = false;
      FL.log && FL.log("I", "checkUpdate: found " + latest + " at " + apkUrl);
    }catch(e){
      FL.log && FL.log("E", "checkUpdate-finish: " + e);
      done("Не удалось проверить обновление");
    }
  };

  if(window.AndroidFiles && typeof window.AndroidFiles.fetchText === "function"){
    try{
      window.__fuLogCheck = function(text, err){
        FL.log && FL.log("I", "checkUpdate: native callback err=" + err + " textLen=" + (text ? text.length : 0));
        if(err || text === null){ FL.log && FL.log("E", "checkUpdate: native error '" + err + "'"); done("Не удалось проверить обновление"); return; }
        finish(text);
      };
      window.AndroidFiles.fetchText("__fuLogCheck", FL.UPDATE_INFO_URL, FL.UPDATE_TOKEN || "");
      return;
    }catch(e){ FL.log && FL.log("E", "checkUpdate-native-exc: " + e); }
  }

  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 8000);
  var opts = authHeaders();
  if(ctrl) opts.signal = ctrl.signal;
  fetch(FL.UPDATE_INFO_URL + "?t=" + Date.now(), opts)
    .then(function(r){ if(!r.ok) throw new Error("http " + r.status); return r.text(); })
    .then(function(txt){ clearTimeout(timer); finish(txt); })
    .catch(function(err){ clearTimeout(timer); FL.log && FL.log("E", "checkUpdate-js-fetch: " + err); done("Не удалось проверить обновление"); });
}
function installUpdate(){
  var url = FL.el("updateInstall").dataset.url;
  if(!url){ FL.log && FL.log("W", "installUpdate: no apk url"); FL.toast("Ссылка на APK не найдена"); return; }
  FL.log && FL.log("I", "installUpdate: requesting download of " + url);
  if(window.AndroidFiles && typeof window.AndroidFiles.downloadAndInstall === "function"){
    try{
      window.AndroidFiles.downloadAndInstall(url, "app-release.apk", FL.UPDATE_TOKEN || "");
      FL.el("updateDialog").close();
      FL.toast("Скачиваю обновление…");
      return;
    }catch(err){ FL.log && FL.log("E", "installUpdate native exc: " + err); }
  }
  try{ window.open(url, "_blank"); }catch(err){ FL.toast("Откройте ссылку на телефоне"); }
}
function readPhoto(file, cb){
  if(!file || !/^image\//.test(file.type)){ FL.toast("Нужен файл изображения"); return; }
  var reader = new FileReader();
  reader.onload = function(){
    var img = new Image();
    img.onload = function(){
      var max = 1000, w = img.width, h = img.height;
      if(w > h && w > max){ h = Math.round(h * max / w); w = max; }
      else if(h >= w && h > max){ w = Math.round(w * max / h); h = max; }
      try{
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        cb(c.toDataURL("image/jpeg", 0.65));
      }catch(err){ FL.toast("Не удалось обработать фото"); }
    };
    img.onerror = function(){ FL.toast("Не удалось открыть фото"); };
    img.src = reader.result;
  };
  reader.onerror = function(){ FL.toast("Не удалось прочитать файл"); };
  reader.readAsDataURL(file);
}
function openPhoto(src){
  var img = FL.el("photoImage");
  if(!img || !src) return;
  img.src = src;
  var d = FL.el("photoDialog");
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
}
function helpContent(){
  return '<div class="wiz-body" style="justify-content:flex-start">' +
    '<div class="wiz-v">Как вносить заправку</div>' +
    '<div style="font-size:13.5px;color:var(--ink-2);line-height:1.5">' +
    'Нажмите <b>«+»</b> — откроется пошаговый ввод: пробег, литры, топливо, цена за литр, полный бак или нет. Сумма считается сама.' +
    '<br><br>Удерживайте <b>«+»</b> и говорите одной фразой: «пробег сорок тысяч пятьсот пятнадцать, сорок один литр девяносто пятого, полный, семьдесят восемь рублей». Числа можно словами.' +
    '<br><br>Если что-то не распозналось, откроется тот же пошаговый ввод с подставленными значениями — поправьте и сохраните.' +
    '</div></div>';
}

/* ---- Мастер ввода ---- */
var wiz = {step: 0, data: {odo: null, vol: null, fuel: "АИ-95", ppl: null, full: true, photo: null}};
function openWizard(prefill){
  wiz.data = {odo: null, vol: null, fuel: lastFuel() || "АИ-95", ppl: null, full: true, photo: null};
  if(prefill){
    for(var k in prefill){ if(prefill[k] !== null && prefill[k] !== undefined) wiz.data[k] = prefill[k]; }
  }
  if(FL.FUEL_LIST.indexOf(wiz.data.fuel) < 0 && wiz.data.fuel !== "ДТ" && wiz.data.fuel !== "Газ"){
    wiz.data.fuel = "АИ-95";
  }
  wiz.step = 0;
  FL.el("sheetWrap").hidden = false;
  renderWizard();
}
function closeWizard(){ FL.el("sheetWrap").hidden = true; }
function renderWizard(){
  var d = wiz.data, s = wiz.step, html = "";
  var dots = "";
  for(var i = 0; i < 5; i++) dots += '<i class="' + (i <= s ? "on" : "") + '"></i>';
  FL.el("wizDots").innerHTML = dots;

  if(s === 0){
    var lastOdo = FL.analyze.maxOdoValue();
    var odoVal = d.odo !== null ? d.odo : "";
    html = '<div class="wiz-q">Пробег сейчас</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="numeric" step="1" value="' + odoVal + '"><span class="unit">км</span></label>' +
      (lastOdo !== null ? '<div class="wiz-hint">в прошлый раз: ' + FL.fmt(lastOdo) + ' км — поправьте, если больше</div>' : "");
  }else if(s === 1){
    html = '<div class="wiz-q">Сколько залито</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="decimal" step="0.01" value="' + (d.vol !== null ? d.vol : "") + '"><span class="unit">л</span></label>';
  }else if(s === 2){
    html = '<div class="wiz-q">Топливо</div><div class="fuel-grid">' + FL.FUEL_LIST.map(function(f){
      return '<button type="button" class="fuel-opt ' + (d.fuel === f ? "on" : "") + '" data-fuel="' + f + '">' + f + "</button>";
    }).join("") + "</div>";
  }else if(s === 3){
    var sum = (d.ppl !== null && d.vol) ? d.ppl * d.vol : null;
    var pplPrefill = d.ppl !== null ? d.ppl : "";
    html = '<div class="wiz-q">Цена за литр</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="decimal" step="0.01" value="' + (pplPrefill !== null ? pplPrefill : "") + '"><span class="unit">₽/л</span></label>' +
      (sum ? '<div class="wiz-hint">сумма ≈ ' + FL.fmt(Math.round(sum)) + " ₽</div>" : "");
  }else{
    html = '<div class="wiz-q">Бак</div><div class="two-big">' +
      '<button type="button" class="' + (d.full ? "on" : "") + '" data-full="1">Полный</button>' +
      '<button type="button" class="' + (!d.full ? "on" : "") + '" data-full="0">Неполный</button></div>' +
      '<label class="ghost wide" style="justify-content:center;cursor:pointer;display:flex">' +
        (d.photo ? "Фото чека прикреплено" : "Прикрепить фото чека") +
        '<input type="file" id="wizPhoto" accept="image/*" hidden></label>' +
      (d.photo ? '<img class="photo-view" style="max-height:150px" src="' + d.photo + '" alt="Фото чека">' : "");
  }
  FL.el("wizBody").innerHTML = html;
  var photoInput = FL.el("wizPhoto");
  if(photoInput){
    photoInput.onchange = function(ev){
      var file = ev.target.files && ev.target.files[0];
      if(!file) return;
      readPhoto(file, function(dataUrl){ wiz.data.photo = dataUrl; renderWizard(); });
    };
  }
  FL.el("wizBack").style.visibility = s === 0 ? "hidden" : "visible";
  FL.el("wizNext").textContent = s === 4 ? "Сохранить" : "Далее";
  var inp = FL.el("wizInput");
  if(inp){ setTimeout(function(){ inp.focus(); if(s === 0){ try{ inp.select(); }catch(err){} } }, 80); }
}
function wizNext(){
  var d = wiz.data, s = wiz.step;
  if(s === 0){
    var v = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(v) || v <= 0){ FL.log && FL.log("W", "wizard: step0 invalid odo '" + ((FL.el("wizInput") || {}).value) + "'"); FL.toast("Введите пробег"); return; }
    if(FL.analyze.maxOdoValue() !== null && v < FL.analyze.maxOdoValue()){ FL.log && FL.log("W", "wizard: odo " + v + " < last " + FL.analyze.maxOdoValue()); FL.toast("Пробег меньше прошлого (" + FL.fmt(FL.analyze.maxOdoValue()) + " км)"); return; }
    var jump = FL.analyze.maxOdoValue() !== null ? v - FL.analyze.maxOdoValue() : 0;
    if(jump > 3000 && !wiz.odoOk){
      wiz.odoOk = true;
      FL.log && FL.log("W", "wizard: big odo jump " + jump + " km, needs confirm");
      FL.toast("С прошлой заправки " + FL.fmt(jump) + " км — нажмите «Далее» ещё раз, если так и есть");
      return;
    }
    wiz.odoOk = false;
    d.odo = v;
    FL.log && FL.log("I", "wizard: step0 odo=" + v);
  }else if(s === 1){
    var vol = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(vol) || vol <= 0){ FL.log && FL.log("W", "wizard: step1 invalid vol"); FL.toast("Введите литры"); return; }
    d.vol = vol;
    FL.log && FL.log("I", "wizard: step1 vol=" + vol);
  }else if(s === 3){
    var ppl = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(ppl) || ppl <= 0){ FL.log && FL.log("W", "wizard: step3 invalid ppl"); FL.toast("Введите цену за литр"); return; }
    d.ppl = ppl;
    FL.log && FL.log("I", "wizard: step3 ppl=" + ppl);
  }
  if(s < 4){ wiz.step++; renderWizard(); return; }
  FL.saveEntry && FL.saveEntry({
    id: FL.uid(),
    date: FL.isoLocal(new Date()),
    odo: d.odo,
    vol: d.vol,
    fuel: d.fuel,
    full: d.full,
    cost: Math.round(d.ppl * d.vol * 100) / 100,
    photo: FL.store.sanitizePhoto(d.photo)
  });
  FL.log && FL.log("I", "wizard: SAVED odo=" + d.odo + " vol=" + d.vol + " fuel=" + d.fuel + " full=" + d.full + " ppl=" + d.ppl);
  closeWizard();
}

/* ---- Обработчики событий ---- */
function bindEvents(){
  var fab = FL.el("fab"), fabTimer = null, pressing = false, recording = false;
  fab.addEventListener("pointerdown", function(e){
    e.preventDefault();
    pressing = true;
    fabTimer = setTimeout(function(){
      if(!pressing) return;
      recording = true;
      FL.voice.startVoice();
    }, 520);
  });
  function release(){
    pressing = false;
    clearTimeout(fabTimer);
    if(recording){ recording = false; FL.voice.stopVoice(); return; }
    openWizard(null);
  }
  fab.addEventListener("pointerup", release);
  fab.addEventListener("pointercancel", function(){
    pressing = false; clearTimeout(fabTimer);
    if(recording){ recording = false; FL.voice.stopVoice(); }
  });
  fab.addEventListener("contextmenu", function(e){ e.preventDefault(); });

  FL.el("sheetClose").addEventListener("click", closeWizard);
  FL.el("wizBack").addEventListener("click", function(){
    if(wiz.step > 0){ wiz.step--; renderWizard(); }
  });
  FL.el("wizNext").addEventListener("click", wizNext);
  FL.el("wizBody").addEventListener("click", function(ev){
    var f = ev.target.closest("[data-fuel]");
    if(f){ wiz.data.fuel = f.dataset.fuel; renderWizard(); return; }
    var b = ev.target.closest("[data-full]");
    if(b){ wiz.data.full = b.dataset.full === "1"; renderWizard(); }
  });
  FL.el("wizBody").addEventListener("keydown", function(ev){
    if(ev.key === "Enter"){ ev.preventDefault(); wizNext(); }
  });
  FL.el("sheetWrap").addEventListener("click", function(ev){
    if(ev.target === FL.el("sheetWrap")) closeWizard();
  });

  FL.el("btnSettings").addEventListener("click", openSettings);
  FL.el("settingsBack").addEventListener("click", closeSettings);
  FL.el("themeSelect").addEventListener("change", function(ev){ applyTheme(ev.target.value); });
  FL.el("changelogRootBtn").addEventListener("click", function(){
    var rootBody = FL.el("changelogRootBody");
    var rootBtn = FL.el("changelogRootBtn");
    if(!rootBody || !rootBtn) return;
    var open = rootBody.classList.contains("open");
    var s = rootBtn.querySelector(".changelog-toggle");
    if(open){
      rootBody.classList.remove("open");
      rootBtn.setAttribute("aria-expanded", "false");
      if(s) s.textContent = "+";
    }else{
      rootBody.classList.add("open");
      rootBtn.setAttribute("aria-expanded", "true");
      if(s) s.textContent = "−";
    }
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener && window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function(ev){
    var saved = null; try{ saved = localStorage.getItem("fuel-log.theme"); }catch(err){}
    if(saved !== "dark" && saved !== "light") applyTheme("auto");
  });
  FL.el("btnUpdate").addEventListener("click", checkUpdate);
  FL.el("updateCancel").addEventListener("click", function(){ FL.el("updateDialog").close(); });
  FL.el("updateInstall").addEventListener("click", installUpdate);
  FL.el("btnHelp").addEventListener("click", function(){
    FL.el("sheetTitle").textContent = "Как писать";
    FL.el("wizDots").innerHTML = "";
    FL.el("wizBody").innerHTML = helpContent();
    FL.el("wizBack").style.visibility = "hidden";
    FL.el("wizNext").textContent = "Понятно";
    FL.el("sheetWrap").hidden = false;
    var btn = FL.el("wizNext");
    btn.onclick = function(){ closeWizard(); btn.onclick = null; FL.el("wizNext").addEventListener("click", wizNext); };
  });

  document.querySelectorAll(".seg button").forEach(function(b){
    b.addEventListener("click", function(){
      FL.chartMode = b.dataset.mode;
      document.querySelectorAll(".seg button").forEach(function(x){
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      });
      renderMainChart(FL.analyze.analyze());
    });
  });

  FL.el("tableBody").addEventListener("click", function(ev){
    var thumb = ev.target.closest("img[data-photo]");
    if(thumb){
      var rec = null;
      FL.entries.forEach(function(x){ if(x.id === thumb.dataset.photo) rec = x; });
      if(rec && rec.photo) openPhoto(rec.photo);
      return;
    }
    var btn = ev.target.closest("button[data-act]");
    if(!btn) return;
    var id = btn.dataset.id;
    if(btn.dataset.act === "edit"){ openEdit(id); return; }
    var victim = null;
    FL.entries.forEach(function(x){ if(x.id === id) victim = x; });
    if(!victim) return;
    if(confirm("Удалить запись от " + FL.dateFull(victim.date) + " («" + FL.fmt(victim.vol, 1) + " л " + victim.fuel + "»)? Действие необратимо.")) deleteEntry(id);
  });

  FL.el("editCancel").addEventListener("click", function(){ FL.el("editDialog").close(); });
  FL.el("photoClose").addEventListener("click", function(){ FL.el("photoDialog").close(); });
  FL.el("voiceAnswerClose").addEventListener("click", function(){ FL.el("voiceAnswerDialog").close(); });
  FL.el("btnVehicle").addEventListener("click", openGarage);
  FL.el("btnExpenses").addEventListener("click", openExpenses);
  FL.el("expensesBack").addEventListener("click", closeExpenses);
  FL.el("expAdd").addEventListener("click", function(){ openExpense(null); });
  FL.el("btnAddExpense").addEventListener("click", function(){ openExpense(null); });
  FL.el("expenseCancel").addEventListener("click", function(){ FL.el("expenseDialog").close(); });
  FL.el("expenseForm").addEventListener("submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var amount = FL.num(f.elements.amount.value);
    if(amount === null || amount <= 0){ FL.toast("Введите сумму"); return; }
    var d = f.elements.date.value || FL.isoLocal(new Date()).slice(0, 10);
    var payload = {
      vehicleId: FL.activeVehicleId,
      date: d + "T09:00",
      category: FL.EXPENSE_BY_ID[f.elements.category.value] ? f.elements.category.value : "other",
      amount: amount,
      odo: FL.num(f.elements.odo.value),
      note: (f.elements.note.value || "").trim().slice(0, 200)
    };
    var editId = f.dataset.editId;
    if(editId){
      FL.expenses.forEach(function(x){ if(x.id === editId){ for(var k in payload) x[k] = payload[k]; } });
    }else{
      payload.id = FL.uid();
      FL.expenses.push(payload);
    }
    f.dataset.editId = "";
    commit();
    renderExpensesScreen();
    FL.el("expenseDialog").close();
    FL.toast("Расход сохранён");
  });
  FL.el("expTableBody").addEventListener("click", function(ev){
    var btn = ev.target.closest("button[data-exp-act]");
    if(!btn) return;
    var id = btn.dataset.expId;
    if(btn.dataset.expAct === "edit"){ openExpense(id); return; }
    if(btn.dataset.expAct === "del" && confirm("Удалить расход?")){ deleteExpense(id); }
  });
  FL.el("btnReminders").addEventListener("click", openReminders);
  FL.el("remindersBack").addEventListener("click", closeReminders);
  FL.el("reminderAdd").addEventListener("click", function(){ openReminder(null); });
  FL.el("reminderCancel").addEventListener("click", function(){ FL.el("reminderDialog").close(); });
  FL.el("reminderForm").addEventListener("submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var title = (f.elements.title.value || "").trim();
    if(!title){ FL.toast("Введите название"); return; }
    var payload = {
      vehicleId: FL.activeVehicleId,
      type: FL.REMINDER_BY_ID[f.elements.type.value] ? f.elements.type.value : "other",
      title: title.slice(0, 80),
      dueDate: f.elements.dueDate.value || "",
      dueOdo: FL.num(f.elements.dueOdo.value),
      everyKm: FL.num(f.elements.everyKm.value),
      everyMonths: FL.num(f.elements.everyMonths.value),
      note: (f.elements.note.value || "").trim().slice(0, 200),
      doneDate: ""
    };
    var editId = f.dataset.editId;
    if(editId){
      FL.reminders.forEach(function(r){ if(r.id === editId){ for(var k in payload) r[k] = payload[k]; } });
    }else{
      payload.id = FL.uid();
      FL.reminders.push(payload);
    }
    f.dataset.editId = "";
    commit();
    renderRemindersScreen();
    FL.el("reminderDialog").close();
    FL.toast("Напоминание сохранено");
  });
  FL.el("remindersList").addEventListener("click", function(ev){
    var btn = ev.target.closest("button[data-rem-act]");
    if(!btn) return;
    var id = btn.dataset.remId;
    if(btn.dataset.remAct === "done"){ completeReminder(id); return; }
    if(btn.dataset.remAct === "edit"){ openReminder(id); return; }
    if(btn.dataset.remAct === "del" && confirm("Удалить напоминание?")){ deleteReminder(id); }
  });
  FL.el("garageDone").addEventListener("click", closeGarage);
  FL.el("garageList").addEventListener("click", function(ev){
    var btn = ev.target.closest("[data-veh]");
    if(btn) setActiveVehicle(btn.dataset.veh);
  });
  FL.el("garageAdd").addEventListener("click", function(){ openVehicle(null); });
  FL.el("garageEdit").addEventListener("click", function(){ openVehicle(FL.activeVehicleId); });
  FL.el("garageDelete").addEventListener("click", function(){
    if(FL.vehicles.length <= 1){ FL.toast("Единственное авто удалить нельзя"); return; }
    var cnt = FL.store.vehicleEntriesCount(FL.activeVehicleId);
    var msg = "Удалить «" + FL.store.vehicleLabel(FL.vehicle) + "»" + (cnt ? " и " + cnt + " " + FL.plural(cnt, "запись", "записи", "записей") : "") + "? Действие необратимо.";
    if(!confirm(msg)) return;
    var gone = FL.activeVehicleId;
    FL.vehicles = FL.vehicles.filter(function(v){ return v.id !== gone; });
    FL.entries = FL.entries.filter(function(e){ return e.vehicleId !== gone; });
    FL.activeVehicleId = FL.vehicles[0].id;
    FL.store.syncVehicle();
    commit();
    renderGarage();
    FL.toast("Авто удалено");
  });
  FL.el("vehicleCancel").addEventListener("click", function(){ FL.el("vehicleDialog").close(); });
  FL.el("vehicleForm").addEventListener("input", updateVehicleNote);
  FL.el("vehicleForm").addEventListener("submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var tank = FL.num(f.elements.tank.value);
    var extra = FL.num(f.elements.extra.value);
    var data = {
      name: f.elements.name.value.trim().slice(0, 40),
      model: f.elements.model.value.trim().slice(0, 60),
      tank: tank !== null && tank > 0 ? tank : 60,
      extra: extra !== null && extra >= 0 ? extra : 0
    };
    if(FL.editingVehicleId && FL.store.getVehicleById(FL.editingVehicleId)){
      var v = FL.store.getVehicleById(FL.editingVehicleId);
      v.name = data.name;
      v.model = data.model;
      v.tank = data.tank;
      v.extra = data.extra;
    }else{
      var nv = FL.store.normalizeVehicle({id:"v" + Date.now().toString(36) + Math.random().toString(36).slice(2,4), name:data.name, model:data.model, tank:data.tank, extra:data.extra});
      FL.vehicles.push(nv);
      FL.activeVehicleId = nv.id;
    }
    FL.editingVehicleId = null;
    FL.store.syncVehicle();
    FL.store.saveState();
    renderAll();
    renderGarage();
    FL.el("vehicleDialog").close();
    FL.toast("Авто: " + FL.store.vehicleLabel(FL.vehicle) + ", бак " + FL.fmt(FL.vehicle.tank, 0) + " л");
  });
  FL.el("editForm").addEventListener("submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var d = f.elements.date.value;
    var target = null;
    FL.entries.forEach(function(x){ if(x.id === FL.editingId) target = x; });
    if(target){
      target.date = (d || FL.isoLocal(new Date()).slice(0,10)) + "T" + FL.pad2(new Date(target.date).getHours() || 9) + ":" + FL.pad2(new Date(target.date).getMinutes() || 0);
      var odo = FL.num(f.elements.odo.value);
      target.odo = odo === null ? null : odo;
      target.vol = Math.max(0.1, FL.num(f.elements.vol.value) || target.vol);
      target.fuel = FL.FUEL_COLORS[f.elements.fuel.value] ? f.elements.fuel.value : "АИ-95";
      var cost = FL.num(f.elements.cost.value);
      target.cost = cost === null ? null : cost;
      target.full = !!f.elements.full.checked;
      delete target.demo;
      FL.store.saveState();
      renderAll();
    }
    FL.el("editDialog").close();
  });

  FL.el("tableSearch").addEventListener("input", function(ev){ FL.tableQuery = ev.target.value; renderTable(FL.analyze.analyze()); });
  FL.el("btnBackupNow").addEventListener("click", function(){
    var ok = FL.report.autoBackup(true);
    if(ok){ closeSettings(); }
    else{ FL.el("btnBackupNow").disabled = !FL.report.canAutoBackup(); }
  });
  FL.el("btnPdf").addEventListener("click", function(){ FL.report.printReport(); });
  FL.el("autoBackupToggle").addEventListener("change", function(ev){
    localStorage.setItem("fuel-log.autoBackup", ev.target.checked ? "1" : "0");
    if(ev.target.checked) FL.report.autoBackup(true);
  });
  FL.el("btnUndo").addEventListener("click", function(){ undoLast(); closeSettings(); });
  FL.el("btnImport").addEventListener("click", function(){ FL.el("fileImport").click(); });
  FL.el("btnShowLog").addEventListener("click", function(){
    if(window.AndroidFiles && typeof window.AndroidFiles.getLog === "function"){
      var t = window.AndroidFiles.getLog();
      var txt = FL.el("logText");
      txt.textContent = (t && t.trim()) ? t : "Логов пока нет.";
      var d = FL.el("logDialog");
      if(d && d.showModal) d.showModal();
    }else{
      FL.toast("Логи доступны в Android-приложении");
    }
  });
  FL.el("logClose").addEventListener("click", function(){ FL.el("logDialog").close(); });
  FL.el("logCopy").addEventListener("click", function(){
    var txt = FL.el("logText").textContent || "";
    if(!txt){ FL.toast("Логов пока нет"); return; }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){ FL.toast("Лог скопирован"); })
        .catch(function(){ copyLegacy(txt); });
    }else{
      copyLegacy(txt);
    }
  });
  FL.el("logShare").addEventListener("click", function(){
    var txt = FL.el("logText").textContent || "";
    if(!txt){ FL.toast("Логов пока нет"); return; }
    shareText("Лог топливо", txt);
  });
  FL.el("logClear").addEventListener("click", function(){
    if(window.AndroidFiles && typeof window.AndroidFiles.clearLog === "function"){
      window.AndroidFiles.clearLog();
    }
    FL.el("logText").textContent = "Логов пока нет.";
    FL.toast("Лог очищен");
  });
  FL.el("onboardRestore").addEventListener("click", function(){
    dropDemo();
    markOnboarded();
    FL.el("onboardingDialog").close();
    FL.el("fileImport").click();
  });
  FL.el("onboardStart").addEventListener("click", function(){
    dropDemo();
    markOnboarded();
    FL.el("onboardingDialog").close();
    FL.toast("Добавляйте заправки кнопкой «+»");
  });
  FL.el("btnReset").addEventListener("click", function(){
    var total = FL.entries.length + FL.expenses.length + FL.reminders.length;
    if(!total) return;
    if(confirm("Удалить все " + total + " записей, расходов и напоминаний? Действие необратимо.")){
      FL.entries = [];
      FL.expenses = [];
      FL.reminders = [];
      commit();
      closeSettings();
      FL.toast("Все записи удалены");
    }
  });
  FL.el("btnClearDemo").addEventListener("click", function(){
    FL.entries = FL.entries.filter(function(e){ return !e.demo; });
    commit();
    FL.toast("Демонстрационные записи удалены");
  });
  FL.el("fileImport").addEventListener("change", function(ev){
    var file = ev.target.files && ev.target.files[0];
    if(!file) return;
    var now = Date.now();
    if(window.__importGuard && now - window.__importGuard < 1500){ ev.target.value = ""; return; }
    window.__importGuard = now;
    var reader = new FileReader();
    reader.onload = function(){
      try{ importTextFile(String(reader.result)); }catch(err){ FL.toast("Не получилось прочитать файл — нужен JSON из этого приложения"); }
      ev.target.value = "";
    };
    reader.readAsText(file, "utf-8");
  });
  window.__fuLogImportText = function(text){
    var now = Date.now();
    if(window.__importGuard && now - window.__importGuard < 1500){ FL.log && FL.log("D", "import: duplicate native import skipped"); return; }
    window.__importGuard = now;
    try{ importTextFile(String(text)); }catch(err){ FL.toast("Не получилось прочитать файл — нужен JSON из этого приложения"); }
  };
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
    try{ if(FL.el("onboardingDialog").open) FL.el("onboardingDialog").close(); }catch(err){}
  }

  var resizeTimer = null, lastW = 0;
  var onResize = function(){
    var w = FL.el("chartMain").clientWidth;
    if(Math.abs(w - lastW) < 2) return;
    lastW = w;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){ renderMainChart(FL.analyze.analyze()); renderMonths(); }, 140);
  };
  if(window.ResizeObserver){
    var ro = new ResizeObserver(onResize);
    ro.observe(FL.el("chartMain"));
    ro.observe(FL.el("chartMonths"));
  }else{
    window.addEventListener("resize", onResize);
  }
}

FL.openWizard = openWizard;
FL.saveEntry = saveEntry;
FL.renderAll = renderAll;
FL.openReminders = openReminders;
FL.bindEvents = bindEvents;
FL.lastFuel = lastFuel;
