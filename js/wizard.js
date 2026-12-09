/* wizard.js — мастер ввода, фото чека, справка «Как писать» */
"use strict";

window.FL = window.FL || {};

function readPhoto(file, cb){
  if(!file || !/^image\//.test(file.type)){ FL.toast("Нужен файл изображения"); return; }
  var reader = new FileReader();
  reader.onload = function(){
    var img = new Image();
    img.onload = function(){
      var max = 1000, w = img.width, h = img.height;
      if(w > h && w > max){ h = Math.round(h * max / w); w = max; }
      else if(h >= w && h > max){ w = Math.round(w * max / h); h = max; }
      try{
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        cb(c.toDataURL("image/jpeg", 0.65));
      }catch(err){ FL.toast("Не удалось обработать фото"); }
    };
    img.onerror = function(){ FL.toast("Не удалось открыть фото"); };
    img.src = reader.result;
  };
  reader.onerror = function(){ FL.toast("Не удалось прочитать файл"); };
  reader.readAsDataURL(file);
}
function openPhoto(src){
  var img = FL.el("photoImage");
  if(!img || !src) return;
  img.src = src;
  var d = FL.el("photoDialog");
  FL.openDialog(d);
}
function helpContent(){
  return '<div class="wiz-body" style="justify-content:flex-start">' +
    '<div class="wiz-v">Как вносить заправку</div>' +
    '<div style="font-size:13.5px;color:var(--ink-2);line-height:1.5">' +
    'Нажмите <b>«+»</b> — откроется пошаговый ввод: пробег, литры, топливо, цена за литр, полный бак или нет. Сумма считается сама.' +
    '<br><br>Удерживайте <b>«+»</b> и говорите одной фразой: «пробег сорок тысяч пятьсот пятнадцать, сорок один литр девяносто пятого, полный, семьдесят восемь рублей». Числа можно словами.' +
    '<br><br>Если что-то не распозналось, откроется тот же пошаговый ввод с подставленными значениями — поправьте и сохраните.' +
    '</div></div>';
}

/* ---- Мастер ввода ---- */
var wiz = {step: 0, data: {odo: null, vol: null, fuel: "АИ-95", ppl: null, full: true, photo: null}};
function openWizard(prefill){
  wiz.data = {odo: null, vol: null, fuel: lastFuel() || "АИ-95", ppl: null, full: true, photo: null};
  if(prefill){
    for(var k in prefill){ if(prefill[k] !== null && prefill[k] !== undefined) wiz.data[k] = prefill[k]; }
  }
  if(!FL.FUEL_COLORS[wiz.data.fuel]){
    wiz.data.fuel = "АИ-95";
  }
  wiz.step = 0;
  wiz.help = false;
  wiz.odoOk = false;
  FL.el("sheetWrap").hidden = false;
  renderWizard();
}
function closeWizard(){ FL.el("sheetWrap").hidden = true; }
function renderWizard(){
  var d = wiz.data, s = wiz.step, html = "";
  var dots = "";
  for(var i = 0; i < 5; i++) dots += '<i class="' + (i <= s ? "on" : "") + '"></i>';
  FL.el("wizDots").innerHTML = dots;

  if(s === 0){
    var lastOdo = FL.analyze.maxOdoValue();
    var odoVal = d.odo !== null ? d.odo : "";
    html = '<div class="wiz-q">Пробег сейчас</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="numeric" step="1" value="' + odoVal + '"><span class="unit">км</span></label>' +
      (lastOdo !== null ? '<div class="wiz-hint">в прошлый раз: ' + FL.fmt(lastOdo) + ' км — поправьте, если больше</div>' : "");
  }else if(s === 1){
    html = '<div class="wiz-q">Сколько залито</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="decimal" step="0.01" value="' + (d.vol !== null ? d.vol : "") + '"><span class="unit">л</span></label>';
  }else if(s === 2){
    html = '<div class="wiz-q">Топливо</div><div class="fuel-grid">' + FL.FUEL_LIST.map(function(f){
      return '<button type="button" class="fuel-opt ' + (d.fuel === f ? "on" : "") + '" data-fuel="' + f + '">' + f + "</button>";
    }).join("") + "</div>";
  }else if(s === 3){
    var sum = (d.ppl !== null && d.vol) ? d.ppl * d.vol : null;
    var pplPrefill = d.ppl !== null ? d.ppl : "";
    html = '<div class="wiz-q">Цена за литр</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="decimal" step="0.01" value="' + (pplPrefill !== null ? pplPrefill : "") + '"><span class="unit">₽/л</span></label>' +
      (sum ? '<div class="wiz-hint">сумма ≈ ' + FL.fmt(Math.round(sum)) + " ₽</div>" : "");
  }else{
    html = '<div class="wiz-q">Бак</div><div class="two-big">' +
      '<button type="button" class="' + (d.full ? "on" : "") + '" data-full="1">Полный</button>' +
      '<button type="button" class="' + (!d.full ? "on" : "") + '" data-full="0">Неполный</button></div>' +
      '<div class="wiz-photo">' +
        '<label class="ghost">Сфотографировать<input type="file" id="wizPhotoCam" accept="image/*" capture="environment" hidden></label>' +
        '<label class="ghost">Из файлов<input type="file" id="wizPhoto" accept="image/*" hidden></label>' +
      '</div>' +
      (d.photo ? '<div class="wiz-hint">Фото чека прикреплено</div><img class="photo-view" style="max-height:150px" src="' + d.photo + '" alt="Фото чека">' : "");
  }
  FL.el("wizBody").innerHTML = html;
  var bindPhoto = function(id){
    var inp = FL.el(id);
    if(!inp) return;
    inp.onchange = function(ev){
      var file = ev.target.files && ev.target.files[0];
      if(!file) return;
      readPhoto(file, function(dataUrl){ wiz.data.photo = dataUrl; FL.log && FL.log("I", "photo: attached chars=" + dataUrl.length); renderWizard(); });
    };
  };
  bindPhoto("wizPhoto");
  bindPhoto("wizPhotoCam");
  FL.el("wizBack").style.visibility = s === 0 ? "hidden" : "visible";
  FL.el("wizNext").textContent = s === 4 ? "Сохранить" : "Далее";
  var inp = FL.el("wizInput");
  if(inp){ setTimeout(function(){ inp.focus(); if(s === 0){ try{ inp.select(); }catch(err){} } }, 80); }
}
function wizNext(){
  var d = wiz.data, s = wiz.step;
  if(wiz.help){ closeWizard(); wiz.help = false; return; }
  if(s === 0){
    var v = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(v) || v <= 0){ FL.log && FL.log("W", "wizard: step0 invalid odo '" + ((FL.el("wizInput") || {}).value) + "'"); FL.toast("Введите пробег"); return; }
    if(FL.analyze.maxOdoValue() !== null && v < FL.analyze.maxOdoValue()){ FL.log && FL.log("W", "wizard: odo " + v + " < last " + FL.analyze.maxOdoValue()); FL.toast("Пробег меньше прошлого (" + FL.fmt(FL.analyze.maxOdoValue()) + " км)"); return; }
    var jump = FL.analyze.maxOdoValue() !== null ? v - FL.analyze.maxOdoValue() : 0;
    if(jump > 3000 && !wiz.odoOk){
      wiz.odoOk = true;
      FL.log && FL.log("W", "wizard: big odo jump " + jump + " km, needs confirm");
      FL.toast("С прошлой заправки " + FL.fmt(jump) + " км — нажмите «Далее» ещё раз, если так и есть");
      return;
    }
    wiz.odoOk = false;
    d.odo = v;
    FL.log && FL.log("I", "wizard: step0 odo=" + v);
  }else if(s === 1){
    var vol = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(vol) || vol <= 0){ FL.log && FL.log("W", "wizard: step1 invalid vol"); FL.toast("Введите литры"); return; }
    d.vol = vol;
    FL.log && FL.log("I", "wizard: step1 vol=" + vol);
  }else if(s === 3){
    var ppl = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(ppl) || ppl <= 0){ FL.log && FL.log("W", "wizard: step3 invalid ppl"); FL.toast("Введите цену за литр"); return; }
    d.ppl = ppl;
    FL.log && FL.log("I", "wizard: step3 ppl=" + ppl);
  }
  if(s < 4){ wiz.step++; renderWizard(); return; }
  FL.saveEntry && FL.saveEntry({
    id: FL.uid(),
    date: FL.isoLocal(new Date()),
    odo: d.odo,
    vol: d.vol,
    fuel: d.fuel,
    full: d.full,
    cost: Math.round(d.ppl * d.vol * 100) / 100,
    photo: FL.store.sanitizePhoto(d.photo)
  });
  FL.log && FL.log("I", "wizard: SAVED odo=" + d.odo + " vol=" + d.vol + " fuel=" + d.fuel + " full=" + d.full + " ppl=" + d.ppl);
  closeWizard();
}
