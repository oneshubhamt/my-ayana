# The panchang: a plan

A panchang for Ayana, planned before anything is built. Nothing here is implemented yet. This page records what a panchang is, what of it is fact and what is choice, how it will be built and checked, how it should look, and what is still open. It changes as decisions are made.

The whole of it in one line: **astronomically exact, honest about its conventions, beautiful to read.**

## Part 1: What a panchang is

*Pañcāṅga* means "five limbs". A panchang is a calendar of the sky for one place and one day, read by Indian tradition. Its five limbs, and much of what surrounds them, are exact functions of where the Sun and the Moon are:

| Limb | What it is | Depends on |
| --- | --- | --- |
| **Tithi** | Each 12° step of the Moon's angle from the Sun (the elongation). 30 make a lunar month: 15 waxing (*śukla*), 15 waning (*kṛṣṇa*) | Elongation only |
| **Vāra** | The weekday, counted from sunrise to sunrise, not midnight to midnight | Sunrise |
| **Nakṣatra** | Which of 27 equal parts of the sidereal zodiac (13°20′ each) the Moon is in | Moon's sidereal longitude |
| **Yoga** | The Sun's and the Moon's sidereal longitudes added together, in 27 parts of 13°20′ | Both sidereal longitudes |
| **Karaṇa** | Half a tithi (6° of elongation): 60 in a month, named from 11 karaṇas (7 that repeat, 4 fixed) | Elongation only |

Around these sit the rest of a full panchang: sunrise, sunset, moonrise and moonset; the lunar month and its fortnight (*pakṣa*); the solar month and the Sun's entry into each sign (*saṅkrānti*); the leap month (*adhika māsa*) and, rarely, a lost month (*kṣaya māsa*); the season (*ṛtu*); the Sun's northward and southward course (*uttarāyaṇa*, *dakṣiṇāyana*), the *ayana* Ayana is named after; the eras (Vikram and Śaka Samvat, the 60-year cycle of named years); the divisions of the day (muhūrtas, Rahu kālam, Abhijit, Brahma muhūrta, choghaḍiyā, horā); and festivals and fasts.

### Is it science?

Part of it is, and part of it is not, and Ayana keeps the two apart.

- **The astronomy is science.** The positions of the Sun and Moon, and every limb defined from them, are measurable and computable to well under a second of arc. A tithi's end is a fact.
- **The reckonings are exact rules.** How a month is named, when a day's tithi is "the" tithi, how Rahu kālam is cut out of the day: these are human definitions, but definitions with one answer each. They can be computed without ambiguity once the convention is fixed, as Easter's date is.
- **The meanings are tradition, not evidence.** That a time is auspicious or a yoga favourable has no empirical support. Ayana can show these faithfully, labelled as tradition, never as fact, and only when asked for.

## Part 2: Four layers

The plan splits the panchang into four layers. Each builds only on those before it, and the user's choices enter only at layer 3.

### Layer 1: Facts (astronomy)

No choice is involved except which model of the sky is used, and that is decided by accuracy alone.

- Time scales: UTC, TT, and ΔT between them (about 69 s today, and it must be applied: the Moon moves about half a second of arc per second, so ignoring ΔT moves every lunar end time by over a minute's worth of arc).
- The Sun's and Moon's apparent geocentric ecliptic longitude: with precession, nutation and aberration (and light time).
- The Moon's speed and the elongation, to find when each crossing happens.
- Rise and set of the Sun and Moon for a place: with the Moon's parallax and apparent radius; the place's latitude, longitude and height.
- The instants of new and full moon, solstices and equinoxes.
- Crossings found by root finding (bracket, then refine), not by stepping, so each end time is exact to the model.

### Layer 2: Reckonings (exact rules on the facts)

The "conceptual, logical" part: deterministic once layer 1 and the conventions are fixed. Built straight after the engine.

- Each limb's index, name, start and end; more than one in a day when one ends before the next sunrise.
- A tithi that begins and ends between two sunrises (*kṣaya*, skipped) and one that spans two sunrises (*vṛddhi*, repeated). The same for nakṣatras and yogas.
- The karaṇa sequence: Kiṃstughna first, then Bava, Bālava, Kaulava, Taitila, Gara, Vaṇija, Viṣṭi eight times, then Śakuni, Catuṣpada, Nāga.
- The lunar month: named by the solar sign entry (saṅkrānti) that falls in it; none in it, an adhika māsa; two in it, a kṣaya māsa.
- Sankrantis and the solar months.
- Pakṣa, and the day's divisions (the day and night each in 15 muhūrtas, Rahu kālam as one of 8 parts of daytime by weekday, Yamagaṇḍa and Gulika likewise, Abhijit around local noon, Brahma muhūrta before sunrise).
- Eras: Vikram Samvat, Śaka, the samvatsara name.
- The panchang day runs **sunrise to sunrise**. A time after midnight but before the next sunrise belongs to this day, and the display must say so plainly (see Part 5).

### Layer 3: Choices (conventions)

Where traditions disagree. Each is a setting with a stated default, named in plain words, and every value shown can say which choices produced it. To be pondered one by one, in this order (the earlier ones change more):

| Choice | Options | Changes | Note |
| --- | --- | --- | --- |
| **Drik or vākya** | Drik (computed from the real sky) · Vākya (traditional formulas and tables, e.g. Surya Siddhanta, still used in parts of the South) | Everything | Drik is the modern standard and the default. Vākya can differ from the sky by hours; offering it means implementing those texts faithfully, a separate piece of work |
| **Ayanāṃśa** | Lahiri (Chitrapaksha) · its exact variant · Raman · Krishnamurti (KP) · True Chitra · Pushya-paksha · others | Nakṣatra, yoga, rāśi, saṅkrānti, solar months, month names, adhika māsa | Tithi and karaṇa don't depend on it (the offset cancels in Moon − Sun). Lahiri was adopted for India by the 1955 Calendar Reform Committee. "Lahiri" is not one number: implementations differ by up to about a minute of arc, which moves a nakṣatra's end by a couple of minutes. The exact definition must be named, not just the name |
| **Month system** | Amānta (month ends at new moon: South, West) · Pūrṇimānta (ends at full moon: North) | Month names for the dark fortnight | Same tithis, different month labels for half of each month |
| **Sunrise** | Upper limb with standard refraction (−0.833°) · centre of the disc, with or without refraction · the horizon's dip from the observer's height | Vāra, the tithi "of the day", every day division | A few minutes' difference, which decides the day's tithi when one ends near sunrise |
| **Where the day is reckoned** | Where you are (by the shastras, the local sunrise) · a fixed home place | Everything that depends on sunrise | Matters to a traveller; Ayana's journeys make this real |
| **The year's start** | Chaitra (most of the North) · Kārtika (Gujarat) · solar Mesha (Tamil, Bengali, Odia, Kerala, Punjab) | Samvat year number and year name | Regional |
| **Solar calendars** | Tamil, Bengali, Malayalam, Odia, and others | When a solar month begins: each region has its own rule for a saṅkrānti near sunset, midday or midnight | Regional rules, stated one by one |
| **Ṛtu and ayana** | Lunar seasons · solar (sidereal) seasons · tropical (by solstice) | Season, uttarāyaṇa's start | Makar Saṅkrānti (sidereal, mid-January) and the winter solstice (tropical, about 21 December) are both called the start of uttarāyaṇa |
| **The 60-year cycle** | Northern (Jovian) and southern (solar-year) reckonings | The year's name | They differ in most years |
| **Names and script** | Sanskrit, Hindi, regional names; Latin, Devanagari and other scripts; with or without diacritics | Labels only | Display |
| **Festival and fast rules** | Smārta · Vaiṣṇava (e.g. ISKCON) · regional customs | Which day a festival falls on | See below |

#### Festival rules

Festivals are fixed by a tithi (sometimes with a nakṣatra) that must hold at a stated time of day, and traditions differ on that time and on what to do when the tithi is skipped or spans two days. Examples of the shape of the rules:

- *Udaya tithi*: the tithi at sunrise governs the day, the general rule.
- Ekādaśī: Smārta and Vaiṣṇava rules differ on a daśamī touching the morning (*viddha*); Vaiṣṇavas look at the time before sunrise (*aruṇodaya*), so the two can fall on different days.
- Dīpāvalī's Lakṣmī Pūjā: amāvasyā in the evening (*pradoṣa*).
- Janmāṣṭamī: aṣṭamī (and Rohiṇī) at midnight (*niśītha*), Smārta and Vaiṣṇava again apart.
- Mahāśivarātri: caturdaśī at niśītha. Gaṇeśa Caturthī and Rāma Navamī: at midday (*madhyāhna*).

Each festival is a rule to be written down, sourced, and tested on its own, never a date table copied from elsewhere.

#### The 360-day year

There are several "360" reckonings, and it's still to be pinned down which is meant:

- **Sāvana māna**: civil days counted sunrise to sunrise, 30 to a month and **360 to a year**. One of the nine measures of time (*nava māna*) in the Surya Siddhanta: Brāhma, Daiva, Pitrya, Prājāpatya, Bārhaspatya, Saura (solar), Sāvana (civil), Cāndra (lunar) and Nākṣatra (sidereal).
- **Cāndra māna**: 30 tithis a month, **360 tithis** a lunar year, which is about 354 days long, since a tithi is shorter than a day.
- The circle itself: 360° of the zodiac, 30° to a sign.

The user mentioned following a 360-day year as one of the many interpretations. These are measures the engine can count, and which one should be shown, and where, is to be decided.

### Layer 4: Meanings (interpretation)

Auspicious and inauspicious times, favourable yogas and nakṣatras, choghaḍiyā quality, Bhadrā (Viṣṭi) and similar. Off unless chosen, labelled as tradition, and kept out of the factual view. Built last, one item at a time, each with its source.

## Part 3: Accuracy

**No slack.** The engine is held to an independent high-precision ephemeris, and the precision promised is the precision that is physically meaningful.

- **The reference.** The Swiss Ephemeris (the engine most modern drik panchangs use), and JPL's DE440/DE441 behind it, used at development time to produce fixtures committed to the repository; the tests never need it. Published sources checked too: the *Rashtriya Panchang* and *Indian Astronomical Ephemeris* (Positional Astronomy Centre, India Meteorological Department), the official ones.
- **Targets.** Sun and Moon longitude within a second of arc of the reference over the supported range; every limb's end time within a few seconds; sunrise and sunset within seconds of the reference *for the same definition*. Shown to the minute.
- **What can't be promised, said plainly.** Real sunrise varies by a minute or more with temperature and pressure (refraction), and ΔT is only predicted for future years. These limit any panchang, and Ayana says so rather than pretending otherwise.
- **The supported range.** To be fixed (for example 1900 to 2100), and outside it, nothing is shown rather than something less sure.
- **Edges handled, not ignored.** Places near the poles, where the Sun may not rise or set, so the panchang day isn't defined: a stated rule, never a wrong answer. Time zone changes and daylight saving. A limb ending within seconds of sunrise.
- **How the engine is built.** No new runtime dependency (ARCHITECTURE.md). The options, to be decided by measurement: series theories in TypeScript (VSOP87 for the Sun, ELP/MPP02 for the Moon, truncated to the accuracy needed), or compact Chebyshev tables fitted to DE440 for the supported range. The choice is by accuracy against the reference, size, and speed.

### Laws the tests will state

Following [qa/README.md](qa/README.md): laws over examples, examples where they document one case.

- Each tithi ends exactly where the elongation crosses a multiple of 12°; each karaṇa at a multiple of 6°; each nakṣatra and yoga at a multiple of 13°20′.
- Two karaṇas to every tithi; tithis in order with none missing, across any span; kṣaya and vṛddhi tithis exactly where the definitions say.
- Every amānta month holds at most one saṅkrānti except a kṣaya māsa; 12 or 13 lunar months between successive Chaitras.
- Rahu kālam, Yamagaṇḍa and Gulika are each one-eighth of daytime and never overlap; the 15 muhūrtas tile the day.
- Tithi and karaṇa are unchanged by any ayanāṃśa.
- Against the fixtures: every value within its target, across the range, for places across latitudes.

## Part 4: Where it lives in Ayana

- **A page of its own, reached from Settings**, beside People and Documents (decided). A route such as `#/panchang`.
- **The place** comes from Ayana's location (decided); the panchang takes a place (latitude, longitude, height, time zone) as input and assumes nothing about where it comes from. A time zone alone isn't enough: sunrise varies by about an hour across India.

### What it builds on (from the hero's work, [HERO.md](HERO.md), [PLACES.md](PLACES.md))

- **Location** (`src/presentation/location.ts`, `WhereaboutsService`, schema 17): the phone's position, once allowed, read while a journey is under way and kept on that journey; else where the journey last was; else its time zone's principal city, marked approximate (`whereFrom`, `skyPlace`, `zone-cities.ts`). Settings → Location shows its state.
- **What the panchang still needs from it**: a place when no journey is under way (where you are now, or a home place), and a place chosen by hand (the place list in PLACES.md, not built yet). Reading the position outside a journey is a privacy decision, to be made with Location, not by the panchang.
- **Astronomy** (`src/application/astronomy.ts`): the Sun and Moon, rise and set, and the tithi now, for the hero's sky. Accurate to about a minute, which is right for drawing a sky but not for a panchang: the Sun is Meeus's low-accuracy formula (about 0.01°, which moves a tithi's end by over a minute), the Moon's series is truncated, and ΔT is fixed at 69 s. The panchang's engine (Part 3) should replace it, so the sky and the panchang share one engine and can never disagree.
- **Later, perhaps**: a quiet line on a journey's Days for the chosen day, festivals on the days they fall, questions in the + bar ("what's the tithi today"). Only if each earns its place.
- **Fits the architecture.** The engine and reckonings are pure functions in the application layer, and nothing computed is stored. The only stored things are the user's choices (Part 2, layer 3).

## Part 5: How it should read

The panchang websites most people use show every value at once in dense tables, with jargon unexplained, times without context, and facts mixed with omens. Ayana's panchang is the opposite: beautiful, minimal, intuitive and calm, and the make-or-break of the whole feature. If it doesn't read well, nobody will open it. Built on [STYLE.md](STYLE.md) and **progressive disclosure**:

1. **The glance.** One line for today: the tithi and nakṣatra, as a person would say it ("Śukla Ekādaśī · Rohiṇī"), and a festival if there is one.
2. **The day.** The five limbs, each with when it ends; sunrise and sunset; the Moon. Times shown against the day, not as a list.
3. **The depth.** The months in both systems, pakṣa, saṅkrānti, ṛtu and ayana, the eras, the divisions of the day.
4. **The workings.** For anyone curious: the angles, the exact instants, and which choices produced each value.

Ideas to explore, not decided:

- **The day as a line from sunrise to sunrise**, the way Days already shows a day in time, with each limb's changes marked on it and now shown on it. "Ends after midnight" becomes visible rather than a "+1" to decode.
- **The Moon drawn as it is**: its phase from the true elongation, the tithi as its place on a ring of 30.
- **Plain words first, the Sanskrit beside them**, and a word's meaning a tap away; one word per idea everywhere, as in the rest of Ayana.
- **The conventions as one quiet caption** ("Drik · Lahiri · Amānta"), which opens the choices.
- The day's hue and sky following the real Sun at the place, as the sky already does for a journey.
- Facts and tradition never sharing a line; the meanings, when on, in their own place.

## Part 6: Phases

Each phase: audit → objectives → implementation → verify the objectives → QA, as everywhere in Ayana.

0. **This plan.** Decide the open questions below.
1. **The engine** (layer 1): time scales, the Sun and Moon, rise and set, root finding; held to the Swiss Ephemeris fixtures. May be split (positions first, then rise and set).
2. **The reckonings** (layer 2) with the default conventions: the five limbs, months, saṅkrānti, the day's divisions, eras. Their laws and fixtures.
3. **The page**: the glance, the day, the depth, the workings, in Ayana's design, reached from Settings, for a place given by hand until the location service exists.
4. **The choices** (layer 3), one at a time, each with its default, its setting and its tests.
5. **Festivals and fasts**, one rule at a time, with their traditions.
6. **The meanings** (layer 4), opt-in.

## Open questions

- Which 360-day reckoning was meant, and how it should appear.
- The supported range of years.
- The default ayanāṃśa variant, sunrise definition, and month system.
- The engine's form: series in code, or fitted tables.
- Which names and scripts to offer first.
- Which festivals first, and whose rules.
- Whether and how the panchang appears outside its own page.
