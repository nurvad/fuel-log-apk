/* test/parse.test.js — разбор голосовых/текстовых фраз: цена, газ, объёмы.
   Запуск: node test/parse.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/parse.js");

var FL = global.FL;
FL.store = { activeList: function(){ return []; } };

var P = FL.parse;

/* P-1: «по 95 рублей» — цена, а не марка АИ-95 */
var p1 = P.parseFill("40 литров по 95 рублей");
assert.equal(p1.vol, 40);
assert.equal(p1.ppl, 95);
assert.equal(p1.cost, 3800);
assert.notEqual(p1.fuel, "АИ-95");

/* P-2: «Газпромнефть» не считается газом */
var p2 = P.parseFill("Газпромнефть 40 литров 95-й полный");
assert.equal(p2.fuel, "АИ-95");
assert.equal(p2.vol, 40);

var p3 = P.parseFill("Газпромнефть 40 литров полный");
assert.equal(p3.fuel, null);

/* P-3: газ в явных формах распознаётся */
var p4 = P.parseFill("40 литров газа");
assert.equal(p4.fuel, "Газ");
var p5 = P.parseFill("залил 30 литров газом");
assert.equal(p5.fuel, "Газ");

/* P-4: два вида топлива по-прежнему разводятся по объёмам */
var p6 = P.parseFill("40 литров 95-го и 30 литров газа");
assert.equal(p6.fuel, "АИ-95");
assert.equal(p6.vol, 40);
assert.equal(p6.fuel2, "Газ");
assert.equal(p6.vol2, 30);

var p7 = P.parseFill("95-й 40 литров, 92-й 30 литров");
assert.equal(p7.fuel, "АИ-95");
assert.equal(p7.vol, 40);
assert.equal(p7.fuel2, "АИ-92");
assert.equal(p7.vol2, 30);

var p8 = P.parseFill("аи 95 40 литров газа 30 литров");
assert.equal(p8.fuel, "АИ-95");
assert.equal(p8.vol, 40);
assert.equal(p8.fuel2, "Газ");
assert.equal(p8.vol2, 30);

/* P-5: сумма/цена/объём и число словами */
var q1 = P.parseFill("41 литр, 78 рублей, 45 250");
assert.equal(q1.odo, 45250);
assert.equal(q1.vol, 41);
assert.equal(q1.ppl, 78);
assert.equal(q1.cost, 3198);

var q2 = P.parseFill("сорок один, семьдесят восемь");
assert.equal(q2.vol, 41);
assert.equal(q2.ppl, 78);
assert.equal(q2.cost, 3198);

var q3 = P.parseFill("78 рублей 77 копеек, 27 литров");
assert.equal(q3.vol, 27);
assert.equal(Math.round(q3.ppl * 100) / 100, 78.77);
assert.equal(Math.round(q3.cost * 100) / 100, 2126.79);

var q4 = P.parseFill("60 кВт·ч по 12,5 за кВт·ч");
assert.equal(q4.vol, 60);
assert.equal(q4.fuel, "КВт·ч");
assert.equal(q4.ppl, 12.5);
assert.equal(q4.cost, 750);

var q5 = P.parseFill("200 л");
assert.equal(q5.vol, 200);
var q6 = P.parseFill("250 л");
assert.equal(q6.vol, null);
assert.equal(q6.ppl, 250);

var q7 = P.parseFill("52 000 35 2800");
assert.equal(q7.odo, 52000);
assert.equal(q7.vol, 35);
assert.equal(q7.cost, 2800);
assert.equal(q7.ppl, 80);

/* P-6: даты словами и числом; ISO-дата parseFill не разбирает */
var fixedNow = new Date(2026, 11, 20, 12, 0, 0);
var d1 = P.parseDateText("вчера", fixedNow);
assert.ok(d1 instanceof Date);
assert.equal(d1.getFullYear(), 2026);
assert.equal(d1.getMonth(), 11);
assert.equal(d1.getDate(), 19);
var d2 = P.parseDateText("12.12.2026", fixedNow);
assert.ok(d2 instanceof Date);
assert.equal(d2.getFullYear(), 2026);
assert.equal(d2.getMonth(), 11);
assert.equal(d2.getDate(), 12);
var isoFill = P.parseFill("2026-12-12");
assert.ok(!(isoFill.date instanceof Date) || isoFill.date.getDate() !== 12 || isoFill.date.getFullYear() !== 2026);

/* P-7: дизель и газ */
var q8 = P.parseFill("40 литров дизеля");
assert.equal(q8.fuel, "ДТ");
assert.equal(q8.vol, 40);

/* P-8 (P5.0): «95 кВт·ч» — энергия, а не марка АИ-95 */
var q9 = P.parseFill("95 кВт·ч");
assert.equal(q9.fuel, "КВт·ч");
assert.equal(q9.vol, 95);

console.log("parse tests: OK");
