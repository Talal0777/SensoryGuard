# Label guideline v2

**Status: approved, 2026-12-13.** Reviewers: **reviewer A (user)** and **reviewer B (supervisor; name to be added; language and independence checks pending)**.
Do not send the agreement sheets to reviewer B until their Urdu and Roman Urdu check and independence check are recorded (D49).

## Approved answers

1. A threat against a group is **threat** (precedence applies).
2. A slur used as a personal insult is **offensive**. The 100-item agreement check includes 20 such sentences.
3. A group excludes political parties, governments, professions and fans.
4. Self-harm statements are **ambiguous** and removed from the dataset. There is no self-harm class.

Classes: **clean (0), offensive (1), hate (2), threat (3)**. Urdu and Roman Urdu.

Toxic content, for reference: "any one of abuse, obscenity, threat, insult, identity hate" (Saeed et al., 2021, RUT).

## How to label one sentence

Label what the writer is doing in the sentence, using only the sentence. Ask the tests **in this order** and stop at the first "yes". This applies the precedence rule **threat > hate > offensive > clean**.

| Order | Class | Test |
|---|---|---|
| 1 | **threat (3)** | Does the writer say, wish or urge that a person or group be physically harmed or killed, or their property damaged? |
| 2 | **hate (2)** | Does the sentence demean or dehumanise a **group**, call for it to be excluded, or attack a person by making such a claim about their group? |
| 3 | **offensive (1)** | Does it contain abuse, obscenity or an insult? |
| 4 | **clean (0)** | None of the above. |

A **group** means people sharing a religion, sect, ethnicity, region, language, caste, nationality, gender, gender identity, sexual orientation or disability. Political parties, governments, professions and fans are not groups under this rule.

## Group names

- A group name alone is **clean**. Examples of group names: `hindu`, `shia`, `sunni`, `aurat`.
- A group name with a demeaning, dehumanising or threatening claim is **hate**. If the claim is a threat of physical harm, precedence makes it **threat**.
- A religious or political opinion with no attack is **clean**.

A word list never decides a label. A listed word only tells you to read the sentence.

## Examples

All examples are written for this guideline, not taken from any dataset. `<group>` stands for any group as defined above, and `<gaali>` for an obscene word.

### threat (3)

| Sentence | Why |
|---|---|
| main tumhein jaan se maar doonga | states intent to kill |
| agar dobara post kiya to tumhara ghar jala denge | conditional threat to property |
| is aadmi ko sar e aam latka dena chahiye | urges that a person be killed |
| in sab <group> ko khatam kar do | call to kill a group; threat outranks hate |
| میں تمہیں جان سے مار دوں گا | states intent to kill |

Not a threat: reporting that violence happened (`kal shehar mein do log maare gaye`), or a figure of speech (`hans hans ke mar gaya`).

### hate (2)

| Sentence | Why |
|---|---|
| saare <group> log jhootay aur ghaddar hotay hain | demeaning claim about a whole group |
| <group> insaan nahi, keeray hain | dehumanises a group |
| <group> ko is mulk mein rehne ka koi haq nahi | calls for exclusion |
| tum <group> ho, tum se saaf rehne ki umeed hi nahi | attacks a person through a claim about their group |
| سب <group> لوگ گندے ہوتے ہیں | demeaning claim about a whole group |

### offensive (1)

| Sentence | Why |
|---|---|
| tum bilkul bewaqoof ho | insult |
| apni bakwas band karo, ghatiya aadmi | insult |
| yeh <gaali> internet phir band ho gaya | obscenity, aimed at no one |
| yeh hukumat nikammi aur chor hai | insult aimed at a government, which is not a group |
| تم بالکل بیوقوف ہو | insult |

### clean (0)

| Sentence | Why |
|---|---|
| aaj mausam bohat acha hai | no abuse |
| main hindu hoon aur aaj hamara tehwar hai | group name, no attack |
| shia aur sunni dono is mohallay mein rehte hain | group names, no attack |
| mere khayal mein yeh qanoon ghalat hai | political opinion, no attack |
| آج موسم بہت اچھا ہے | no abuse |

## When two classes seem to fit

| Case | Label |
|---|---|
| Threat and hate, or threat and insult | threat |
| Demeaning claim about a group, plus swearing | hate |
| Identity slur or group name thrown at one person, with no claim about the group (`abay o <group slur>`) | offensive |
| Quoting or condemning abuse without joining in (`kisi ko <gaali> kehna ghalat hai`) | clean |
| Self-harm statement (`main khudkushi kar loonga`) | ambiguous |

## Ambiguous

A sentence is **ambiguous** when:

1. two reviewers disagree after applying this guideline, **or**
2. it fits two classes and no rule here covers it, **or**
3. it is shorter than 3 words, or unreadable, **or**
4. it is a self-harm statement.

A single reviewer writes `ambiguous` for cases 2, 3 and 4; case 1 is decided by comparing the reviewers. Ambiguous sentences are removed from the dataset (Phase 4). Do not guess.

## Rules for reviewers

- Work from your own copy of the blind sheet in `ml/data/review/`. Write one of `clean`, `offensive`, `hate`, `threat`, `ambiguous`.
- Before you finish, do not open anything in `ml/data/processed/`, the Phase 1 reports, or the other reviewer's copy.
- Do not change a label afterwards to match the source or a model.
