import { collect } from "./import-scripture.ts";
import { compare, read, file, hash, validate } from "./scripture.ts";
import { readFileSync } from "node:fs";
import { deepStrictEqual } from "node:assert";
const { HAN, YouVersion, snapshots } = await collect();
const saved = read(file),
  manifest = read("data/manifest.json");
deepStrictEqual(hash(readFileSync(file)), manifest.sha256);
deepStrictEqual(validate(saved), []);
for (const s of snapshots)
  deepStrictEqual(
    s,
    manifest.snapshots.find(
      (v: typeof s) => s.source === v.source && v.chapter === s.chapter,
    ),
  );
for (const rows of [HAN, YouVersion]) {
  const { conflicts } = compare(rows, saved);
  deepStrictEqual(
    conflicts.map((x) => x.id),
    [],
  );
}
console.log("HAN · YouVersion · KRV", saved.length, "절 일치", manifest.sha256);
