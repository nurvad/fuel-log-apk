/* ui.js — общие примитивы интерфейса: диалоги, тосты, буфер обмена, тема */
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

FL.openDialog = function(d){
  if(!d){ return; }
  if(typeof d.showModal === "function"){ d.showModal(); }
  else{ d.setAttribute("open", ""); }
};

FL.closeDialog = function(d){
  if(!d){ return; }
  if(typeof d.close === "function"){ d.close(); }
  else{ d.removeAttribute("open"); }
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

function emailText(to, subject, text){
  if(window.AndroidFiles && typeof window.AndroidFiles.emailText === "function"){
    try{ window.AndroidFiles.emailText(to, subject, text); return true; }catch(err){}
  }
  try{
    var href = "mailto:" + encodeURIComponent(to) +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(text);
    if(href.length > 8000) href = href.slice(0, 8000);
    window.location.href = href;
    return true;
  }catch(err){}
  return false;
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
