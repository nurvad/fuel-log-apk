/* sw.js — офлайн-кэш веб-сборки «Топливо» (docs/ios).
   Шаблон: pwa/build_pwa.py подставляет номер сборки и список файлов.
   Данные журнала здесь не хранятся — они лежат в IndexedDB/localStorage;
   кэш содержит только файлы приложения. */
"use strict";

var BUILD = "__BUILD__";
var CACHE = "fuel-log-pwa-" + BUILD;
var FILES = __FILES__;

self.addEventListener("install", function(ev){
  ev.waitUntil(
    caches.open(CACHE).then(function(cache){
      /* cache: "no-cache" — сверить с сервером, чтобы не сохранить старый файл. */
      return cache.addAll(FILES.map(function(url){
        return new Request(url, {cache: "no-cache"});
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(ev){
  ev.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(key){
        if(key.indexOf("fuel-log-pwa-") === 0 && key !== CACHE) return caches.delete(key);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(ev){
  var req = ev.request;
  if(req.method !== "GET") return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return; /* внешние адреса не кэшируем */

  if(req.mode === "navigate"){
    /* Любой переход внутри приложения — это страница приложения из кэша. */
    ev.respondWith(
      caches.open(CACHE).then(function(cache){
        return cache.match("./");
      }).then(function(hit){
        return hit || fetch(req);
      })
    );
    return;
  }

  ev.respondWith(
    caches.open(CACHE).then(function(cache){
      return cache.match(req, {ignoreSearch: true});
    }).then(function(hit){
      return hit || fetch(req);
    })
  );
});
