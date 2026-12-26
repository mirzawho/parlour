# Localization and the Persian glossary

Persian is the sole application language. The exported HTML and standalone pages
set `lang="fa-IR"` and `dir="rtl"` before JavaScript runs. Browser languages
and obsolete `parlour.locale.v1` entries have no effect on the UI. Leave all
other saved data alone. The sole web font is Vazirmatn, served from the local
font directory and precached with the offline shell.

- `apps/web/src/lib/i18n/messages/fa.ts` defines the typed key and plural contracts.
- `apps/web/src/lib/i18n/gameContent/fa/` supplies Persian shelf, mode, rule and
  configuration copy for all 23 game packs. English pack names remain search aliases.
- `i18n.test.ts` checks the message and placeholder contract. `gameContent.test.ts`
  checks all overlay fields, list lengths and option identities against the packs.

## Persian (fa-IR)

The catalogue targets **فارسی رایج ایران** — the everyday register of an Iranian card table:
friendly, direct, and using the terms players already say. It is not a word-for-word rendering of
English. Keep Persian spelling (ی and ک), sensible نیم‌فاصله, Persian punctuation (، ؟ «») and the
same second-person register throughout. Technical identifiers, room codes and card ranks stay as
they are.

Persian uses the Arabic script but is not Arabic: write ی/ک, not ي/ك. The search layer is lenient
about those variants for queries, but catalogue copy should be Persian.

## Shared glossary

| English concept                      | Persian wording                        | Notes                                                                              |
| ------------------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------- |
| card / deck / pack                   | کارت / دستهٔ ورق / دسته                | «دسته» is the whole pack; «کارت‌ها» for the cards in play                          |
| deal / shuffle / cut                 | پخش کردن / بُر زدن / بریدن             | «پخش» for dealing, «بُر» for shuffling                                             |
| suit                                 | خال                                    | Never «رنگ»                                                                        |
| spades, hearts, diamonds, clubs      | پیک، دل، خشت، گشنیز                    | «گشنیز» is the everyday name; «خاج» is a formal gloss only                         |
| ace, king, queen, jack               | آس (تک)، شاه، بی‌بی، سرباز             | «تک» only when a pack itself calls the ace "one"                                   |
| trump / trump suit                   | حکم / خال حکم                          | A trump _card_ is «کارت حکم»                                                       |
| trick                                | دست                                    | One card from each player; explain it in How to Play, it is not the same as a hand |
| hand                                 | دست (کارت‌های دست)                     | «دست بازی» when the whole played round is meant                                    |
| round / match                        | دور / مسابقه                           | Never use «دست» for a match                                                        |
| follow suit                          | با همان خال بازی کردن                  | Literal «دنبال خال رفتن» is not used                                               |
| draw / discard                       | کارت کشیدن / کارت انداختن              |                                                                                    |
| fold (poker)                         | کنار کشیدن                             |                                                                                    |
| bid (trick-taking)                   | اعلام تعداد دست                        | «شرط» is reserved for poker betting                                                |
| bet / raise / all in (poker)         | شرط بستن / بالا بردن شرط / تمام‌قد     |                                                                                    |
| blind / ante                         | بلایند / آنته                          | Poker loanwords players use                                                        |
| meld (pinochle)                      | ترکیب امتیازی رو کردن                  | Explain the combination, do not transliterate "meld"                               |
| knock (rummy/Blitz)                  | بستن دست                               | «تِق زدن» is understandable but less common in written copy                        |
| bot / turn / room code               | بات / نوبت / کد اتاق                   |                                                                                    |
| solo / friends room                  | تنهایی / اتاق دوستان                   |                                                                                    |
| score / point                        | امتیاز / نقطه                          | Use «امتیاز» for the running total                                                 |
| stock / waste / tableau / foundation | دستهٔ اصلی / دستهٔ دورریز / میز / پایه | Solitaire zones; keep the card layout LTR where it is physical                     |
| open table                           | میز باز                                | A table anyone may join                                                            |

### Game names

Use a familiar Iranian name when the game genuinely is that game. Otherwise keep a recognisable
transliteration of the original name and explain the mechanics rather than renaming it:

- **Poker** → «پوکر». **Rummy games** use «رامی» where the family name helps.
- **Spades** → «پیک (اسپیدز)». It is _not_ «حکم»: Hokm is a different Iranian game, and calling
  Spades Hokm would promise rules it does not have. The suit «پیک» is not the game's rules.
- **Hearts** → «دل‌ها» with the English name kept as a subtitle/search alias. It is not Hokm.
- **Blitz** → «بلیتز», the 31 game; Iranians know it as «۳۱».
- **Ratscrew** → «رات‌اسکرو (سیلی)» — the slap game, explained through its slap mechanic.
- **Spite & Malice** → «اسپایت و مالیس» with the centre-pile race explained.
- **Crazy Eights** → «هشت‌های دیوانه (کرِیزی ایتس)».
- **President / Durak / Palace / TriPeaks / FreeCell / Spider / Klondike / Pyramid / Golf /
  Cribbage / Euchre / Pinochle / Oh Hell / Gin / Scopa / Wild** keep their English names as a
  secondary label when the Persian name is descriptive, and are introduced by what the player
  actually does.

The rule is simple: never imply a foreign game follows Iranian Hokm/Shelem rules, and never rename
a suit to name a game.

## Plurals

Persian nouns do not take an extra plural ending after a number: «۳ کارت», not «۳ کارت‌ها». The
catalogue still carries `_one`/`_other` forms because the type requires them, and because a
sentence can need a different verb or classifier. Both forms are read through `t.count`, which
uses `Intl.PluralRules('fa-IR')`.

## Direction

`LocaleSync` sets `<html lang="fa-IR" dir="rtl">`. UI chrome, menus, forms and sentences use
logical CSS (`ms-*`, `me-*`, `start`/`end`) so they mirror automatically. Physical surfaces —
card rows, piles, board coordinates, room codes, URLs and the conventional left-to-right card
order — keep their physical direction inside their own LTR boundary. Persian labels around them
still read RTL.

## Fonts and offline

The sole web font is Vazirmatn. The app and standalone pages use
`/fonts/Vazirmatn-Variable.woff2` from the static export. The PWA caches it
locally alongside its OFL license. The display and body CSS variables both
point to this face, including when used directly by table styles.

Wild Pile uses nonverbal effects for actions and a chime for the last card.
There is no Persian voice library. The accessible table status remains text.
