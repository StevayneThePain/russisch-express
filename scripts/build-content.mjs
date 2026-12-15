/**
 * Baut aus den Quelldateien in content-src/*.txt die Inhalts-JSONs (Wörter, Sätze, Lektionen, Postkarten).
 *
 *   node scripts/build-content.mjs            → schreibt src/content/*.json
 *   node scripts/build-content.mjs --report   → zusätzlich: Wörter in Sätzen, die noch nicht gelernt wurden
 *
 * Von Hand gepflegte Einträge (ohne "gen": 1) bleiben unberührt; erzeugte Einträge werden bei jedem Lauf neu gebaut.
 * Format siehe content-src/README.md. Betonung: Apostroph hinter dem betonten Vokal (ма'ма), wird zu U+0301.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { say } from './say.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'content-src')
const outDir = path.join(root, 'src', 'content')
const report = process.argv.includes('--report')

const readJson = (f) => JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'))
const ACUTE = '́'
const stress = (s) => s.replace(/'/g, ACUTE)
const strip = (s) => s.replace(/́/g, '')
const VOWELS = /[аеёиоуыэюя]/gi

const errors = []
const fail = (msg) => errors.push(msg)

/* ───────────── Quellen lesen ───────────── */

const files = fs.existsSync(srcDir) ? fs.readdirSync(srcDir).filter((f) => f.endsWith('.txt')).sort() : []
const parsed = [] // { station, file }

for (const file of files) {
  const lines = fs.readFileSync(path.join(srcDir, file), 'utf8').split(/\r?\n/)
  let st = null
  let lesson = null
  let dialog = null
  lines.forEach((raw, idx) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const where = `${file}:${idx + 1}`
    const at = line.indexOf(' ')
    const tag = at < 0 ? line : line.slice(0, at)
    const rest = at < 0 ? '' : line.slice(at + 1).trim()
    const cols = rest.split('|').map((c) => c.trim())
    const need = (n) => {
      if (cols.length < n || cols.slice(0, n).some((c) => !c)) fail(`${where}: „${tag}“ braucht ${n} Spalten`)
    }
    switch (tag) {
      case '@station':
        need(3)
        st = { id: cols[0], name: cols[1], ru: stress(cols[2]), theme: cols[3] ?? '', lessons: [], file }
        parsed.push(st)
        lesson = null
        dialog = null
        break
      case '@after':
        if (st) st.after = rest
        break
      case '@intro':
        if (st) st.intro = rest
        break
      case '@boss':
        need(4)
        if (st) st.boss = { name: cols[0], emoji: cols[1], intro: cols[2], win: cols[3] }
        break
      case '@card':
        need(6)
        if (st) st.card = { stationId: st.id, title: cols[0], scene: cols[1], colors: [cols[2], cols[3]], ru: stress(cols[4]), fact: cols[5] }
        break
      case '@lesson':
        need(3)
        if (!st) {
          fail(`${where}: @lesson ohne @station`)
          break
        }
        lesson = { id: cols[0], title: cols[1], bear: cols[2], words: [], phrases: [], where }
        st.lessons.push(lesson)
        dialog = null
        break
      case 'w':
        need(2)
        if (!lesson) fail(`${where}: Wort ohne Lektion`)
        else {
          const flags = cols.slice(2)
          lesson.words.push({
            ru: stress(cols[0]),
            de: cols[1],
            schild: flags.includes('S'),
            say: flags.find((f) => f.startsWith('~'))?.slice(1).trim(),
            where,
          })
        }
        break
      case 'd':
        dialog = rest === '-' ? null : rest
        break
      case 'p':
      case 'A':
      case 'B':
        need(2)
        if (!lesson) fail(`${where}: Satz ohne Lektion`)
        else {
          lesson.phrases.push({
            ru: stress(cols[0]),
            de: cols[1],
            say: cols.slice(2).find((f) => f.startsWith('~'))?.slice(1).trim(),
            dialog: dialog ?? undefined,
            speaker: tag === 'p' ? undefined : tag,
            where,
          })
        }
        break
      case 'g':
        need(2)
        if (!lesson) fail(`${where}: Grammatik ohne Lektion`)
        else {
          const examples = (cols[2] ?? '')
            .split(';')
            .map((e) => e.trim())
            .filter(Boolean)
            .map((e) => {
              const [ru, de] = e.split('=').map((x) => x.trim())
              if (!ru || !de) fail(`${where}: Beispiel „${e}“ braucht ru = de`)
              return { ru: stress(ru ?? ''), de: de ?? '' }
            })
          lesson.grammar = { title: cols[0], text: cols[1], examples }
        }
        break
      default:
        fail(`${where}: unbekannte Zeile „${tag}“`)
    }
  })
}

/* ───────────── Bestehende Inhalte laden, Erzeugtes entfernen ───────────── */

const wordsFile = readJson('words.json')
const phrasesFile = readJson('phrases.json')
const stationsFile = readJson('stations.json')
const postcardsFile = readJson('postcards.json')

wordsFile.words = wordsFile.words.filter((w) => !w.gen)
phrasesFile.phrases = phrasesFile.phrases.filter((p) => !p.gen)
postcardsFile.postcards = postcardsFile.postcards.filter((c) => !c.gen)
stationsFile.stations = stationsFile.stations.filter((s) => !s.gen)
for (const s of stationsFile.stations) s.lessons = s.lessons.filter((l) => !l.gen)

const wordIds = new Set(wordsFile.words.map((w) => w.id))
const phraseIds = new Set(phrasesFile.phrases.map((p) => p.id))
const lessonIds = new Set(stationsFile.stations.flatMap((s) => s.lessons.map((l) => l.id)))

/* ───────────── Hilfen ───────────── */

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}
const slug = (ru) =>
  strip(ru)
    .toLowerCase()
    .replace(/[^а-яё\s-]/g, '')
    .trim()
    .split(/[\s-]+/)
    .map((w) => [...w].map((c) => TRANSLIT[c] ?? '').join(''))
    .filter(Boolean)
    .join('-')
    .slice(0, 44)
    .replace(/-+$/, '')

const PURE = /^[Ѐ-ӿ́ ,.!?:–—'-]+$/
const checkRu = (ru, where) => {
  if (!PURE.test(ru)) fail(`${where}: „${ru}“ enthält Zeichen, die nicht kyrillisch sind`)
  for (const tok of ru.split(/[\s,.!?:–—-]+/).filter(Boolean)) {
    const marks = (tok.match(/́/g) ?? []).length
    const yo = (tok.match(/ё/gi) ?? []).length
    const vowels = (tok.match(VOWELS) ?? []).length
    if (marks + yo > 1) fail(`${where}: „${tok}“ hat mehrere Betonungen`)
    if (vowels >= 2 && marks + yo !== 1) fail(`${where}: „${tok}“ braucht ein Betonungszeichen`)
    if (vowels < 2 && marks > 0) fail(`${where}: „${tok}“ ist einsilbig, ohne Betonungszeichen`)
  }
}

/* ───────────── Aufbauen ───────────── */

const genWords = []
const genPhrases = []

for (const st of parsed) {
  const outLessons = []
  for (const l of st.lessons) {
    if (lessonIds.has(l.id)) fail(`${l.where}: Lektion ${l.id} gibt es schon`)
    lessonIds.add(l.id)
    const wordList = []
    for (const w of l.words) {
      checkRu(w.ru, w.where)
      const id = strip(w.ru).toLowerCase()
      if (wordIds.has(id)) {
        fail(`${w.where}: Wort „${id}“ gibt es schon`)
        continue
      }
      wordIds.add(id)
      let sayText = w.say ?? say(w.ru)
      if (!w.say && /^[А-ЯЁ]/.test(w.ru)) sayText = sayText[0].toUpperCase() + sayText.slice(1)
      const entry = { id, ru: w.ru, tts: strip(w.ru), say: sayText, de: w.de }
      if (w.schild) entry.schild = true
      entry.geprueft = false
      entry.gen = 1
      genWords.push(entry)
      wordList.push(id)
    }
    const phraseList = []
    for (const p of l.phrases) {
      checkRu(p.ru, p.where)
      let id = slug(p.ru)
      if (!id) {
        fail(`${p.where}: kein ID aus „${p.ru}“`)
        continue
      }
      let n = 1
      const base = id
      while (phraseIds.has(id)) id = `${base}-${++n}`
      phraseIds.add(id)
      const entry = { id, ru: p.ru, tts: strip(p.ru), say: p.say ?? say(p.ru), de: p.de }
      if (p.dialog) entry.dialog = p.dialog
      if (p.speaker) entry.speaker = p.speaker
      entry.geprueft = false
      entry.gen = 1
      genPhrases.push(entry)
      phraseList.push(id)
    }
    if (l.grammar) for (const e of l.grammar.examples) checkRu(e.ru, l.where)
    if (!wordList.length && !phraseList.length) fail(`${l.where}: Lektion ${l.id} ist leer`)
    if (wordList.length + phraseList.length > 10) fail(`${l.where}: Lektion ${l.id} hat ${wordList.length + phraseList.length} Einträge (höchstens 10)`)
    const out = { id: l.id, title: l.title, letters: [], words: wordList }
    if (phraseList.length) out.phrases = phraseList
    out.bear = l.bear
    if (l.grammar) out.grammar = l.grammar
    out.gen = 1
    outLessons.push(out)
  }

  let target = stationsFile.stations.find((s) => s.id === st.id)
  if (!target) {
    if (!st.after) fail(`${st.file}: Station ${st.id} ist neu und braucht @after`)
    const at = stationsFile.stations.findIndex((s) => s.id === st.after)
    if (at < 0) {
      fail(`${st.file}: @after ${st.after} gibt es nicht`)
      continue
    }
    target = { id: st.id, name: st.name, ru: st.ru, theme: st.theme, available: true, intro: st.intro ?? '', lessons: [], gen: 1 }
    stationsFile.stations.splice(at + 1, 0, target)
  }
  target.name = st.name
  target.ru = st.ru
  if (st.theme) target.theme = st.theme
  if (st.intro) target.intro = st.intro
  if (st.boss) target.boss = st.boss
  if (outLessons.length) {
    target.available = true
    target.lessons.push(...outLessons)
    if (!st.boss && !target.boss) fail(`${st.file}: Station ${st.id} hat keinen @boss`)
    if (!st.card && !postcardsFile.postcards.some((c) => c.stationId === st.id)) fail(`${st.file}: Station ${st.id} hat keine @card`)
  }
  if (st.card) postcardsFile.postcards.push({ ...st.card, gen: 1 })
}

wordsFile.words.push(...genWords)
phrasesFile.phrases.push(...genPhrases)

/* ───────────── Bericht: unbekannte Wörter in Sätzen ───────────── */

if (report) {
  const known = new Set()
  const unknown = new Map()
  const wById = new Map(wordsFile.words.map((w) => [w.id, w]))
  const pById = new Map(phrasesFile.phrases.map((p) => [p.id, p]))
  for (const st of stationsFile.stations) {
    for (const l of st.lessons) {
      for (const id of l.words) known.add(strip(wById.get(id).ru).toLowerCase())
      for (const id of l.phrases ?? []) {
        if (!pById.get(id).gen) continue
        for (const tok of strip(pById.get(id).ru).toLowerCase().split(/[^а-яё-]+/).map((x) => x.replace(/^-+|-+$/g, '')).filter(Boolean)) {
          if (!known.has(tok)) unknown.set(tok, (unknown.get(tok) ?? 0) + 1)
        }
      }
    }
  }
  const list = [...unknown.entries()].sort((a, b) => b[1] - a[1])
  console.log(`Formen in Sätzen, die (noch) kein eigenes Wort sind: ${list.length}`)
  console.log(list.slice(0, 80).map(([t, n]) => `${t}×${n}`).join('  '))
}

/* ───────────── Schreiben ───────────── */

if (errors.length) {
  console.error(`${errors.length} Fehler:\n` + errors.slice(0, 60).join('\n'))
  process.exit(1)
}

const oneLine = (arr) => arr.map((e) => '    ' + JSON.stringify(e)).join(',\n')
const writeList = (file, info, key, arr) => {
  const head = JSON.stringify({ _info: info }, null, 2).replace(/\n}$/, '')
  fs.writeFileSync(path.join(outDir, file), `${head},\n  "${key}": [\n${oneLine(arr)}\n  ]\n}\n`)
}
writeList('words.json', wordsFile._info, 'words', wordsFile.words)
writeList('phrases.json', phrasesFile._info, 'phrases', phrasesFile.phrases)
fs.writeFileSync(path.join(outDir, 'stations.json'), JSON.stringify(stationsFile, null, 1) + '\n')
fs.writeFileSync(path.join(outDir, 'postcards.json'), JSON.stringify(postcardsFile, null, 2) + '\n')

const stationsAvail = stationsFile.stations.filter((s) => s.available)
const lessonCount = stationsAvail.reduce((n, s) => n + s.lessons.length, 0)
console.log(
  `Fertig: ${wordsFile.words.length} Wörter (${genWords.length} neu), ${phrasesFile.phrases.length} Sätze (${genPhrases.length} neu), ` +
    `${lessonCount} Lektionen in ${stationsAvail.length} Stationen.`,
)
