import { file, gate, read } from "./scripture.ts";
import { similar } from "../src/engine/practice.ts";
import type { Verse } from "../src/engine/grade.ts";

const { sha256 } = gate(process.env.APPROVED_SCRIPTURE_SHA256);
const verses: Verse[] = read(file);
const neighbors = Object.fromEntries(
  verses.map((verse) => [
    verse.id,
    similar(verse, verses).map(({ id, score }) => ({ id, score })),
  ]),
);
process.stdout.write(JSON.stringify({ sha256, neighbors }) + "\n");
