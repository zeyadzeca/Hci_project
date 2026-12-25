const test = require("node:test");
const assert = require("node:assert/strict");
const { csvCell, htmlEscape } = require("../utils/export");
const auth = require("../services/authService");

test("csv cells quote commas and neutralize formulas", () => {
  assert.equal(csvCell("Food, rent"), '"Food, rent"');
  assert.equal(csvCell('=HYPERLINK("bad")'), `"'=HYPERLINK(""bad"")"`);
  assert.equal(csvCell(null), '""');
});

test("html escape blocks markup", () => {
  assert.equal(htmlEscape(`<img src=x onerror="alert(1)">`), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("forgot password does not issue a token without SMTP", async () => {
  await assert.rejects(() => auth.forgotPassword("person@example.com"), /secure email delivery/);
});
