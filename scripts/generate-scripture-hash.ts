import { readFileSync } from 'node:fs'
import { file, hash } from './scripture.ts'
console.log(hash(readFileSync(file)))
