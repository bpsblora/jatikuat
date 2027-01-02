import assert from "node:assert/strict";
import { publishable } from "./landmark-privacy.mjs";

for (const [name, category, expected] of [
  ["Masjid Agung", "", true],
  ["Rumah Makan Jati", "", true],
  ["Nonna Coffee House", "Kedai Kopi", true],
  ["OMAH BAKSO", "Restoran Bakso", true],
  ["Omah Bakso", "", false],
  ["Omah Bakso", "Komplek perumahan", false],
  ["Omah Bakso", "Klinik Perawatan Kulit", false],
  ["Rumah_Pak_X", "Restoran", false],
  ["Rumah Pak X Coffee House", "Kafe", false],
  ["Omah X", "Hotel", false],
  ["Pak X", "Toko", false],
  ["Kedai 0812-3456-7890", "Kafe", false],
  ["Toko a@example.org", "Toko", false],
]) {
  assert.equal(publishable(name, category), expected, name);
}
