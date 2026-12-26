import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

export const counts = [
  20, 29, 22, 11, 14, 17, 17, 13, 21, 11, 19, 17, 18, 20, 8, 21, 18, 24, 21, 15,
  27, 21,
]
export const expected = counts.flatMap((n, i) =>
  Array.from({ length: n }, (_, j) => ({
    id: `${i + 1}:${j + 1}`,
    chapter: i + 1,
    verse: j + 1,
  })),
)
export const file = 'data/verified/revelation.krv.json'
export const credit = '성경전서 개역한글판 © 대한성서공회 1961'
export const sources = ['HAN', 'YouVersion'] as const
export type Source = (typeof sources)[number]
export type Snapshot = {
  source: Source
  chapter: number
  url: string
  retrievedAt: string
  sha256: string
}
export type Verse = {
  id: string
  book: string
  chapter: number
  verse: number
  translation: string
  text: string
  sourceVersion: string
  verificationStatus:
    'UNVERIFIED' | 'MATCHED' | 'CONFLICT' | 'REVIEW_REQUIRED' | 'VERIFIED'
  checksum: string
}

export function hash(input: string | Buffer) {
  return createHash('sha256').update(input).digest('hex')
}
export function decode(bytes: Buffer) {
  const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (s.includes('�')) throw Error('UTF-8 대체문자 발견')
  return s
}
export function read(path: string) {
  return JSON.parse(decode(readFileSync(path)))
}
export function save(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}
export function urls(source: Source, c: number) {
  if (source === 'YouVersion')
    return ['ko/', ''].map(
      (lang) => `https://www.bible.com/${lang}bible/88/REV.${c}.KRV`,
    )
  return [
    'linkBible=BHANrev' + String(c).padStart(3, '0') + '001',
    `book=rev&chap=${c}&sec=1&version=HAN`,
    `version=HAN&book=rev&chap=${c}&sec=1`,
    `version=HAN&book=rev&chap=${c}`,
    `book=rev&chap=${c}&version=HAN`,
  ].map((q) => 'https://www.bskorea.or.kr/bible/korbibReadpage.php?' + q)
}

export function validate(
  rows: Verse[],
  status: Verse['verificationStatus'] = 'VERIFIED',
) {
  const errors: string[] = []
  if (!Array.isArray(rows)) return ['배열 형식 오류']
  if (rows.length !== expected.length)
    errors.push(`절 수 오류 ${rows.length}/404`)
  const seen = new Set<string>()
  rows.forEach((r, i) => {
    const ref = expected[i]
    if (!r || typeof r !== 'object') {
      errors.push(`행 ${i + 1} 형식 오류`)
      return
    }
    if (
      !ref ||
      ref.id !== r.id ||
      ref.chapter !== r.chapter ||
      ref.verse !== r.verse
    )
      errors.push(`행 ${i + 1} 번호 또는 순서 오류 ${r.id}`)
    if (seen.has(r.id)) errors.push(`${r.id} 중복`)
    seen.add(r.id)
    if (
      r.book !== '요한계시록' ||
      r.translation !== 'KRV' ||
      r.sourceVersion !== 'HAN 1961'
    )
      errors.push(`${r.id} 책 또는 역본 오류`)
    if (r.verificationStatus !== status) errors.push(`${r.id} 상태 오류`)
    if (
      typeof r.text !== 'string' ||
      r.text.trim() !== r.text ||
      !/[가-힣]/u.test(r.text) ||
      /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}�<>]/u.test(r.text)
    )
      errors.push(`${r.id} 본문 또는 인코딩 오류`)
    else if (hash(r.text) !== r.checksum) errors.push(`${r.id} 체크섬 오류`)
  })
  for (const ref of expected)
    if (!seen.has(ref.id)) errors.push(`${ref.id} 누락`)
  return errors
}

// Unicode code points, minimum edit distance. Offsets refer to the unmodified inputs.
export function diff(left: string, right: string) {
  const a = Array.from(left),
    b = Array.from(right)
  const costs = Array.from(
    { length: a.length + 1 },
    () => new Uint32Array(b.length + 1),
  )
  for (let i = a.length; i >= 0; i--)
    for (let j = b.length; j >= 0; j--) {
      costs[i][j] =
        i === a.length
          ? b.length - j
          : j === b.length
            ? a.length - i
            : a[i] === b[j]
              ? costs[i + 1][j + 1]
              : 1 +
                Math.min(costs[i + 1][j], costs[i][j + 1], costs[i + 1][j + 1])
    }
  const changes = []
  let i = 0,
    j = 0
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    const next = costs[i][j] - 1
    const type =
      costs[i + 1]?.[j + 1] === next
        ? 'change'
        : costs[i + 1]?.[j] === next
          ? 'drop'
          : 'add'
    changes.push({
      type,
      position: i + 1,
      comparisonPosition: j + 1,
      whitespace: /\s/u.test(
        (type === 'add' ? '' : a[i]) + (type === 'drop' ? '' : b[j]),
      ),
      punctuation: /\p{P}/u.test(
        (type === 'add' ? '' : a[i]) + (type === 'drop' ? '' : b[j]),
      ),
      before: type === 'add' ? '' : a[i],
      after: type === 'drop' ? '' : b[j],
      context: a.slice(Math.max(0, i - 10), i + 11).join(''),
      comparisonContext: b.slice(Math.max(0, j - 10), j + 11).join(''),
    })
    if (type !== 'add') i++
    if (type !== 'drop') j++
  }
  return changes
}
export function compare(primary: Verse[], secondary: Verse[]) {
  const other = new Map<string, string | undefined>()
  for (const row of secondary)
    other.set(row.id, other.has(row.id) ? undefined : row.text)
  const conflicts: {
    id: string
    primary: string
    secondary: string | null
    changes: ReturnType<typeof diff>
    status: string
    evidence: string
  }[] = []
  const verses = primary.map((row): Verse => {
    const text = other.get(row.id)
    if (text !== row.text)
      conflicts.push({
        id: row.id,
        primary: row.text,
        secondary: text ?? null,
        status: text === undefined ? 'REVIEW_REQUIRED' : 'CONFLICT',
        evidence: 'HAN / YouVersion KRV · manifest.json의 같은 장 출처 대조',
        changes: diff(row.text, text ?? ''),
      })
    return {
      ...row,
      verificationStatus:
        text === undefined
          ? 'UNVERIFIED'
          : text === row.text
            ? 'VERIFIED'
            : 'CONFLICT',
    }
  })
  return { verses, conflicts }
}

export function report(verses: Verse[], sha256: string) {
  const verified = verses.filter((r) => r.verificationStatus === 'VERIFIED')
  return {
    total: verses.length,
    expected: expected.length,
    verified: verified.length,
    conflicts: verses.filter((r) => r.verificationStatus === 'CONFLICT').length,
    unverified: verses.filter((r) => r.verificationStatus === 'UNVERIFIED')
      .length,
    errors: validate(verses),
    sha256,
    chapters: counts.map((n, i) => ({
      chapter: i + 1,
      expected: n,
      actual: verses.filter((r) => r.chapter === i + 1).length,
      verified: verified.filter((r) => r.chapter === i + 1).length,
    })),
  }
}

export function gate(approved: string | undefined) {
  const sha256 = hash(readFileSync(file))
  if (sha256 !== approved)
    throw Error('APPROVED_SCRIPTURE_SHA256 미설정 또는 불일치')
  const verses = read(file)
  const errors = validate(verses)
  if (errors.length) throw Error(errors.join('\n'))
  const actual = report(verses, sha256)
  if (
    actual.total !== 404 ||
    actual.verified !== 404 ||
    actual.conflicts ||
    actual.unverified ||
    !isDeepStrictEqual(actual, read('data/verification-report.json')) ||
    !isDeepStrictEqual([], read('data/conflicts.json'))
  )
    throw Error('검증 보고서 또는 충돌 목록 오류')
  const m = read('data/manifest.json')
  if (
    m.sha256 !== sha256 ||
    m.credit !== credit ||
    m.file !== file ||
    m.translation !== 'KRV' ||
    m.total !== 404 ||
    !Array.isArray(m.snapshots) ||
    m.snapshots.length !== 44
  )
    throw Error('manifest 오류')
  for (const source of sources)
    for (let chapter = 1; chapter <= 22; chapter++) {
      const s = m.snapshots.find(
        (item: Snapshot) => item.source === source && item.chapter === chapter,
      )
      if (
        !s ||
        !urls(source, chapter).includes(s.url) ||
        !/^[0-9a-f]{64}$/.test(s.sha256) ||
        !Number.isFinite(Date.parse(s.retrievedAt))
      )
        throw Error(`${source} ${chapter}장 출처 오류`)
    }
  return actual
}
