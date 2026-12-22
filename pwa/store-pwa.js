/* store-pwa.js — сохранение журнала в веб-сборке для iPhone/iPad.
   Подключается сразу после store.js только в docs/ios (pwa/build_pwa.py),
   в APK не попадает.

   Safari может оборвать соединение с IndexedDB, пока приложение свёрнуто.
   store.js держит одно соединение на весь сеанс, поэтому после обрыва запись
   могла попасть только в localStorage, а при следующем запуске загрузилась
   старая версия из IndexedDB. Здесь без правок store.js:
   1) зависшая или упавшая запись в IndexedDB считается ошибкой (таймаут),
      соединение переоткрывается, запись повторяется;
   2) записи state идут очередью, чтобы старая запись не легла поверх новой;
   3) при запуске, если в localStorage лежит более свежее состояние, берётся оно. */
"use strict";

(function(){
  if(window.AndroidFiles) return;
  if(typeof dbPut !== "function" || typeof dbGet !== "function" ||
     typeof saveState !== "function" || !window.FL) return;

  var STAMP_LS = "fuel-log.pwaStateAt";
  var TIMEOUT_MS = 5000;
  var TIMEOUT = {timeout: true};

  var origPut = window.dbPut;
  var origGet = window.dbGet;
  var origSaveState = window.saveState;

  var pendingStamp = 0;
  var lastStamp = 0;
  var stateQueue = Promise.resolve();

  function nextStamp(){
    lastStamp = Math.max(Date.now(), lastStamp + 1);
    return lastStamp;
  }
  function withTimeout(promise, onTimeout){
    return new Promise(function(resolve){
      var done = false;
      var t = setTimeout(function(){
        if(done) return;
        done = true;
        resolve(onTimeout());
      }, TIMEOUT_MS);
      Promise.resolve(promise).then(function(v){
        if(done) return;
        done = true;
        clearTimeout(t);
        resolve(v);
      }, function(){
        if(done) return;
        done = true;
        clearTimeout(t);
        resolve(onTimeout());
      });
    });
  }
  function reopen(){
    var old = window.dbPromise;
    window.dbPromise = null;
    if(old && old.then){
      old.then(function(db){
        try{ if(db && db.close) db.close(); }catch(e){}
      }, function(){});
    }
  }
  function putOnce(key, value){
    return withTimeout(
      typeof dbOpen === "function" ? dbOpen().then(function(db){
        if(!db) return false;
        return new Promise(function(resolve){
          try{
            var tx = db.transaction("kv", "readwrite");
            tx.objectStore("kv").put(value, key);
            tx.oncomplete = function(){ resolve(true); };
            tx.onerror = tx.onabort = function(){ resolve(false); };
          }catch(err){ resolve(false); }
        });
      }) : Promise.resolve(false),
      function(){ return false; }
    );
  }
  function putRetry(key, value, attempt){
    return putOnce(key, value).then(function(ok){
      if(!ok && attempt < 1){
        reopen();
        return putRetry(key, value, attempt + 1);
      }
      return ok;
    });
  }

  window.dbPut = function(key, value){
    if(key === "state" && value && typeof value === "object"){
      var stamp = pendingStamp || nextStamp();
      try{ value.savedAt = stamp; }catch(e){}
      stateQueue = stateQueue.then(function(){
        return putRetry("state", value, 0).then(function(ok){
          if(!ok){
            if(window.FL && FL.log) FL.log("W", "pwa: state not saved to IndexedDB, savedAt=" + stamp);
          }
          return ok;
        });
      });
      return stateQueue;
    }
    return putRetry(key, value, 0);
  };

  window.saveState = function(source){
    pendingStamp = nextStamp();
    var ret = origSaveState(source);
    if(FL.storageOk){
      try{ FL.lsSet(STAMP_LS, String(pendingStamp)); }catch(e){}
    }
    pendingStamp = 0;
    return ret;
  };
  /* store.js экспортировал ссылку на исходную функцию в FL.store.saveState:
     без замены вызовы commit() шли бы мимо обёртки и метки времени. */
  if(FL.store) FL.store.saveState = window.saveState;

  function readLocalState(){
    try{
      var raw = FL.lsGet(FL.LS_KEY, null);
      if(!raw) return null;
      var d = JSON.parse(raw);
      return (d && typeof d === "object" && Array.isArray(d.entries)) ? d : null;
    }catch(e){ return null; }
  }
  function getStateFromDb(attempt){
    return withTimeout(origGet("state"), function(){ return TIMEOUT; }).then(function(v){
      if(v === TIMEOUT && attempt < 1){
        reopen();
        return getStateFromDb(attempt + 1);
      }
      return v === TIMEOUT ? null : v;
    });
  }
  window.dbGet = function(key){
    if(key !== "state"){
      return withTimeout(origGet(key), function(){ return TIMEOUT; }).then(function(v){
        if(v === TIMEOUT){ reopen(); return origGet(key); }
        return v;
      });
    }
    return getStateFromDb(0).then(function(stored){
      if(stored && typeof stored === "object"){
        var dbStamp = Number(stored.savedAt || 0);
        var lsStamp = Number(FL.lsGet(STAMP_LS, "0") || 0);
        if(lsStamp > dbStamp){
          var local = readLocalState();
          if(local){
            if(FL.log) FL.log("I", "pwa: take newer state from localStorage (" + lsStamp + " > " + dbStamp + ")");
            return local;
          }
        }
      }
      return stored;
    });
  };
})();
