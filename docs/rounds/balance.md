# Balance rounds

Strength is measured, not guessed: bots play whole games with the real rules (see
`tests/balance-harness.ts`), once with the numbers of the last release and once with the new ones.

## Round 1, 27 December 2026

**What the bots showed.** Each hero fought alone, and the party fought every level.

- Ember is the damage hero and has to stand close, yet her skill hit for less than Rime's.
- Volt lost alone from level 2 on: he keeps his distance, but nothing gave him the time he needs.
- Level 8 took a casual player almost nine minutes, after under four on level 7.

**What changed.** Weak parts went up; no hero went down.

| Part                     | Before      | After                                     |
| ------------------------ | ----------- | ----------------------------------------- |
| Ember, Flame Arc         | 30 damage   | 38 damage                                 |
| Volt, Thunderfall        | damage only | also pushes every foe's attack back 0.8 s |
| Rune (Polar Rose)        | 15 damage   | 11 damage                                 |
| Level 7, time per attack | 0.7         | 0.75 (more is slower)                     |
| Level 8, enemy health    | x3          | x2.5                                      |

**What the bots say now** (level 8, ten games each):

| Player        | Wins before | Wins after | Time before | Time after |
| ------------- | ----------- | ---------- | ----------- | ---------- |
| Casual        | 40%         | 70%        | 527 s       | 446 s      |
| Good          | 40%         | 90%        | 246 s       | 218 s      |
| Button masher | 10%         | 10%        | 391 s       | 334 s      |

Hammering the buttons still loses, so the last level kept its teeth. Ten games are few: read a
difference of one or two wins as chance.

**Tried and dropped.**

- A stronger sword for Ember (7 a hit instead of 6, 7 on the last instead of 5): alone she still lost
  levels 3 and 4, so it was not the sword that held her back.
- Faster attacks on levels 3 to 6, for a smoother climb to level 7: hardly any effect.
- The rune one level earlier, on level 6: the step to level 7 stayed as steep.

**Still open.** Ember, Marin and Volt cannot win level 3 or 4 alone, while Terra and Rime can. The game
is made for the whole party, so this is a note for the next round, not a fault.
