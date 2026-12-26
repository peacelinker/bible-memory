import { collect } from './import-scripture.ts'
const { HAN, YouVersion } = await collect()
console.log(
  `구조 검사 통과 · 대한성서공회 ${HAN.length}절 · YouVersion ${YouVersion.length}절`,
)
