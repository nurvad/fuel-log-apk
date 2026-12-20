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

console.log("parse tests: OK");
