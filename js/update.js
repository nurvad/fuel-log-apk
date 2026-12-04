/* update.js — проверка и установка обновлений */
"use strict";

window.FL = window.FL || {};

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
      FL.openDialog(d);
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
      window.AndroidFiles.fetchText("__fuLogCheck", FL.UPDATE_INFO_URL);
      return;
    }catch(e){ FL.log && FL.log("E", "checkUpdate-native-exc: " + e); }
  }

  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 8000);
  var opts = {cache: "no-store"};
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
      window.AndroidFiles.downloadAndInstall(url, "app-release.apk");
      FL.closeDialog(FL.el("updateDialog"));
      FL.toast("Скачиваю обновление…");
      return;
    }catch(err){ FL.log && FL.log("E", "installUpdate native exc: " + err); }
  }
  try{ window.open(url, "_blank"); }catch(err){ FL.toast("Откройте ссылку на телефоне"); }
}
