import { gate } from './scripture.ts'
const result = gate(process.env.APPROVED_SCRIPTURE_SHA256)
console.log(`검증 통과 · ${result.verified}/404절 · SHA-256 ${result.sha256}`)
