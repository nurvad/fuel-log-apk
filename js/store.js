/* store.js — состояние приложения, IndexedDB, нормализация данных, сохранение */
"use strict";

window.FL = window.FL || {};

FL.entries = [];
FL.expenses = [];
FL.reminders = [];
FL.vehicles = [];
FL.activeVehicleId = FL.DEFAULT_VEHICLE_ID;
FL.vehicle = {id:FL.DEFAULT_VEHICLE_ID, name:"Мой автомобиль", model:"", tank:60, extra:8, tank2:0, fuel:"АИ-95", fuel2:"", ratio:1};
FL.editingVehicleId = null;
FL.storageOk = true;

/* id попадает в HTML-атрибуты (data-id, data-photo). Импортированный файл мог
   содержать кавычки и произвольную разметку, поэтому id нормализуется до
   безопасного токена, а недоверенное значение заменяется новым. */
function safeId(v){
  var s = typeof v === "string" ? v.trim() : "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : "";
}

var DB_NAME = "fuel-log", DB_VERSION = 1, DB_SNAPSHOTS = 10, dbPromise = null;
function dbOpen(){
  if(dbPromise) return dbPromise;
  dbPromise = new Promise(function(resolve){
    if(!window.indexedDB){ resolve(null); return; }
    var req;
    try{ req = indexedDB.open(DB_NAME, DB_VERSION); }catch(err){ resolve(null); return; }
    req.onupgradeneeded = function(){
      var db = req.result;
      if(!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if(!db.objectStoreNames.contains("snap")) db.createObjectStore("snap", {keyPath: "ts"});
    };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ resolve(null); };
    req.onblocked = function(){ resolve(null); };
  });
  return dbPromise;
}
function dbGet(key){
  return dbOpen().then(function(db){
    if(!db) return null;
    return new Promise(function(resolve){
      try{
        var r = db.transaction("kv", "readonly").objectStore("kv").get(key);
        r.onsuccess = function(){ resolve(r.result || null); };
        r.onerror = function(){ resolve(null); };
      }catch(err){ resolve(null); }
    });
  });
}
function dbPut(key, value){
  return dbOpen().then(function(db){
    if(!db) return false;
    return new Promise(function(resolve){
      try{
        var tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = function(){ resolve(true); };
        tx.onerror = function(){ resolve(false); };
      }catch(err){ resolve(false); }
    });
  });
}
function dbSnapshot(data){
  return dbOpen().then(function(db){
    if(!db) return;
    return new Promise(function(resolve){
      try{
        var tx = db.transaction("snap", "readwrite");
        var store = tx.objectStore("snap");
        store.put({ts: Date.now(), state: data});
        store.getAllKeys().onsuccess = function(ev){
          var keys = ev.target.result.slice().sort(function(a, b){ return a - b; });
          while(keys.length > DB_SNAPSHOTS){ store.delete(keys.shift()); }
        };
        tx.oncomplete = function(){ resolve(); };
        tx.onerror = function(){ resolve(); };
      }catch(err){ resolve(); }
    });
  });
}
FL._db = {open: dbOpen, get: dbGet, put: dbPut, snapshot: dbSnapshot};

function readLegacy(){
  try{
    var raw = FL.lsGet(FL.LS_KEY, null);
    if(!raw) return null;
    var data = JSON.parse(raw);
    return (data && Array.isArray(data.entries)) ? data : null;
  }catch(err){ return null; }
}

function defaultVehicle(){
  return {id:FL.DEFAULT_VEHICLE_ID, name:"Мой автомобиль", model:"", tank:60, extra:8, tank2:0, fuel:"АИ-95", fuel2:"", ratio:1};
}
/* Метка топлива из файла/формы: только известные значения, старые алиасы — по таблице. */
function normalizeFuel(v){
  if(typeof v !== "string") return "";
  if(FL.FUEL_COLORS[v]) return v;
  if(FL.FUEL_ALIASES[v]) return FL.FUEL_ALIASES[v];
  return "";
}
function normalizeRatio(v){
  var r = FL.num(v);
  if(r === null || !isFinite(r) || r <= 0) return 1;
  return Math.min(3, Math.max(0.3, r));
}
function normalizeVehicle(v){
  var base = defaultVehicle();
  if(!v || typeof v !== "object") return base;
  var tank = FL.num(v.tank), extra = FL.num(v.extra);
  var tank2 = FL.num(v.tank2);
  var fuel = normalizeFuel(v.fuel) || base.fuel;
  var fuel2 = normalizeFuel(v.fuel2);
  if(fuel2 === fuel) fuel2 = "";
  return {
    id: safeId(v.id) || FL.uid(),
    name: typeof v.name === "string" ? v.name.slice(0, 40) : base.name,
    model: typeof v.model === "string" ? v.model.slice(0, 60) : base.model,
    tank: tank !== null && tank > 0 ? tank : base.tank,
    extra: extra !== null && extra >= 0 ? extra : base.extra,
    tank2: tank2 !== null && tank2 >= 0 ? tank2 : 0,
    fuel: fuel,
    fuel2: fuel2,
    ratio: normalizeRatio(v.ratio)
  };
}
function normalizeVehicles(list){
  var seen = {};
  var out = (Array.isArray(list) ? list : []).map(normalizeVehicle).filter(function(v){
    if(seen[v.id]) return false;
    seen[v.id] = true;
    return true;
  });
  if(!out.some(function(v){ return v.id === FL.DEFAULT_VEHICLE_ID; })) out.unshift(defaultVehicle());
  return out;
}
function getVehicleById(id){
  for(var i = 0; i < FL.vehicles.length; i++) if(FL.vehicles[i].id === id) return FL.vehicles[i];
  return null;
}
function syncVehicle(){
  FL.vehicle = getVehicleById(FL.activeVehicleId) || FL.vehicles[0] || defaultVehicle();
  FL.activeVehicleId = FL.vehicle.id;
  return FL.vehicle;
}

function sanitizePhoto(p){
  return typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p) ? p : "";
}
function normalizeEntry(e){
  if(!e || typeof e !== "object") return null;
  var vol = FL.num(e.vol);
  if(vol === null || vol <= 0) return null;
  var out = {
    id: safeId(e.id) || FL.uid(),
    vehicleId: safeId(e.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    date: typeof e.date === "string" && e.date ? e.date : FL.isoLocal(new Date()),
    odo: FL.num(e.odo),
    vol: vol,
    fuel: normalizeFuel(e.fuel) || "АИ-95",
    full: !!e.full,
    cost: FL.num(e.cost),
    photo: sanitizePhoto(e.photo),
    vol2: 0,
    fuel2: ""
  };
  /* Второе топливо в той же заправке (бензин + газ). Поле необязательное:
     старые записи и однотопливные авто остаются без изменений. */
  var vol2 = FL.num(e.vol2);
  var fuel2 = normalizeFuel(e.fuel2);
  if(vol2 !== null && vol2 > 0 && vol2 <= 400 && fuel2 && fuel2 !== out.fuel){
    out.vol2 = vol2;
    out.fuel2 = fuel2;
  }
  if(e.demo) out.demo = true;
  return out;
}
function normalizeReminder(r){
  if(!r || typeof r !== "object") return null;
  var title = typeof r.title === "string" ? r.title.trim().slice(0, 80) : "";
  if(!title) return null;
  return {
    id: safeId(r.id) || FL.uid(),
    vehicleId: safeId(r.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    type: FL.REMINDER_BY_ID[r.type] ? r.type : "other",
    title: title,
    dueDate: typeof r.dueDate === "string" ? r.dueDate : "",
    dueOdo: FL.num(r.dueOdo),
    everyKm: FL.num(r.everyKm),
    everyMonths: FL.num(r.everyMonths),
    lastDone: typeof r.lastDone === "string" ? r.lastDone.slice(0, 10) : "",
    lastOdo: FL.num(r.lastOdo),
    note: typeof r.note === "string" ? r.note.slice(0, 200) : "",
    doneDate: typeof r.doneDate === "string" ? r.doneDate : ""
  };
}
function normalizeExpense(e){
  if(!e || typeof e !== "object") return null;
  var amount = FL.num(e.amount);
  if(amount === null || amount <= 0) return null;
  return {
    id: safeId(e.id) || FL.uid(),
    vehicleId: safeId(e.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    date: typeof e.date === "string" && e.date ? e.date : FL.isoLocal(new Date()),
    category: FL.EXPENSE_BY_ID[e.category] ? e.category : "other",
    amount: amount,
    odo: FL.num(e.odo),
    note: typeof e.note === "string" ? e.note.slice(0, 200) : "",
    photo: sanitizePhoto(e.photo)
  };
}

function seedDemo(){
  var spec = [
    [78, 41200, 43.2, "АИ-95",  true,  62.40],
    [71, 41710, 41.8, "АИ-95",  true,  62.40],
    [64, 42240, 44.6, "АИ-95",  true,  63.10],
    [57, 42790, 45.9, "АИ-G100", true,  68.90],
    [50, 43260, 38.0, "АИ-95",  false, 63.50],
    [44, 43730, 37.5, "АИ-95",  true,  63.50],
    [37, 44250, 43.0, "АИ-95",  true,  64.20],
    [29, 44810, 44.8, "АИ-95",  true,  64.20],
    [21, 45340, 42.1, "АИ-G100", true,  70.10],
    [13, 45890, 45.3, "АИ-95",  true,  65.00],
    [5,  46430, 43.7, "АИ-95",  true,  65.00]
  ];
  var base = new Date();
  base.setHours(9, 20, 0, 0);
  return spec.map(function(s){
    var d = new Date(base.getTime());
    d.setDate(d.getDate() - s[0]);
    return {
      id: FL.uid(),
      vehicleId: FL.DEFAULT_VEHICLE_ID,
      date: FL.isoLocal(d),
      odo: s[1],
      vol: s[2],
      fuel: s[3],
      full: s[4],
      cost: Math.round(s[2] * s[5]),
      demo: true
    };
  });
}

function bestVehicleByEntries(){
  var counts = {}, best = null, bestN = 0;
  (FL.entries || []).forEach(function(e){ counts[e.vehicleId] = (counts[e.vehicleId] || 0) + 1; });
  FL.vehicles.forEach(function(v){
    var n = counts[v.id] || 0;
    if(n > bestN){ best = v.id; bestN = n; }
  });
  return best;
}

function applyData(data){
  FL.entries = (data.entries || []).map(normalizeEntry).filter(Boolean);
  FL.expenses = (data.expenses || []).map(normalizeExpense).filter(Boolean);
  FL.reminders = (data.reminders || []).map(normalizeReminder).filter(Boolean);
  FL.vehicles = normalizeVehicles(data.vehicles || (data.vehicle ? [data.vehicle] : []));
  var explicit = typeof data.activeVehicleId === "string" && getVehicleById(data.activeVehicleId);
  /* Сохраняем выбор пользователя, даже если у выбранного авто пока нет записей:
     переключение на «авто с наибольшим числом записей» сбрасывало выбор.
     bestVehicleByEntries — только как запасной вариант, когда сохранённого нет. */
  FL.activeVehicleId = explicit
    ? data.activeVehicleId
    : (bestVehicleByEntries() || FL.vehicles[0].id);
  syncVehicle();
  FL.entries.forEach(function(e){ if(!getVehicleById(e.vehicleId)) e.vehicleId = FL.activeVehicleId; });
  FL.expenses.forEach(function(x){ if(!getVehicleById(x.vehicleId)) x.vehicleId = FL.activeVehicleId; });
  FL.reminders.forEach(function(r){ if(!getVehicleById(r.vehicleId)) r.vehicleId = FL.activeVehicleId; });
}

var _revision = 0;
function revision(){ return _revision; }

function saveState(source){
  _revision++;
  var data = {entries: FL.entries, expenses: FL.expenses, reminders: FL.reminders, vehicles: FL.vehicles, activeVehicleId: FL.activeVehicleId, vehicle: FL.vehicle};
  var nE = (FL.entries || []).length, nX = (FL.expenses || []).length, nR = (FL.reminders || []).length;
  var first = nE ? String(FL.entries[0].id || "") : "-";
  FL.log && FL.log("I", "store: save len=" + nE + " exp=" + nX + " rem=" + nR +
    " first=" + first + " src=" + (source || "unknown") + " rev=" + _revision);
  if(nE === 0){
    FL.log && FL.log("W", "store: save EMPTY entries! src=" + (source || "unknown") + " stack=" +
      (new Error().stack || "").split("\n").slice(1, 4).join(" | "));
  }
  if(FL.storageOk){
    var packed = "";
    try{ packed = JSON.stringify(data); }catch(err){ packed = ""; }
    if(!packed || !FL.lsSet(FL.LS_KEY, packed)){
      FL.storageOk = false;
      FL.log && FL.log("W", "store: localStorage full, storage disabled");
    }
  }
  dbPut("state", data).then(function(ok){
    if(!ok) FL.log && FL.log("E", "store: dbPut failed src=" + (source || "unknown"));
  });
  dbSnapshot(data);
}

function hasEntries(d){ return !!(d && Array.isArray(d.entries) && d.entries.length); }

function loadState(){
  return dbGet("state").then(function(stored){
    if(stored && Array.isArray(stored.entries)){
      var memLen = (FL.entries || []).length;
      if(!stored.entries.length && memLen){
        FL.log && FL.log("W", "store: load got empty state, kept memory len=" + memLen);
        reportActiveMismatch();
        return;
      }
      applyData(stored);
      reportActiveMismatch();
      return;
    }
    var legacy = readLegacy();
    if(hasEntries(legacy)){
      FL.log && FL.log("I", "store: load from legacy len=" + legacy.entries.length);
      applyData(legacy);
      saveState("load:legacy");
      reportActiveMismatch();
      return;
    }
    if(!stored && !legacy){
      FL.log && FL.log("I", "store: first run, seeding demo");
      FL.entries = seedDemo();
      FL.expenses = [];
      FL.reminders = [];
      FL.vehicles = [defaultVehicle()];
      FL.activeVehicleId = FL.DEFAULT_VEHICLE_ID;
      syncVehicle();
      saveState("load:seed");
      return;
    }
    FL.log && FL.log("W", "store: nothing to load, staying empty (db=" + !!stored + " legacy=" + !!legacy + ")");
  }).catch(function(err){
    FL.log && FL.log("E", "store: load failed " + (err && err.message ? err.message : err) +
      ", keep memory len=" + (FL.entries || []).length);
    var legacy = readLegacy();
    if(hasEntries(legacy) && legacy.entries.length > (FL.entries || []).length){
      FL.log && FL.log("W", "store: fallback to legacy len=" + legacy.entries.length);
      applyData(legacy);
    }
  });
}

function activeListCount(){
  var n = 0;
  (FL.entries || []).forEach(function(e){ if(e.vehicleId === FL.activeVehicleId) n++; });
  return n;
}

function reportActiveMismatch(){
  var all = (FL.entries || []).length;
  if(!all) return;
  var act = activeListCount();
  if(act === 0){
    var byVeh = {};
    FL.entries.forEach(function(e){ byVeh[e.vehicleId] = (byVeh[e.vehicleId] || 0) + 1; });
    FL.log && FL.log("W", "store: active vehicle " + FL.activeVehicleId +
      " has 0 entries of " + all + "; by vehicle: " + JSON.stringify(byVeh));
  }
}

FL.store = {
  defaultVehicle: defaultVehicle,
  normalizeEntry: normalizeEntry,
  normalizeFuel: normalizeFuel,
  normalizeRatio: normalizeRatio,
  normalizeVehicle: normalizeVehicle,
  normalizeVehicles: normalizeVehicles,
  getVehicleById: getVehicleById,
  syncVehicle: syncVehicle,
  normalizeReminder: normalizeReminder,
  normalizeExpense: normalizeExpense,
  saveState: saveState,
  loadState: loadState,
  revision: revision,
  activeList: function(){ return FL.entries.filter(function(e){ return e.vehicleId === FL.activeVehicleId; }); },
  vehicleEntriesCount: function(id){ return FL.entries.filter(function(e){ return e.vehicleId === id; }).length; },
  bestVehicleByEntries: bestVehicleByEntries,
  vehicleLabel: function(v){
    var parts = [v.name, v.model].filter(function(x){ return x && x.trim(); });
    return parts.length ? parts.join(" · ") : "без названия";
  },
  activeExpenses: function(){ return FL.expenses.filter(function(x){ return x.vehicleId === FL.activeVehicleId; }); },
  activeReminders: function(){ return FL.reminders.filter(function(r){ return r.vehicleId === FL.activeVehicleId; }); },
  sanitizePhoto: sanitizePhoto,
  expenseLabel: function(id){ return FL.EXPENSE_BY_ID[id] ? FL.EXPENSE_BY_ID[id].label : "Прочее"; },
  expenseColor: function(id){ return FL.EXPENSE_BY_ID[id] ? FL.EXPENSE_BY_ID[id].color : "#6d776e"; }
};