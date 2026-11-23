# Skills, bursts, and party controls

Notes for milestone M5, built from the reference screenshots and a check of how action RPGs of
this kind lay out their combat controls. This is design input, not a copy: characters, names,
icons, and effects are drawn from scratch for this game.

## How the reference controls work

| Part     | Behaviour in the reference genre                                                       |
| -------- | -------------------------------------------------------------------------------------- |
| Skill    | One button (key E). Short cooldown, usable any time it is ready. Often makes energy    |
| Burst    | One button (key Q). Needs a full energy bar, then has its own cooldown                 |
| Energy   | Filled by picking up element particles and by hitting enemies. Burst cost varies       |
| Party    | Up to four characters, switched with number keys 1 to 4 or by tapping a portrait       |
| Mobile   | Burst and skill buttons sit near the thumb on the right side, the burst slightly apart |
| Cooldown | Shown as a dial or sweep on the button, with the remaining seconds in the middle       |

Sources: [GameWith control guide](https://gamewith.net/genshin-impact/article/show/40478),
[Game8 key table](https://game8.co/games/Genshin-Impact/archives/297508),
[Gamepressure controls](https://www.gamepressure.com/genshin-impact/controls/z1db83).
Layout details on mobile varied between guides, so the layout below is our own decision.

## Our adaptation

The painting hand and the ability hand never conflict: the left thumb or mouse paints, the right
thumb taps buttons.

```
 landscape phone
 +----------------------------------------------------------+
 | ink / shrine bars           WAVE 2 / 5 + enemy bar  sound |
 | (1) party column                                          |
 | (2)            painting area                              |
 | (3)                                       [Q burst]       |
 | (4)                                       [E skill]       |
 +----------------------------------------------------------+
```

- **Party column (left):** four round portraits with the element icon on the corner and the key
  number. The active one has a gold ring. Tapping one switches the brush element and the skill.
- **Skill button (E):** round, element colored ring, cooldown sweep, seconds in the middle.
- **Burst button (Q):** larger. An energy ring fills around it. When full it pulses and glows.
- **Energy:** gained from reactions (Vaporize, Electro-Charged, Overloaded), from reaction damage to
  the enemy, and a little from painting. Spending it triggers the burst cut-in described in
  `docs/effects.md`.
- **Size:** buttons at least 48 px so a thumb never misses; the burst 56 px.
- **Keys:** 1 to 4 party, E skill, Q burst, C clear, M mute.

## Placeholder cast (names can change)

| Slot | Element | Placeholder | Skill idea                             | Burst idea                                |
| ---- | ------- | ----------- | -------------------------------------- | ----------------------------------------- |
| 1    | Pyro    | Ember       | A flame arc thrown along the ground    | Wide fire pillar that scorches the enemy  |
| 2    | Hydro   | Marin       | A rolling wave pushed across the field | Rain that fills the field with water      |
| 3    | Geo     | Terra       | Raises a stone pillar where tapped     | A ring of crystals that shield the shrine |
| 4    | Electro | Volt        | A fork of lightning from the sky       | Storm: repeated strikes on the enemy      |

Passives (brush perks), for example Pyro embers burn a little longer, Hydro has a wider brush, Geo
walls cost less ink, Electro chain shocks reach farther, are tuned in M5e.

## Effect looks taken from the references

| Element | Traits to reproduce in pixels                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------ |
| Pyro    | Orange to red glowing arcs with a white-hot core, floating ember sparks, four-point glints, crescent slashes |
| Hydro   | A swirl or spiral shape, white-blue crest highlights, bubbles and droplets, star glints                      |
| Electro | Forked violet lightning with a pale core and a soft glow, vertical strike columns, dark surround             |
| Geo     | Golden orbiting rings and crystal shards, warm light, shards that hang in the air                            |

Shared rules: a bright core and a colored halo, a few four-point star glints, small particles
that linger, and a short dark dim behind the biggest effects so they pop.

The emblem shapes (flame ring, swirl, bolt, crystal) inform the party icons: keep them simple, a
single filled shape, readable at 24 px.
