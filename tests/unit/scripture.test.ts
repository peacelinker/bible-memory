import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  compare,
  decode,
  diff,
  expected,
  gate,
  hash,
  validate,
  type Verse,
} from '../../scripts/scripture.ts'

function rows(): Verse[] {
  return expected.map((ref) => ({
    ...ref,
    book: '요한계시록',
    translation: 'KRV',
    sourceVersion: 'HAN 1961',
    text: '가 나',
    verificationStatus: 'VERIFIED',
    checksum: hash('가 나'),
  }))
}

describe('본문 검증', () => {
  it('22장 404절의 장별 순서와 메타데이터, 체크섬을 검사한다', () => {
    const records = rows()
    expect(records).toHaveLength(404)
    expect(validate(records)).toEqual([])
    records[0] = { ...records[1] }
    records[2].translation = 'NKRV'
    records[3].text += '!'
    records[4].verificationStatus = 'UNVERIFIED'
    records[5].id = '1:0'
    const errors = validate(records).join(' ')
    for (const word of ['중복', '누락', '역본', '체크섬', '상태', '번호'])
      expect(errors).toContain(word)
  })
  it('잘못된 UTF-8과 대체문자를 거부한다', () => {
    expect(() => decode(Buffer.from([0xc0, 0xaf]))).toThrow()
    expect(() => decode(Buffer.from('�'))).toThrow()
  })
  it('유니코드 문자 기준으로 공백과 문장부호, 추가·삭제·변경을 찾는다', () => {
    const changes = diff('😀가 나.다', '😀가나!다?')
    expect(changes.map((d) => [d.type, d.position, d.before, d.after])).toEqual(
      [
        ['drop', 3, ' ', ''],
        ['change', 5, '.', '!'],
        ['add', 7, '', '?'],
      ],
    )
    expect(changes[0].context).toContain('가 나')
    expect(diff('가', '가')).not.toHaveLength(0)
  })
  it('대조 불일치 시 원문을 교정하지 않는다', () => {
    const a = rows(),
      b = rows()
    b[0].text = '가  나'
    b[0].checksum = hash(b[0].text)
    const result = compare(a, b)
    expect(result.conflicts[0].id).toBe('1:1')
    expect(result.verses[0].text).toBe('가 나')
    expect(result.verses[0].verificationStatus).toBe('CONFLICT')
  })
  it('검토된 파일 해시가 없거나 다르면 배포를 중지한다', () => {
    const sha = hash(readFileSync('data/verified/revelation.krv.json'))
    expect(() => gate('')).toThrow(/APPROVED_SCRIPTURE_SHA256/)
    expect(() => gate('0'.repeat(64))).toThrow(/APPROVED_SCRIPTURE_SHA256/)
    expect(() => gate(sha)).not.toThrow()
  })
})
describe('검증 누락 방지', () => {
  it('대조 자료에서 번호가 중복된 절을 일치로 판정하지 않는다', () => {
    const second = rows()
    second[1] = { ...second[0] }
    const result = compare(rows(), second)
    expect(result.verses[0].verificationStatus).toBe('UNVERIFIED')
    expect(result.verses[1].verificationStatus).toBe('UNVERIFIED')
  })
  it('체크섬을 다시 계산해도 절 앞뒤 공백이나 깨진 문자를 거부한다', () => {
    for (const text of [
      ' 가 나',
      '가 나 ',
      '가�나',
      '가\u200b나',
      '가\t나',
      '가\u2028나',
    ]) {
      const records = rows()
      records[0] = { ...records[0], text, checksum: hash(text) }
      expect(validate(records)).not.toHaveLength(0)
    }
  })
})
import { extract } from '../../scripts/import-scripture.ts'

it('USFM 번호가 없는 비어 있지 않은 절 조각을 그냥 건너뛰지 않는다', () => {
  const fixture = Buffer.from(
    '<title>요한계시록 15 | KRV</title><div class="x_version-copyright">Korean Bible Society 1961 개역한글</div>' +
      '<div data-usfm="REV.15">' +
      Array.from(
        { length: 8 },
        (_, i) =>
          `<span id="REV.15.${i + 1}" data-usfm="REV.15.${i + 1}"><span class="x_label">${i + 1}</span><span class="x_content">시험용  문자열</span></span>`,
      ).join('') +
      '<span data-usfm="REV.15.9"><span class="x_content">누락된 시험 조각</span></span></div>',
  )
  expect(() => extract('YouVersion', 15, fixture)).toThrow(/USFM/)
})
