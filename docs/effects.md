# Effects design

How the battle should look and feel. The target is the satisfying "elemental reaction" feedback
of an anime action RPG, translated to a small pixel grid. Everything here is drawn into the same
pixel buffer as the simulation, so the look stays consistent.

## Principles

1. **Every reaction is readable at a glance**: a distinct color, shape, and sound.
2. **Big feedback for big moments**: small hits stay quiet, reactions get shake, flash, and a short freeze.
3. **Pixel-native**: diamond and square particles, hard edges, no blur. Glow is a few extra pixel rings.
4. **Budgeted**: at most 300 particles at once; a config flag turns heavy effects off on weak phones.

## Element colors

| Element          | Main color | Highlight | Used for                      |
| ---------------- | ---------- | --------- | ----------------------------- |
| Fire             | `#ff7043`  | `#ffd54f` | Particles, damage numbers, UI |
| Water            | `#4fc3f7`  | `#e1f5fe` | Particles, damage numbers, UI |
| Electro          | `#b388ff`  | `#fff59d` | Particles, damage numbers, UI |
| Stone            | `#ffb74d`  | `#fff3e0` | Particles, damage numbers, UI |
| Steam (reaction) | `#eceff1`  | `#ffffff` | Vapor cells and burst         |

## Reactions

| Reaction    | Trigger                         | Visual                                                          | Sound       | Feel                 |
| ----------- | ------------------------------- | --------------------------------------------------------------- | ----------- | -------------------- |
| Steam Burst | Fire meets water                | White-orange puff of rising vapor cells, expanding ring         | Steam Burst | Light shake          |
| Chain Shock | Electro touches connected water | Violet arc running through the water body, cells flicker yellow | Chain Shock | Flash, tiny freeze   |
| Overblast   | Fire meets electro              | Expanding shockwave ring, cells cleared, bright white flash     | Overblast   | Strong shake, freeze |

An enemy also carries an **aura** from the last element that touched it. Hitting it with a
different element triggers a reaction bonus on top of the normal damage (see `docs` for the table
once the enemy system exists).

## Damage numbers

- Floating text that rises about 12 px and fades over 0.7 s.
- Colored by element; a reaction adds a small label above the number, for example `STEAM BURST`.
- Bigger font for reactions, smaller for plain hits. Numbers snap to whole pixels.

## Aura indicator

- A small row of 1 to 3 dots above the enemy, in the aura's color.
- The dots shrink as the aura timer decays and flash when a reaction consumes them.

## Camera and timing

| Effect          | Value                                                      |
| --------------- | ---------------------------------------------------------- |
| Screen shake    | 1 to 3 px, decays over 200 ms; Overblast uses the maximum  |
| Hit stop        | 40 to 60 ms freeze on reactions only (never on plain hits) |
| White flash     | One frame at 40% opacity for Overblast and enemy defeat    |
| Enemy hit flash | Enemy cells turn white for 2 frames                        |

## Character burst cut-in

When a character uses their burst:

1. The screen dims to about 60% for 300 ms.
2. A ring in the element's color expands from the character (Bresenham circle).
3. The character portrait slides in from the side and out again.
4. The burst effect fires on the frame the portrait is fully in.

## Ambience

- Faint floating motes drifting upward, tinted by the active element.
- A slow color shift in the sky gradient to separate waves.
- Ground "ley lines": thin glowing pixel lines on the floor that pulse when ink regenerates.

## UI feel

- Warm cream and gold frames with a soft inner glow, pixel-perfect borders.
- Buttons ease in with a 120 ms overshoot; ink bar fills with a subtle shimmer.
- Victory and defeat panels slide in with the matching sting.

## Config hooks (to add in `src/config.ts` when implemented)

`effects.maxParticles`, `effects.screenShake`, `effects.hitStopMs`, `effects.reducedMotion`.
`reducedMotion` must disable shake and flashes for accessibility.
