import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator, parseLocale } from "../src/lib/i18n/messages";

test("Lao translates interface text and leaves unknown names intact", () => {
  const t = createTranslator("lo");
  assert.equal(t("Assistant"), "ຜູ້ຊ່ວຍສອນ");
  assert.equal(t("ROLE-MATH"), "ROLE-MATH");
  assert.equal(t("constructor"), "constructor");
  assert.equal(t("Class ended at 10:00."), "ຈົບຄາບເມື່ອ 10:00.");
  assert.equal(t("Rows {0}–{1}", { 0: 1, 1: 20 }), "ແຖວ 1–20");
  assert.equal(
    t("Confirm arrival for {0}", { 0: "$& <Mali>" }),
    "ຢືນຢັນການມາເຖິງຂອງ $& <Mali>",
  );
});
test("English is the default and unsupported preferences fall back safely", () => {
  for (const value of [undefined, null, "en", "LO", "other"])
    assert.equal(parseLocale(value), "en");
  assert.equal(parseLocale("lo"), "lo");
  assert.equal(createTranslator("en")("Sign in"), "Sign in");
});
