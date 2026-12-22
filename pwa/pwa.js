/* pwa.js — адаптер веб-сборки «Топливо» для экрана «Домой» (iPhone/iPad).
   Подключается только в docs/ios (pwa/build_pwa.py), в APK не попадает.
   Задачи: service worker и офлайн, постоянное хранилище, сохранение файлов
   через меню «Поделиться», печать PDF из страницы, скрытие Android-пунктов
   и подсказка об установке. Данные и разметка Android-версии не меняются. */
"use strict";

(function(){
  if(window.AndroidFiles) return; /* в Android WebView ничего не делаем */

  window.FL = window.FL || {};
  FL.PWA_BUILD = true;

  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  FL.isIOS = isIOS;
  FL.isStandalone = function(){
    return window.navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  };

  var root = document.documentElement;
  root.classList.add("pwa");
  if(isIOS) root.classList.add("ios");

  function log(level, msg){ if(FL.log) FL.log(level, "pwa: " + msg); }
  function byId(id){ return document.getElementById(id); }

  /* ---------- 1. Service worker: все файлы приложения в кэше ---------- */
  var offlineReady = false;
  var swListeners = false;
  var onlineBound = false;

  function showOffline(){
    var el = byId("pwaOffline");
    if(el) el.textContent = offlineReady ? "готова" : "загружается…";
  }

  function registerSW(){
    if(!("serviceWorker" in navigator)) return;
    var secure = location.protocol === "https:" ||
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if(!secure) return;

    if(!onlineBound){
      onlineBound = true;
      window.addEventListener("online", function(){
        if(!offlineReady) registerSW();
      });
    }

    if(!swListeners){
      swListeners = true;
      var hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", function(){
        if(!hadController){
          hadController = true;
          offlineReady = true;
          showOffline();
          var say = function(){
            FL.toast && FL.toast("Приложение сохранено на устройстве и работает без интернета");
          };
          if(FL.whenDialogsFree) FL.whenDialogsFree(say); else say();
          return;
        }
        FL.toast && FL.toast("Загружена новая версия — она откроется при следующем запуске");
      });
    }

    navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(function(reg){
      FL._swReg = reg;
    }).catch(function(err){ log("E", "sw register " + err); });

    navigator.serviceWorker.ready.then(function(){
      offlineReady = true;
      showOffline();
    }).catch(function(){});
  }

  /* ---------- 2. Постоянное хранилище ---------- */
  try{
    if(navigator.storage && navigator.storage.persist){
      navigator.storage.persisted().then(function(p){
        return p ? true : navigator.storage.persist();
      }).then(function(ok){
        log("I", "storage persist=" + ok);
      }).catch(function(){});
    }
  }catch(e){}

  /* ---------- 3. Сохранение файлов через «Поделиться» ----------
     В режиме «экран Домой» ссылка download открывает файл на весь экран,
     из которого трудно вернуться. Меню «Поделиться» даёт «Сохранить в Файлы»,
     iCloud Drive, Яндекс Диск, почту и мессенджеры. Возвращает true, если
     меню открыто; false — пусть работает обычное скачивание. */
  function b64Bytes(b64){
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function shareFile(name, content, mime, isBase64){
    if(!isIOS || !navigator.share || !navigator.canShare || typeof File !== "function") return false;
    var file;
    try{
      file = new File([isBase64 ? b64Bytes(content) : content], name,
        {type: mime || "application/octet-stream"});
      if(!navigator.canShare({files: [file]})) return false;
    }catch(e){ return false; }
    try{
      navigator.share({files: [file]}).then(function(){
        log("I", "share ok " + name);
      }).catch(function(err){
        if(err && err.name === "AbortError") return;
        log("E", "share " + (err && err.message ? err.message : err));
        FL.toast && FL.toast("Не удалось открыть меню «Поделиться»");
      });
      return true;
    }catch(err){
      log("E", "share sync " + (err && err.message ? err.message : err));
      return false;
    }
  }

  var origDownload = window.download;
  function pwaDownload(name, content, type){
    var mime = String(type || "application/json").split(";")[0];
    if(shareFile(name, content, mime, false)) return;
    if(typeof origDownload === "function") return origDownload(name, content, type);
  }
  if(typeof origDownload === "function"){
    window.download = pwaDownload;
    if(FL.report) FL.report.download = pwaDownload;
  }

  /* Картинка «Мой год на дороге»: карточку строит yearCard() из year.js. */
  if(FL.year){
    var origYearShare = FL.year.shareCard;
    FL.year.shareCard = function(){
      var card = null;
      try{ card = (typeof yearCard === "function") ? yearCard() : null; }catch(e){ card = null; }
      if(card && shareFile(card.name, card.b64, "image/png", true)) return;
      if(origYearShare) origYearShare();
    };
    var origYearSave = FL.year.saveCard;
    FL.year.saveCard = function(card){
      if(!card || !card.b64){
        try{ card = (typeof yearCard === "function") ? yearCard() : null; }catch(e){ card = null; }
      }
      if(!card){ FL.toast && FL.toast("За этот год нет данных"); return; }
      if(shareFile(card.name, card.b64, "image/png", true)) return;
      if(origYearSave) origYearSave(card);
    };
  }

  /* ---------- 4. PDF-отчёт: печать из самой страницы ----------
     window.open в режиме «экран Домой» ненадёжен. Отчёт кладётся в Shadow DOM
     этой же страницы (стили не смешиваются) и виден только на печати. */
  var origPrintReport = FL.report && FL.report.printReport;
  if(FL.report){
    FL.report.printReport = function(){
      if(!isIOS || typeof window.print !== "function" ||
         !document.createElement("div").attachShadow || typeof DOMParser === "undefined"){
        if(origPrintReport) return origPrintReport();
        return;
      }
      var period = (FL.el("reportPeriod") || {}).value || "month";
      var html = "";
      try{
        html = (typeof buildReportHtml === "function") ? buildReportHtml(period) : "";
      }catch(err){ log("E", "report html " + (err && err.message ? err.message : err)); }
      if(!html){
        if(origPrintReport) return origPrintReport();
        return;
      }
      try{
        var doc = new DOMParser().parseFromString(html, "text/html");
        var css = "", styles = doc.querySelectorAll("style");
        for(var i = 0; i < styles.length; i++) css += styles[i].textContent + "\n";
        css = css.replace(/(^|[},\s])body(?=\s*[{,])/g, "$1.report-body");
        var old = byId("pwaPrint");
        if(old && old.parentNode) old.parentNode.removeChild(old);
        var host = document.createElement("div");
        host.id = "pwaPrint";
        var sh = host.attachShadow({mode: "open"});
        var st = document.createElement("style");
        st.textContent = css;
        var wrap = document.createElement("div");
        wrap.className = "report-body";
        while(doc.body && doc.body.firstChild) wrap.appendChild(doc.body.firstChild);
        sh.appendChild(st);
        sh.appendChild(wrap);
        document.body.appendChild(host);
        var cleanup = function(){
          var n = byId("pwaPrint");
          if(n && n.parentNode) n.parentNode.removeChild(n);
          root.classList.remove("pwa-printing");
          window.removeEventListener("afterprint", cleanup);
        };
        root.classList.add("pwa-printing");
        window.addEventListener("afterprint", cleanup);
        log("I", "print period=" + period);
        window.print();
        setTimeout(cleanup, 300000);
      }catch(err){
        log("E", "print " + (err && err.message ? err.message : err));
        if(origPrintReport) return origPrintReport();
      }
    };
  }

  /* ---------- 5. Обновления ----------
     Приложение обновляет service worker; проверка APK на GitHub не нужна. */
  window.checkUpdate = function(){
    try{ if(FL._swReg && FL._swReg.update) FL._swReg.update(); }catch(e){}
    FL.toast && FL.toast("Обновления приходят автоматически: откройте приложение с интернетом и перезапустите его");
  };
  FL.scheduleStartupUpdate = function(){};

  /* ---------- 6. Интерфейс ---------- */
  function hideRow(id, sel){
    var el = byId(id);
    if(!el) return;
    var box = (sel && el.closest) ? el.closest(sel) : el;
    (box || el).hidden = true;
    (box || el).style.display = "none";
  }
  function setActionText(id, main, small){
    var el = byId(id);
    if(!el) return;
    var m = el.querySelector(".set-action-main");
    if(!m) return;
    m.textContent = main;
    var old = m.querySelector("small");
    if(old && old.parentNode) old.parentNode.removeChild(old);
    if(small){
      var s = document.createElement("small");
      s.textContent = small;
      m.appendChild(s);
    }
  }

  function showInstallHint(){
    if(!isIOS || FL.isStandalone() || byId("pwaHint")) return;
    try{ if(sessionStorage.getItem("fuel-log.pwaHint") === "0") return; }catch(e){}
    var bar = document.createElement("div");
    bar.id = "pwaHint";
    bar.className = "pwa-hint";
    bar.setAttribute("role", "note");
    var txt = document.createElement("div");
    txt.className = "pwa-hint-text";
    var b = document.createElement("b");
    b.textContent = "Установите на iPhone: ";
    txt.appendChild(b);
    txt.appendChild(document.createTextNode(
      "нажмите «Поделиться» → «На экран „Домой“». Записи из Safari и приложения хранятся отдельно — вводите их уже в установленном приложении."));
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pwa-hint-close";
    btn.setAttribute("aria-label", "Скрыть подсказку");
    btn.textContent = "×";
    btn.addEventListener("click", function(){
      if(bar.parentNode) bar.parentNode.removeChild(bar);
      try{ sessionStorage.setItem("fuel-log.pwaHint", "0"); }catch(e){}
    });
    bar.appendChild(txt);
    bar.appendChild(btn);
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function adaptUi(){
    root.classList.add("pwa");
    if(isIOS) root.classList.add("ios");

    /* Только Android: автокопия в Downloads, копия через SAF, лог моста. */
    hideRow("autoBackupToggle", ".set-toggle");
    hideRow("autoBackupNote");
    hideRow("btnBackupNow");
    hideRow("btnCloudShare");
    hideRow("btnShowLog");

    /* Уведомлений по расписанию в веб-версии нет. */
    hideRow("notifyToggle", ".set-toggle");
    var nn = byId("notifyNote");
    if(nn) nn.textContent = "В версии для iPhone уведомлений нет: ближайшие сроки видны на главном экране и в разделе «Сроки».";

    setActionText("btnCloudBackup", "Сохранить резервную копию", "«Файлы», iCloud Drive, Яндекс Диск и др.");
    setActionText("btnCloudRestore", "Восстановить из резервной копии", "Выбрать файл .json в «Файлах»");

    var pdf = byId("btnPdf");
    var pdfSmall = pdf && pdf.querySelector("small");
    if(pdfSmall && isIOS) pdfSmall.textContent = "Печать → «Поделиться» → «Сохранить в Файлы»";

    var note = document.querySelector("#dataBackupDialog .dialog-note");
    if(note) note.textContent = "Экспорт охватывает весь автопарк; первая колонка — «автомобиль». На iPhone файл сохраняется через меню «Поделиться»: выберите «Файлы», iCloud Drive или другое приложение.";

    var onboardNote = document.querySelector("#onboardingDialog .set-note");
    if(onboardNote) onboardNote.textContent = "Резервную копию можно сохранить вручную в настройках: «Данные» → «Резервная копия и экспорт».";

    /* Строка состояния офлайн-кэша рядом с версией. */
    var ver = byId("appVersion");
    var verRow = (ver && ver.closest) ? ver.closest(".set-row") : null;
    if(verRow && !byId("pwaOffline")){
      var row = document.createElement("div");
      row.className = "set-row";
      var lab = document.createElement("span");
      lab.textContent = "Работа без интернета";
      var val = document.createElement("b");
      val.id = "pwaOffline";
      row.appendChild(lab);
      row.appendChild(val);
      verRow.parentNode.insertBefore(row, verRow.nextSibling);
    }
    showOffline();
    showInstallHint();
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", adaptUi);
  else adaptUi();
  if(document.readyState === "complete") registerSW();
  else window.addEventListener("load", registerSW);
})();
