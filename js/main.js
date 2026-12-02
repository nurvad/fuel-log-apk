/* main.js — запуск приложения */
"use strict";

window.FL = window.FL || {};

FL.chartMode = "consumption";
FL.tableQuery = "";

function init(){
  FL.bindEvents();
  FL.store.loadState().then(function(){
    FL.renderAll();
    FL.maybeOnboard && FL.maybeOnboard();
  });
}

FL.init = init;
document.addEventListener("DOMContentLoaded", init);