import { readFileSync } from 'node:fs'
import { collect } from './import-scripture.ts'
import { compare, credit, file, hash, report, save } from './scripture.ts'

const { HAN, YouVersion, snapshots } = await collect()
const { verses, conflicts } = compare(HAN, YouVersion)
save(file, verses)
const sha256 = hash(readFileSync(file))
const result = report(verses, sha256)
save('data/manifest.json', {
  file,
  translation: 'KRV',
  credit,
  total: verses.length,
  sha256,
  snapshots,
})
save('data/conflicts.json', conflicts)
save('data/verification-report.json', result)
console.log(
  `일치 ${result.verified}/404 · 충돌 ${result.conflicts} · 미검증 ${result.unverified}`,
)
if (result.errors.length || conflicts.length) process.exitCode = 1
