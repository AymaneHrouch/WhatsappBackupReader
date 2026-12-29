const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

function loadApp(format, zipEnabled = true) {
  const input = { addEventListener() {} };
  const elements = { input, "download-link": {} };
  if (zipEnabled) elements.zipInput = input;
  const context = vm.createContext({
    document: { getElementById: (id) => elements[id] || null },
    prompt: (_, current) => (current === "file attached" ? current : format),
    anchorme: require("../js/anchorme.js"),
  });
  vm.runInContext(readFileSync(join(__dirname, "../js/app.js"), "utf8"), context);
  if (format) vm.runInContext("setFormat()", context);
  return vm.runInContext("convertFile", context);
}

test("the text converter loads without the optional ZIP input", () => {
  assert.equal(typeof loadApp(undefined, false), "function");
});

test("bracketed timestamps with seconds separate messages without a dash", () => {
  const convert = loadApp();
  const html = convert([
    "[03-02-2019 02:31:38] Alice: First",
    "[03-02-2019 02:31:40] Bob: Second: extra - text",
    "continued",
    "[03-02-2019 02:31:43] Alice: Third",
  ].join("\r\n"));
  assert.equal(html.match(/class="container /g).length, 3);
  assert.match(html, /class="username">Alice<\/div>\s*<div>First<\/div>/);
  assert.match(html, /class="username">Bob<\/div>\s*<div>Second: extra - text<br>continued<\/div>/);
  assert.match(html, /class="date">03-02-2019 02:31:40<\/div>/);
  assert.match(html, /<div>Third<\/div>/);
});

test("the footer accepts a custom seconds format with or without brackets", () => {
  for (const format of ["DD/MM/YYYY, HH:mm:ss", "[DD/MM/YYYY, HH:mm:ss]"]) {
    const convert = loadApp(format);
    const html = convert("[03/02/2019, 14:31:38] Alice: First\n[03/02/2019, 14:31:40] Bob: Second");
    assert.equal(html.match(/class="container /g).length, 2);
    assert.match(html, /class="date">03\/02\/2019, 14:31:40<\/div>/);
    assert.match(html, /class="username">Bob<\/div>/);
  }
});

test("legacy exports retain optional AM/PM, system notices and attachments", () => {
  const convert = loadApp();
  const html = convert("3/2/19, 2:31 AM - Notice\n3/2/19, 14:32 - Alice: photo.jpg (file attached)");
  assert.equal(html.match(/class="container /g).length, 2);
  assert.match(html, /Notice/);
  assert.match(html, /<img src="photo.jpg">/);
  assert.doesNotMatch(html, /undefined/);
});

test("custom punctuation is literal and a second colon stays in the message", () => {
  const convert = loadApp("DD.MM.YYYY à HH:mm:ss");
  const html = convert("3.2.2019 à 14:32:10 - Alex - B: Part: one\n3/2/2019 à 14:32:20 - still text");
  assert.equal(html.match(/class="container /g).length, 1);
  assert.match(html, /class="username">Alex - B<\/div>/);
  assert.match(html, /Part: one<br>3\/2\/2019 à 14:32:20 - still text/);
});
