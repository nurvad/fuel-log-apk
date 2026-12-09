/* update.js — проверка и установка обновлений */
"use strict";

window.FL = window.FL || {};

/* APK скачивается по ссылке из version.txt. Файл лежит в публичном репозитории,
   поэтому ссылку проверяем: только https и только хост GitHub. Иначе подменённый
   version.txt (или MITM) отправил бы установщик на чужой сервер. */
var UPDATE_HOSTS = ["github.com", "objects.githubusercontent.com", "raw.githubusercontent.com"];
function safeUpdateUrl(url){
  var u = String(url == null ? "" : url).trim();
  var m = u.match(/^https:\/\/([^\/?#]+)(?:[\/?#]|$)/i);
  if(!m) return "";
  var host = m[1].toLowerCase().replace(/:\d+$/, "");
  for(var i = 0; i < UPDATE_HOSTS.length; i++){ if(host === UPDATE_HOSTS[i]) return u; }
  return "";
}

function showUpdateDialog(latest, apkUrl){
  FL.el("updateInstall").dataset.url = apkUrl;
  var t = FL.el("updateTitle");
  var n = FL.el("updateText");
  if(t) t.textContent = "Доступна версия " + latest;
  if(n) n.textContent = "У вас установлена " + FL.APP_VERSION + ". Скачать обновление и открыть установщик?";
  FL.log && FL.log("I", "checkUpdate: offering " + latest + " at " + apkUrl);
  FL.openDialog(FL.el("updateDialog"));
}

function runUpdateCheck(opts){
  opts = opts || {};
  var silent = !!opts.silent;
  var btn = FL.el("btnUpdate");
  if(btn) btn.disabled = true;
  var done = function(msg){
    if(btn) btn.disabled = false;
    if(!silent) FL.toast(msg);
  };
  var fail = function(msg){
    if(btn) btn.disabled = false;
    if(silent){ FL.log && FL.log("I", "checkUpdate: silent fail - " + msg); }
    else{ FL.toast(msg); }
  };
  if(!window.fetch && !(window.AndroidFiles && typeof window.AndroidFiles.fetchText === "function")){ fail("Проверка обновлений недоступна"); return; }

  var finish = function(txt){
    try{
      var lines = String(txt || "").trim().split(/\r?\n/).map(function(s){ return s.trim(); }).filter(Boolean);
      var latest = lines[0] || "";
      var apkUrl = lines[1] || "";
      if(!latest){ fail("В файле обновления нет версии"); return; }
      if(FL.report.compareVersions(latest, FL.APP_VERSION) <= 0){
        FL.log && FL.log("I", "checkUpdate: already latest (" + latest + ")");
        if(silent){ if(btn) btn.disabled = false; }
        else{ done("У вас последняя версия " + FL.APP_VERSION); }
        return;
      }
      var safeUrl = safeUpdateUrl(apkUrl);
      if(!safeUrl){
        FL.log && FL.log("E", "checkUpdate: refused apk url '" + apkUrl + "'");
        fail("Ссылка на обновление ведёт не на GitHub — обновление отменено");
        return;
      }
      showUpdateDialog(latest, safeUrl);
      if(btn) btn.disabled = false;
    }catch(e){
      FL.log && FL.log("E", "checkUpdate-finish: " + e);
      fail("Не удалось проверить обновление");
    }
  };

  if(window.AndroidFiles && typeof window.AndroidFiles.fetchText === "function"){
    try{
      window.__fuLogCheck = function(text, err){
        FL.log && FL.log("I", "checkUpdate: native callback err=" + err + " textLen=" + (text ? text.length : 0));
        if(err || text === null){ FL.log && FL.log("E", "checkUpdate: native error '" + err + "'"); fail("Не удалось проверить обновление"); return; }
        finish(text);
      };
      window.AndroidFiles.fetchText("__fuLogCheck", FL.UPDATE_INFO_URL);
      return;
    }catch(e){ FL.log && FL.log("E", "checkUpdate-native-exc: " + e); }
  }

  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 8000);
  var fetchOpts = {cache: "no-store"};
  if(ctrl) fetchOpts.signal = ctrl.signal;
  fetch(FL.UPDATE_INFO_URL + "?t=" + Date.now(), fetchOpts)
    .then(function(r){ if(!r.ok) throw new Error("http " + r.status); return r.text(); })
    .then(function(txt){ clearTimeout(timer); finish(txt); })
    .catch(function(err){ clearTimeout(timer); FL.log && FL.log("E", "checkUpdate-js-fetch: " + err); fail("Не удалось проверить обновление"); });
}

function checkUpdate(){ runUpdateCheck({}); }

function checkUpdateAtStart(){
  if(FL._updateChecked) return;
  FL._updateChecked = true;
  FL.log && FL.log("I", "checkUpdate: startup");
  runUpdateCheck({silent: true});
}

function scheduleStartupUpdate(){
  var tries = 0;
  var tick = function(){
    if(FL._updateChecked) return;
    var busy = document.querySelector("dialog[open]");
    if(busy && tries < 6){ tries++; setTimeout(tick, 1500); return; }
    if(busy){ FL._updateChecked = true; FL.log && FL.log("I", "checkUpdate: skipped, dialog busy"); return; }
    checkUpdateAtStart();
  };
  setTimeout(tick, 1200);
}

FL.scheduleStartupUpdate = scheduleStartupUpdate;

function installUpdate(){
  var url = safeUpdateUrl(FL.el("updateInstall").dataset.url);
  if(!url){ FL.log && FL.log("W", "installUpdate: apk url missing or not allowed"); FL.toast("Ссылка на APK не найдена"); return; }
  FL.log && FL.log("I", "installUpdate: requesting download of " + url);
  if(window.AndroidFiles && typeof window.AndroidFiles.downloadAndInstall === "function"){
    try{
      window.AndroidFiles.downloadAndInstall(url, "app-release.apk");
      FL.closeDialog(FL.el("updateDialog"));
      FL.toast("Скачиваю обновление…");
      return;
    }catch(err){ FL.log && FL.log("E", "installUpdate native exc: " + err); }
  }
  try{ window.open(url, "_blank"); }catch(err){ FL.toast("Откройте ссылку на телефоне"); }
}
