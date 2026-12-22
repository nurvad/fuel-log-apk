/* update-store.js — сборка RuStore: обновления выходят в магазине, установщик APK не используется */
"use strict";

window.FL = window.FL || {};

FL.STORE_BUILD = true;
FL.STORE_URL = "https://www.rustore.ru/catalog/app/ru.multitool.fuellog";

function checkUpdate(){
  FL.log && FL.log("I", "checkUpdate: store build -> " + FL.STORE_URL);
  if(window.AndroidFiles && typeof window.AndroidFiles.openUrl === "function"){
    try{ window.AndroidFiles.openUrl(FL.STORE_URL); return; }catch(err){}
  }
  try{ window.open(FL.STORE_URL, "_blank"); }catch(err){ FL.toast("Найдите «Топливо» в RuStore"); }
}

function installUpdate(){}

function scheduleStartupUpdate(){}

FL.checkUpdate = checkUpdate;
