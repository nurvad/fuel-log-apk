/* parse.js — разбор текста и голосовых фраз: числа словами, даты, заправка */
"use strict";

window.FL = window.FL || {};

function normalizeText(t){
  return String(t).toLowerCase().replace(/ё/g, "е").replace(/\u00a0/g, " ");
}
var NUM_WORDS = {
  "ноль":0,"нуль":0,"один":1,"одна":1,"одно":1,"два":2,"две":2,"три":3,"четыре":4,"пять":5,"шесть":6,"семь":7,"восемь":8,"девять":9,
  "десять":10,"одиннадцать":11,"двенадцать":12,"тринадцать":13,"четырнадцать":14,"пятнадцать":15,"шестнадцать":16,"семнадцать":17,"восемнадцать":18,"девятнадцать":19,
  "двадцать":20,"тридцать":30,"сорок":40,"пятьдесят":50,"шестьдесят":60,"семьдесят":70,"восемьдесят":80,"девяносто":90,
  "сто":100,"двести":200,"триста":300,"четыреста":400,"пятьсот":500,"шестьсот":600,"семьсот":700,"восемьсот":800,"девятьсот":900
};
var THOUSANDS = {"тысяча":1,"тысячи":1,"тысяч":1,"тысячу":1};
function isNumWord(w){
  var clean = w.replace(/[.,;:!?()«»"]/g, "");
  return NUM_WORDS[clean] !== undefined || THOUSANDS[clean] !== undefined || clean === "запятая";
}
function intFromWords(words){
  var total = 0, cur = 0;
  words.forEach(function(w){
    if(THOUSANDS[w]){ total += (cur || 1) * 1000; cur = 0; }
    else if(NUM_WORDS[w] !== undefined){ cur += NUM_WORDS[w]; }
  });
  return total + cur;
}
function wordsToNumber(words){
  var idx = words.indexOf("запятая");
  if(idx > 0 && idx < words.length - 1){
    return intFromWords(words.slice(0, idx)) + "." + intFromWords(words.slice(idx + 1));
  }
  return String(intFromWords(words));
}
function convertNumbers(text){
  var tokens = text.match(/\s+|\S+/g);
  if(!tokens) return text;
  var out = [];
  for(var i = 0; i < tokens.length; i++){
    if(!/^\s+$/.test(tokens[i]) && isNumWord(tokens[i])){
      var words = [], end = i, j = i;
      while(j < tokens.length){
        if(/^\s+$/.test(tokens[j])){ j++; continue; }
        if(!isNumWord(tokens[j])) break;
        var clean = tokens[j].replace(/[«»"()]/g, "");
        words.push(clean.replace(/[.,;:!?]/g, ""));
        end = j;
        var terminated = /[,;.!?]$/.test(clean);
        j++;
        if(terminated) break;
      }
      out.push(wordsToNumber(words));
      i = end;
    }else{
      out.push(tokens[i]);
    }
  }
  return out.join("");
}
function mergeThousands(t){
  var prev;
  do{
    prev = t;
    t = t.replace(/(^|[^\d.,-])(\d{1,3})[ \u2009](\d{3})(?![\d.,-])/g, "$1$2$3");
    t = t.replace(/(^|[^\d.,-])(\d{1,3})[,.](\d{3})(?![\d.,-])/g, "$1$2$3");
    t = t.replace(/(^|[^\d.,])(\d{1,3})-(\d{3})(?![\d.,])/g, "$1$2$3");
  }while(t !== prev);
  return t;
}
function parseDateText(text, now){
  var d;
  if(/позавчера/.test(text)){
    d = new Date(now.getTime()); d.setDate(d.getDate() - 2); return d;
  }
  if(/вчера/.test(text)){
    d = new Date(now.getTime()); d.setDate(d.getDate() - 1); return d;
  }
  var m = text.match(/(?:^|[^\d])(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/);
  if(m){
    var day = parseInt(m[1], 10), mon = parseInt(m[2], 10);
    var year = m[3] ? parseInt(m[3], 10) : now.getFullYear();
    if(year < 100) year += 2000;
    if(day >= 1 && day <= 31 && mon >= 1 && mon <= 12){
      var dt = new Date(year, mon - 1, day, now.getHours(), now.getMinutes());
      if(!isNaN(dt.getTime()) && dt.getDate() === day) return dt;
    }
  }
  return now;
}

function speakFuelNames(t){
  return t
    .replace(/девяносто[\s-]*(пят[а-я]*|пять)(?![а-я])/g, "аи-95")
    .replace(/девяносто[\s-]*(восьм[а-я]*)(?![а-я])/g, "аи-98")
    .replace(/девяносто[\s-]*(втор[а-я]*)(?![а-я])/g, "аи-92")
    .replace(/(\bаи[\s-]*)?сот[а-я]*\b/g, "аи-100");
}

function parseFill(raw){
  var text = mergeThousands(convertNumbers(speakFuelNames(normalizeText(raw))));
  var now = new Date();
  var res = {date: parseDateText(text, now), vol:null, odo:null, cost:null, ppl:null, fuel:null, full:null, raw:text};
  var fuelSpan = null;
  for(var fi = 0; fi < FL.FUELS.length; fi++){
    var fm = text.match(FL.FUELS[fi].re);
    if(fm){
      res.fuel = FL.FUELS[fi].label;
      fuelSpan = [fm.index, fm.index + fm[0].length];
      break;
    }
  }
  if(/(не\s*полн|неполн|частичн|пол\s*бака|полбака|не\s*до\s*полн)/.test(text)) res.full = false;
  else if(/(полн|до\s*полн|под\s*пробку|полный\s*бак)/.test(text)) res.full = true;

  var numRe = /(\d+(?:[.,]\d+)?)/g, m, nums = [];
  while((m = numRe.exec(text))){
    if(fuelSpan && m.index >= fuelSpan[0] && m.index < fuelSpan[1]) continue;
    var val = parseFloat(m[0].replace(",", "."));
    if(!isFinite(val)) continue;
    var after = text.slice(m.index + m[0].length, m.index + m[0].length + 18).replace(/^\s+/, "");
    var before = text.slice(Math.max(0, m.index - 18), m.index);
    var role = null;
    if(/^за\s+литр|^₽\s*\/\s*л|^р\s*\/\s*л|^\/\s*л/.test(after)) role = "ppl";
    else if(/^(л|литр|литра|литров|л\.)(?![а-я])/.test(after) && val <= 200) role = "vol";
    else if(/^(р|руб|руб\.|рублей|рубля|₽)(?![а-я])/.test(after)) role = "money";
    else if(/^(км|km)(?![а-я])/.test(after)) role = "odo";
    else if(/(пробег|одометр|спидометр|показани[ея]|общий|пробегу)\s*[:\-]?\s*$/.test(before)) role = "odo";
    else if(/(по|цена|стоимость\s*литра)\s*$/.test(before)) role = "ppl";
    else if(/(на|за|итого|сумма|заплатил|отдал|стоило)\s*$/.test(before)) role = "cost";
    nums.push({val: val, role: role, idx: m.index});
  }

  var pick = function(role){
    for(var i = 0; i < nums.length; i++) if(nums[i].role === role) return nums[i].val;
    return null;
  };
  var hasExplicitMoney = nums.some(function(n){ return n.role === "money"; });
  res.vol = pick("vol");
  res.cost = pick("cost");
  res.ppl = pick("ppl");
  res.odo = pick("odo");

  nums.forEach(function(n){
    if(n.role !== "money") return;
    if(n.val <= 500){
      if(res.ppl === null) res.ppl = n.val;
      else if(res.cost === null) res.cost = n.val;
    }else if(res.cost === null){
      res.cost = n.val;
    }
  });

  var km = text.match(/(?:залил|залито|заправил\w*|вошло|объем|объём|количество)\D{0,12}(\d+(?:[.,]\d+)?)/);
  if(res.vol === null && km) res.vol = parseFloat(km[1].replace(",", "."));
  var kmo = text.match(/(?:пробег|одометр|спидометр)\D{0,12}(\d+(?:[.,]\d+)?)/);
  if(res.odo === null && kmo) res.odo = parseFloat(kmo[1].replace(",", "."));
  var kmc = text.match(/(?:на|за|заплатил|отдал|стоимость|сумма|итого|чек)\D{0,12}(\d+(?:[.,]\d+)?)/);
  if(res.cost === null && kmc) res.cost = parseFloat(kmc[1].replace(",", "."));

  var maxOdo = null;
  FL.store.activeList().forEach(function(e){ if(e.odo !== null && (maxOdo === null || e.odo > maxOdo)) maxOdo = e.odo; });

  var rest = nums.filter(function(n){ return !n.role; }).sort(function(a, b){ return b.val - a.val; });
  rest.forEach(function(n){
    if(res.odo === null && n.val >= 8000){ res.odo = n.val; return; }
    var looksOdo = n.val >= 800 && (maxOdo === null || n.val > maxOdo);
    if(res.odo === null && looksOdo){ res.odo = n.val; return; }
    if(hasExplicitMoney){ return; }
    if(res.ppl === null && res.cost === null && n.val >= 20 && n.val <= 500){ res.ppl = n.val; return; }
    if(res.vol === null && n.val > 0 && n.val <= 200){ res.vol = n.val; return; }
    if(res.cost === null){ res.cost = n.val; return; }
  });
  if(res.ppl !== null && res.ppl > 500){
    if(res.cost === null) res.cost = res.ppl;
    res.ppl = null;
  }

  if(res.cost === null && res.ppl !== null && res.vol !== null) res.cost = res.ppl * res.vol;
  if(res.vol !== null && res.cost !== null) res.ppl = res.cost / res.vol;
  if(res.vol !== null && res.ppl !== null && res.cost === null) res.cost = res.ppl * res.vol;

  if(res.vol !== null && (res.vol <= 0 || res.vol > 400)) res.vol = null;
  if(res.odo !== null && (res.odo < 0 || res.odo > 3000000)) res.odo = null;
  if(res.cost !== null && (res.cost <= 0 || res.cost > 200000)) res.cost = null;
  return res;
}

FL.parse = {
  normalizeText: normalizeText,
  parseFill: parseFill,
  parseDateText: parseDateText,
  convertNumbers: convertNumbers
};