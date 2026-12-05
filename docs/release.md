# Release checklist

Everything needed to publish the game. Steps marked **(you)** need your accounts or a decision.

## Before publishing

- [x] `npm run check` passes (typecheck, formatting, unit tests, balance guardrails).
- [x] `npm run package` builds `elemental-canvas-itch.zip` (about 1.7 MB, `index.html` at the root).
- [x] Layout checked in the browser at phone sizes: landscape 844x390 and portrait 375x812.
- [ ] **(you)** Play on a real Android phone and a real iPhone: touch painting, the ability buttons,
      sound after the first tap, and the frame rate (`?debug` shows it).
- [ ] **(you)** Choose a license for the code (for example MIT) or keep "all rights reserved".
- [ ] **(you)** Decide the final character names (Ember, Marin, Terra, Volt are placeholders).
- [ ] **(you)** Sound effects and voices are from the ElevenLabs **free plan**: attribution is shown
      in the game and the README, and there is **no commercial license**. Keep the game free, or
      regenerate on a paid plan before selling it.
- [ ] **(you)** Delete the ElevenLabs API key that was pasted into a chat and create a new one.

## GitHub Pages (a free play link)

The repository is private, and Pages on a private repository needs a paid GitHub plan. The Pages
workflow is skipped while the repo is private, so pushes stay green.

1. **(you)** Make the repository public: GitHub > Settings > General > Danger Zone > Change visibility.
2. **(you)** Settings > Pages > Source: **GitHub Actions**.
3. Push any commit (or run the workflow by hand). The game appears at
   `https://renaw223.github.io/elemental-canvas/`.

## itch.io

1. `npm run package`, or download the `elemental-canvas-itch` artifact from the latest CI run.
2. **(you)** On itch.io: Upload new project.
3. Fill in the page:

| Field              | Value                                                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title              | Elemental Canvas                                                                                                                                    |
| Short description  | Draw shapes that turn into attacks and defend the shrine.                                                                                           |
| Classification     | Games                                                                                                                                               |
| Kind of project    | HTML                                                                                                                                                |
| Upload             | `elemental-canvas-itch.zip`, tick "This file will be played in the browser"                                                                         |
| Viewport           | 960 x 540                                                                                                                                           |
| Frame options      | Mobile friendly (landscape), Fullscreen button                                                                                                      |
| Genre              | Action                                                                                                                                              |
| Tags               | pixel-art, drawing, fantasy, elemental, physics, touch, singleplayer                                                                                |
| Pricing            | No payments (free plan audio, see above)                                                                                                            |
| Generative content | Sound: yes (ElevenLabs sound effects and voices). Code: tick it if the code-assistant category applies to how this was made. Graphics and text: no. |

Suggested page text:

> Elemental Canvas is a small fantasy battle where what you draw becomes your attack. Draw a
> square and a cube falls, draw a triangle and a pyramid fires spikes where its tip points, draw a
> circle and a sphere bounces at the enemy. Cut a line through the enemy for a slash, draw a line
> in the air for a mirror that turns shots back, or draw a V for a boomerang.
>
> Four companions bring Pyro, Hydro, Electro, and Geo. Their paint falls, flows, burns, and
> sparks on the field: mix Hydro and Pyro into a Vaporize, send lightning through a pool for an
> Electro-Charged, or paint a stone wall in front of the shrine. Each hero charges their own
> burst their own way. Protect the shrine through eight levels, each ending with a boss that
> changes the rules, up to the Ice Dragon on the Frozen Peak.
>
> Controls: drag to draw, A and D walk, W or Space jump, 1 to 4 choose a companion, E skill,
> Q burst, C clear, P pause, M sound, F full screen. Works on desktop and on phones (landscape is
> best). Music and effects volume are under Options.
>
> Sound effects and voices generated with elevenlabs.io.

4. **(you)** Save as draft, open it on a phone, then publish.
