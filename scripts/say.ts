/**
 * Lautschrift fürs Deutsche aus russischem Text mit Betonungszeichen (U+0301).
 *
 * Regeln (bewusst einfach, für Lernende gedacht):
 *  - Betonte Silbe mit Akzent (á), Silben mit Bindestrich. Einsilbige Wörter ohne Akzent.
 *  - Unbetontes о/а → a, unbetontes е/я → i/ji, ы → ï, ь → ’, weiche Konsonanten vor я/ю/е/ё mit j.
 *  - Auslautverhärtung (друг → druk), Stimmangleichung (всё → fsjo), -ого/-его → -wo, -ться → -tsa.
 *  - Ausnahmen (что, конечно, сегодня …) stehen in EXCEPTIONS; einzelne Wörter lassen sich in den
 *    Quelldateien mit „~Lautschrift“ überschreiben.
 */

const ACUTE = '́'
const VOWELS = 'аеёиоуыэюя'
const IOTATED = 'еёюя'
const HARD_ONLY = 'жшц' // immer hart
const ALWAYS_SOFT = 'чщй'
const VOICELESS = new Set('кпстфхцчшщ')
const VOICED_OBSTRUENT = new Set('бгджз')
const TO_VOICELESS: Record<string, string> = { б: 'п', в: 'ф', г: 'к', д: 'т', ж: 'ш', з: 'с' }
const TO_VOICED: Record<string, string> = { п: 'б', ф: 'в', к: 'г', т: 'д', ш: 'ж', с: 'з' }

const CONS: Record<string, string> = {
  б: 'b', в: 'w', г: 'g', д: 'd', ж: 'zh', з: 'z', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', п: 'p', р: 'r',
  с: 's', т: 't', ф: 'f', х: 'ch', ц: 'ts', ч: 'tsch', ш: 'sch', щ: 'schtsch',
}

const ACCENTED: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', ï: 'ḯ' }

/** Wörter, bei denen die Regeln nicht greifen (Schlüssel: kleingeschrieben, ohne Betonungszeichen). */
const EXCEPTIONS: Record<string, string> = {
  что: 'schto',
  чтобы: 'schtó-bi',
  конечно: 'ka-njésch-na',
  скучно: 'skúsch-na',
  сегодня: 'si-wód-nja',
  здравствуй: 'zdrá-stwuj',
  здравствуйте: 'zdrá-stwuj-tje',
  солнце: 'sónt-sa',
  сердце: 'sér-tsa',
  чувство: 'tschús-twa',
  праздник: 'prá-snik',
  счастье: 'schtschá-stje',
  лестница: 'ljés-ni-tsa',
  вообще: 'wa-ap-schtschjé',
  пожалуйста: 'pa-zhá-lu-sta',
  который: 'ka-tó-rïj',
  грустно: 'grús-na',
  местный: 'mjés-nïj',
  известный: 'iz-wjés-nïj',
  интересный: 'in-ti-rjés-nïj',
  честный: 'tschés-nïj',
  ужасный: 'u-zhás-nïj',
  прекрасный: 'pri-kráz-nïj',
  опасный: 'a-pás-nïj',
  счастливый: 'schtschi-stlí-wïj',
  чей: 'tschej',
  здесь: 'zdjes’',
  ещё: 'ji-schtschó',
  тысяча: 'tï-sja-tscha',
  девушка: 'djé-wusch-ka',
  мужчина: 'mu-schtschí-na',
  человек: 'tschi-la-wjék',
  очень: 'ó-tschin’',
  завтрак: 'záf-trak',
  завтра: 'záf-tra',
  второй: 'fta-rój',
  вторник: 'ftór-nik',
  встреча: 'fstrjé-tscha',
  здоровье: 'zda-rów’-je',
}

/** Wörter auf -ого, die KEINE Endung sind (g bleibt g). */
const NO_WA = new Set(['много', 'долго', 'дорого', 'строго', 'убого', 'немного', 'недорого', 'недолго', 'намного', 'премного', 'нелегко', 'ого'])

/** Kurzwörter, in denen о unbetont wie a klingt. */
const CLITIC_O = new Set(['во', 'по', 'до', 'со', 'ко', 'от', 'об', 'под', 'над', 'про', 'обо'])

const strip = (s: string) => s.replace(/́/g, '')

type Tok = { ch: string; stressed: boolean; hardSign: boolean; soft: boolean }

function parse(word: string): Tok[] {
  const toks: Tok[] = []
  const chars = [...word.toLowerCase()]
  let pendingHard = false
  for (const c of chars) {
    if (c === ACUTE) {
      const last = toks[toks.length - 1]
      if (last) last.stressed = true
      continue
    }
    if (c === 'ь') {
      const last = toks[toks.length - 1]
      if (last) last.soft = true
      continue
    }
    if (c === 'ъ') {
      pendingHard = true
      continue
    }
    if (!/[а-яё]/.test(c)) continue
    toks.push({ ch: c, stressed: c === 'ё', hardSign: pendingHard, soft: false })
    pendingHard = false
  }
  return toks
}

type Unit = { text: string; vowel: boolean; stressed: boolean; breakBefore: boolean; ru: string }

function transcribe(word: string, nextFirst?: string): string {
  const raw = strip(word.toLowerCase())
  if (EXCEPTIONS[raw]) return EXCEPTIONS[raw]

  let w = word.toLowerCase()
  // -ться / -тся → ца
  w = w.replace(/ть?ся$/, 'ца')
  // -ого / -его → -ово / -ево
  // (auch betont: его́ → jiwó, кого́ → kawó, чего́ → tschiwó)
  if (!NO_WA.has(raw) && /[ое]́?го́?$/.test(w)) w = w.replace(/([ое]́?)го(́?)$/, '$1во$2')

  const toks = parse(w)
  if (!toks.length) return ''

  const vowelIdx = toks.map((t, i) => (VOWELS.includes(t.ch) ? i : -1)).filter((i) => i >= 0)
  if (vowelIdx.length === 1) toks[vowelIdx[0]].stressed = true
  const clitic = vowelIdx.length === 1 && CLITIC_O.has(raw)

  // Stimmhaftigkeit je Konsonant (von rechts nach links)
  const letters = toks.map((t) => t.ch)
  const final: string[] = [...letters]
  for (let i = toks.length - 1; i >= 0; i--) {
    const ch = letters[i]
    if (VOWELS.includes(ch) || ch === 'й' || !TO_VOICELESS[ch] && !TO_VOICED[ch]) continue
    // nächster Laut (Konsonant oder Vokal) hinter diesem Buchstaben
    const next = i + 1 < toks.length ? final[i + 1] : nextFirst
    if (next === undefined) {
      if (TO_VOICELESS[ch]) final[i] = TO_VOICELESS[ch] // Auslautverhärtung
      continue
    }
    if (VOWELS.includes(next)) continue
    if (VOICELESS.has(next) && TO_VOICELESS[ch]) final[i] = TO_VOICELESS[ch]
    else if (VOICED_OBSTRUENT.has(next) && TO_VOICED[ch]) final[i] = TO_VOICED[ch]
  }

  const units: Unit[] = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    const prev = i > 0 ? toks[i - 1] : undefined
    const cons = final[i]
    if (!VOWELS.includes(t.ch)) {
      const nextTok = toks[i + 1]
      let text = CONS[cons] ?? ''
      // weiches Zeichen: vor Vokal erledigt das j des Vokals das; sonst ’ anhängen
      if (t.soft && !(nextTok && VOWELS.includes(nextTok.ch)) && !'жшчщ'.includes(t.ch)) text += '’'
      units.push({ text, vowel: false, stressed: false, breakBefore: false, ru: t.ch })
      continue
    }
    const stressed = t.stressed
    const prevHardSet = !!prev && HARD_ONLY.includes(prev.ch)
    const prevChSch = !!prev && (prev.ch === 'ч' || prev.ch === 'щ')
    const last = i === toks.length - 1
    let v: string
    switch (t.ch) {
      case 'а': v = 'a'; break
      case 'о': v = stressed ? 'o' : 'a'; break
      case 'у': v = 'u'; break
      case 'ы': v = 'ï'; break
      case 'э': v = 'e'; break
      case 'и': v = 'i'; break
      case 'е':
        if (stressed) v = prevHardSet || prevChSch ? 'e' : 'je'
        else v = last ? (prevHardSet || prevChSch ? 'e' : 'je') : prevHardSet || prevChSch ? 'i' : 'ji'
        break
      case 'ё': v = prevHardSet || prevChSch ? 'o' : 'jo'; break
      case 'ю': v = prevHardSet || prevChSch ? 'u' : 'ju'; break
      case 'я': v = stressed ? (prevChSch ? 'a' : 'ja') : last ? (prevChSch ? 'a' : 'ja') : prevChSch ? 'i' : 'ji'; break
      default: v = t.ch
    }
    // nach harten Zischlauten (ж ш ц) und ч/щ gibt es kein j
    if (IOTATED.includes(t.ch) && (prevHardSet || prevChSch)) v = v.replace(/^j/, '')
    if (clitic && t.ch === 'о') v = 'a'
    let text = v
    if (stressed) text = text.slice(0, -1) + (ACCENTED[text.slice(-1)] ?? text.slice(-1))
    units.push({ text, vowel: true, stressed, breakBefore: t.hardSign, ru: t.ch })
  }

  // Silben bilden
  const nuclei = units.map((u, i) => (u.vowel ? i : -1)).filter((i) => i >= 0)
  if (nuclei.length <= 1) {
    // einsilbig: ohne Akzent
    return units.map((u) => u.text.replace(/[áéíóúḯ]/g, (c) => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ḯ: 'ï' })[c] ?? c)).join('')
  }
  const breaks = new Set<number>() // Bindestrich VOR Einheit i
  for (let n = 0; n < nuclei.length - 1; n++) {
    const a = nuclei[n]
    const b = nuclei[n + 1]
    const gap = b - a - 1
    if (units[b].breakBefore) breaks.add(b)
    else if (gap === 0) breaks.add(b)
    else if (gap === 1) breaks.add(a + 1)
    else {
      const first = units[a + 1]
      const second = units[a + 2]
      // s + Konsonant (sp, st, sk …), Doppelkonsonanten und Verschlusslaut + р bleiben zusammen vorn an der nächsten Silbe
      const together = !first.text.endsWith('’') && (first.ru === 'с' || first.ru === second.ru || ('пбтдкгх'.includes(first.ru) && second.ru === 'р' && gap === 2))
      breaks.add(together ? a + 1 : a + 2)
    }
  }
  let out = ''
  units.forEach((u, i) => {
    if (breaks.has(i)) out += '-'
    out += u.text
  })
  return out
}

/** Satzzeichen, die in der Lautschrift stehen bleiben. */
const KEEP_PUNCT = /[,.:]/

/** Lautschrift für ein einzelnes Wort oder einen ganzen Satz. */
export function say(text: string): string {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  words.forEach((tokenRaw, wi) => {
    if (/^[—–-]+$/.test(tokenRaw)) return
    // Satzzeichen vorn und hinten abtrennen
    const m = tokenRaw.match(/^[«»"„“(]*([^,.:;!?«»"„“)]*?)([,.:;!?«»"„“)]*)$/)
    const core = m ? m[1] : tokenRaw
    const tail = (m ? m[2] : '').split('').filter((c) => KEEP_PUNCT.test(c)).join('')
    const plain = strip(core).toLowerCase()
    const nextRaw = words[wi + 1] ? strip(words[wi + 1]).toLowerCase().replace(/^[^а-яё]+/, '') : ''
    let piece: string
    if (['в', 'к', 'с'].includes(plain) && nextRaw) {
      piece = transcribe(core, nextRaw[0])
    } else {
      const parts = core.split('-').filter(Boolean)
      piece = parts.map((p) => transcribe(p)).join('-')
    }
    const afterStop = wi > 0 && /[.!?]$/.test(words[wi - 1])
    if (/^[А-ЯЁ]/.test(core) && wi > 0 && !afterStop && piece) piece = piece[0].toUpperCase() + piece.slice(1)
    out.push(piece + tail)
  })
  return out.join(' ').replace(/\s+([,.:])/g, '$1').replace(/[,.:]+$/, '').trim()
}
