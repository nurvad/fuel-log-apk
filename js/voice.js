/* voice.js — голосовой ввод и озвучка */
"use strict";

window.FL = window.FL || {};

FL._voice = FL._voice || {};
var rec = null, listening = false, voiceFinal = "", finishing = false;
var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
var nativeVoice = (typeof window.AndroidVoice !== "undefined" && window.AndroidVoice) ? window.AndroidVoice : null;

function showRec(show){ FL.el("rec").hidden = !show; }
function setRecText(t){ FL.el("recText").textContent = t || ""; }
function fabState(on){ FL.el("fab").classList.toggle("rec-on", !!on); }

function initWebVoice(){
  rec = new SR();
  rec.lang = "ru-RU";
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.onresult = function(ev){
    var interim = "";
    for(var i = ev.resultIndex; i < ev.results.length; i++){
      var r = ev.results[i];
      var chunk = r[0] && r[0].transcript ? r[0].transcript : "";
      if(r.isFinal) voiceFinal += chunk + " ";
      else interim += chunk;
    }
    setRecText((voiceFinal + interim).trim());
  };
  rec.onerror = function(ev){
    if(ev.error === "aborted" || ev.error === "no-speech") return;
    stopVoice(FL.VOICE_ERRORS[ev.error] || "Распознавание не сработало");
  };
  rec.onend = function(){
    if(listening){ try{ rec.start(); }catch(e){} }
  };
}
function startVoice(){
  voiceFinal = "";
  finishing = false;
  setRecText("");
  showRec(true);
  fabState(true);
  listening = true;
  if(nativeVoice){
    try{ nativeVoice.start(); }catch(e){ stopVoice("Микрофон недоступен"); }
    return;
  }
  if(!SR){ stopVoice("В этом браузере нет распознавания речи"); return; }
  if(!rec) initWebVoice();
  try{ rec.start(); }catch(e){ stopVoice("Не удалось включить микрофон"); }
}
function stopVoice(err){
  if(finishing){ return; }
  finishing = true;
  listening = false;
  showRec(false);
  fabState(false);
  if(nativeVoice){ try{ nativeVoice.stop(); }catch(e){} }
  else if(rec){ try{ rec.stop(); }catch(e){} }
  setTimeout(function(){ finishing = false; }, 300);
  if(err){ FL.log && FL.log("E", "voice: stopVoice error " + err); FL.toast && FL.toast(err); return; }
  var text = voiceFinal.trim();
  if(!text){ FL.log && FL.log("W", "voice: stopVoice empty result"); FL.toast && FL.toast("Ничего не расслышал"); return; }
  FL.log && FL.log("I", "voice: recognized '" + text + "'");
  FL.applyVoice && FL.applyVoice(text);
}
function speakText(text){
  try{
    if(window.speechSynthesis && window.SpeechSynthesisUtterance){
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "ru-RU";
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  }catch(err){}
}
function showVoiceAnswer(text){
  FL.el("voiceAnswerText").textContent = text;
  var d = FL.el("voiceAnswerDialog");
  if(d.showModal) d.showModal(); else d.setAttribute("open", "");
  speakText(text);
}
function voiceSummary(){
  var s = FL.analyze.ownershipStats();
  var a = FL.analyze.analyze();
  var parts = [];
  parts.push("Расход " + (a.avg === null ? "ещё не рассчитан" : FL.fmt(a.avg, 2) + " литра на сто километров"));
  parts.push("Заправки на " + FL.fmt(s.fuel, 0) + " рублей");
  if(s.other > 0) parts.push("прочие расходы " + FL.fmt(s.other, 0) + " рублей");
  parts.push("итого " + FL.fmt(s.total, 0) + " рублей");
  if(s.perKm !== null) parts.push("цена километра " + FL.fmt(s.perKm, 2) + " рубля");
  showVoiceAnswer(parts.join(". ") + ".");
}
function voiceReminders(){
  var a = FL.analyze.analyze();
  var list = FL.store.activeReminders().filter(function(r){ return FL.analyze.reminderStatus(r, a).level > 0; });
  if(!list.length){ showVoiceAnswer("Ближайших сроков нет."); return; }
  showVoiceAnswer("Скоро: " + list.map(function(r){ return r.title + " — " + FL.analyze.reminderStatus(r, a).text; }).join("; ") + ".");
}
function applyVoice(text){
  var low = String(text).toLowerCase();
  if(/сколько.*(потрат|расход|стоил)|отч[её]т|сводк/.test(low)){ FL.log && FL.log("I", "voice: command summary"); voiceSummary(); return; }
  if(/когда.*(масло|техобслуж|страховк|налог|замен)|напомин/.test(low)){ FL.log && FL.log("I", "voice: command reminders"); voiceReminders(); return; }
  var p = FL.parse.parseFill(text);
  FL.log && FL.log("I", "voice: parsed {" + "odo=" + p.odo + ", vol=" + p.vol + ", cost=" + p.cost + ", ppl=" + p.ppl + ", fuel=" + p.fuel + ", full=" + p.full + "}");
  var odo = p.odo;
  var ppl = p.ppl !== null ? p.ppl : (p.vol ? (p.cost !== null ? p.cost / p.vol : null) : null);
  if(odo !== null || p.vol !== null){
    FL.openWizard && FL.openWizard({
      odo: odo,
      vol: p.vol,
      fuel: p.fuel || FL.lastFuel() || "АИ-95",
      ppl: ppl,
      full: p.full === null ? true : p.full
    });
    FL.log && FL.log("I", "voice: wizard opened with odo=" + odo + " vol=" + p.vol + " ppl=" + ppl + " fuel=" + (p.fuel || FL.lastFuel() || "АИ-95"));
    FL.toast && FL.toast("Проверьте данные и нажмите «Сохранить»");
  }else{
    FL.openWizard && FL.openWizard({});
    FL.log && FL.log("W", "voice: nothing parsed, wizard opened empty");
    FL.toast && FL.toast("Не разобрал фразу — заполните вручную");
  }
}

window.__voiceOnStart = function(){ FL.log && FL.log("I", "voice: native started"); listening = true; };
window.__voiceOnResult = function(text, isFinal){
  text = text || "";
  if(isFinal) voiceFinal += text + " ";
  FL.log && FL.log("I", "voice: native result final=" + !!isFinal + " '" + text + "'");
  setRecText((voiceFinal + (isFinal ? "" : text)).trim());
};
window.__voiceOnEnd = function(){ FL.log && FL.log("I", "voice: native end"); stopVoice(); };
window.__voiceOnError = function(code){
  if(code === "6" || code === "7" || code === "8"){ return; }
  FL.log && FL.log("E", "voice: native error code=" + code);
  stopVoice(FL.VOICE_ERRORS[String(code)] || "Распознавание не сработало");
};

FL.voice = {
  startVoice: startVoice,
  stopVoice: stopVoice,
  showRec: showRec,
  setRecText: setRecText,
  fabState: fabState,
  applyVoice: applyVoice
};
FL.startVoice = startVoice;
FL.stopVoice = stopVoice;
FL.applyVoice = applyVoice;
