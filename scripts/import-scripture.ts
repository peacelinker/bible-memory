import { load } from 'cheerio'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  counts,
  decode,
  hash,
  read,
  save,
  sources,
  urls,
  validate,
  type Snapshot,
  type Source,
  type Verse,
} from './scripture.ts'

export function extract(source: Source, chapter: number, bytes: Buffer) {
  const $ = load(decode(bytes))
  const rows: Verse[] = []
  function append(number: string, content: string) {
    const verse = rows.length + 1
    if (number !== String(verse))
      throw Error(`번호 오류 ${chapter}:${number}, 예상 ${verse}`)
    // HTML layout delimiter: at most one ASCII space plus optional HAN line breaks.
    const text = content.replace(
      source === 'HAN' ? / ?(?:\n\n){0,2}$/ : / $/,
      '',
    )
    if (!text || text.trim() !== text)
      throw Error(`${chapter}:${verse} 비정상 절 경계`)
    rows.push({
      id: `${chapter}:${verse}`,
      book: '요한계시록',
      chapter,
      verse,
      translation: 'KRV',
      text,
      sourceVersion: 'HAN 1961',
      verificationStatus: 'UNVERIFIED',
      checksum: hash(text),
    })
  }
  if (source === 'HAN') {
    if (
      !$('b')
        .toArray()
        .some((el) => $(el).text() === '개역한글') ||
      !$('option[value="HAN"][selected]').length ||
      $('.chapNum').text() !== `제 ${chapter} 장` ||
      !$('.titleBg').text().includes(`요한계시록 ${chapter}:`)
    )
      throw Error('대한성서공회 역본·장 오류')
    $('a.comment,div.D2').remove()
    $('.number').each((_, el) => {
      const number = $(el).text().trim()
      const parent = $(el).parent()
      $(el).remove()
      append(number, parent.text())
    })
  } else {
    const credit = $('[class$="_version-copyright"]').text()
    if (
      !$('title').text().includes(`요한계시록 ${chapter} | KRV`) ||
      !credit.includes('Korean Bible Society 1961') ||
      !credit.includes('개역한글') ||
      !$('[data-usfm="REV.' + chapter + '"]').length
    )
      throw Error('YouVersion 역본·장 오류')
    // Empty paragraph markers may repeat a USFM reference without an id.
    $('[data-usfm]:not([id])').each((_, el) => {
      if ($(el).attr('data-usfm') !== 'REV.' + chapter && $(el).text() !== '')
        throw Error('USFM 절 식별자 누락')
    })
    $('[data-usfm][id]').each((_, el) => {
      const number = $(el).find('[class$="_label"]').text()
      const id = `REV.${chapter}.${number}`
      if ($(el).attr('data-usfm') !== id || $(el).attr('id') !== id)
        throw Error('USFM 번호 오류')
      append(number, $(el).find('[class$="_content"]').text())
    })
  }
  if (rows.length !== counts[chapter - 1])
    throw Error(`${source} ${chapter}장 절 수 오류`)
  return rows
}

async function snapshot(source: Source, chapter: number, download: boolean) {
  const path = `data/raw/${source}/${chapter}.html`
  if (
    download &&
    (process.argv.includes('--refresh') || !existsSync(path + '.json'))
  ) {
    const errors: string[] = []
    for (const url of urls(source, chapter)) {
      try {
        const response = await fetch(url, {
          redirect: 'error',
          signal: AbortSignal.timeout(25000),
        })
        if (!response.ok) throw Error('HTTP ' + response.status)
        const bytes = Buffer.from(await response.arrayBuffer())
        extract(source, chapter, bytes)
        mkdirSync('data/raw/' + source, { recursive: true })
        writeFileSync(path, bytes)
        save(path + '.json', {
          source,
          chapter,
          url,
          retrievedAt: new Date().toISOString(),
          sha256: hash(bytes),
        })
        break
      } catch (error) {
        errors.push(url + ' ' + error)
      }
    }
    if (errors.length === urls(source, chapter).length)
      throw Error(errors.join('\n'))
  }
  const meta: Snapshot = read(path + '.json')
  const bytes = readFileSync(path)
  if (
    meta.source !== source ||
    meta.chapter !== chapter ||
    !urls(source, chapter).includes(meta.url) ||
    meta.sha256 !== hash(bytes) ||
    !Number.isFinite(Date.parse(meta.retrievedAt))
  )
    throw Error(path + ' 스냅샷 검증 실패')
  return { meta, rows: extract(source, chapter, bytes) }
}

export async function collect(download = false) {
  const snapshots: Snapshot[] = []
  const records: Record<Source, Verse[]> = { HAN: [], YouVersion: [] }
  for (let chapter = 1; chapter <= 22; chapter++) {
    const results = await Promise.all(
      sources.map((source) => snapshot(source, chapter, download)),
    )
    for (const { meta, rows } of results) {
      snapshots.push(meta)
      records[meta.source].push(...rows)
    }
  }
  for (const source of sources) {
    const errors = validate(records[source], 'UNVERIFIED')
    if (errors.length) throw Error(source + ' ' + errors.join('\n'))
  }
  return { snapshots, ...records }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { snapshots } = await collect(true)
  console.log(`${snapshots.length}개 스냅샷 수집 및 구조 확인 완료`)
}
