import { describe, expect, it } from 'vitest'
import { say } from '../scripts/say'

/** Die Lautschrift-Erzeugung (scripts/say.ts) muss die wichtigsten Regeln der russischen Aussprache treffen. */
describe('Lautschrift (say)', () => {
  const cases: [string, string][] = [
    ['ма́ма', 'má-ma'],
    ['приве́т', 'pri-wjét'],
    ['спаси́бо', 'spa-sí-ba'],
    ['что', 'schto'],
    ['хорошо́', 'cha-ra-schó'],
    ['большо́й', 'bal’-schój'],
    ['Москва́', 'ma-skwá'],
    ['моего́', 'ma-ji-wó'],
    ['его́', 'ji-wó'],
    ['большо́го', 'bal’-schó-wa'],
    ['сего́дня', 'si-wód-nja'],
    ['здра́вствуйте', 'zdrá-stwuj-tje'],
    ['рабо́тать', 'ra-bó-tat’'],
    ['у меня́ есть', 'u mji-njá jest’'],
  ]
  for (const [ru, expected] of cases) {
    it(`${ru} → ${expected}`, () => expect(say(ru)).toBe(expected))
  }

  it('enthält nie ? oder !', () => {
    expect(say('Как дела́?')).not.toMatch(/[?!]/)
    expect(say('Ура́!')).not.toMatch(/[?!]/)
  })

  it('lässt die Wörter „много“ und „долго“ mit g', () => {
    expect(say('мно́го')).toMatch(/g/)
    expect(say('до́лго')).toMatch(/g/)
  })
})
