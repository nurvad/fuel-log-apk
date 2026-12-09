/* core.js — утилиты: DOM, форматирование, числа, слова, экранирование */
"use strict";

window.FL = window.FL || {};

FL.el = function(id){ return document.getElementById(id); };

FL.nfCache = {};
FL.fmt = function(v, d){
  if(v === null || v === undefined || !isFinite(v)) return "—";
  d = d || 0;
  if(!FL.nfCache[d]) FL.nfCache[d] = new Intl.NumberFormat("ru-RU", {minimumFractionDigits:d, maximumFractionDigits:d});
  return FL.nfCache[d].format(v);
};

FL.esc = function(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];
  });
};

FL.uid = function(){ return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2,6); };

FL.pad2 = function(n){ return n < 10 ? "0" + n : "" + n; };

FL.isoLocal = function(d){
  return d.getFullYear() + "-" + FL.pad2(d.getMonth()+1) + "-" + FL.pad2(d.getDate()) + "T" + FL.pad2(d.getHours()) + ":" + FL.pad2(d.getMinutes());
};

FL.dateShort = function(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return "";
  return FL.pad2(d.getDate()) + "." + FL.pad2(d.getMonth()+1);
};

FL.dateFull = function(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return "";
  return FL.pad2(d.getDate()) + "." + FL.pad2(d.getMonth()+1) + "." + d.getFullYear();
};

FL.timeOf = function(e){ return new Date(e.date).getTime() || 0; };

FL.num = function(v){ var n = parseFloat(v); return isFinite(n) ? n : null; };

FL.plural = function(n, one, few, many){
  var m10 = n % 10, m100 = n % 100;
  if(m10 === 1 && m100 !== 11) return one;
  if(m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

FL.dateStamp = function(d){ return d.getFullYear() + "-" + FL.pad2(d.getMonth() + 1) + "-" + FL.pad2(d.getDate()); };

FL.monthShort = function(m){
  return ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"][m];
};

/* localStorage может быть недоступен или переполнен: доступ только через эти
   обёртки, чтобы одна ошибка хранилища не ломала обработчик события. */
FL.lsGet = function(key, fallback){
  try{
    var v = localStorage.getItem(key);
    return v === null ? (fallback === undefined ? null : fallback) : v;
  }catch(err){
    return fallback === undefined ? null : fallback;
  }
};
FL.lsSet = function(key, value){
  try{ localStorage.setItem(key, value); return true; }
  catch(err){ return false; }
};