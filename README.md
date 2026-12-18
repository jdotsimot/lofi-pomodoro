# Evening Desk — Lo-Fi Pomodoro

A self-contained, zero-dependency lo-fi evening Pomodoro timer with custom scene artwork, a built-in Web Audio API beat & ambient soundscape mixer, quick notes, and Glass/Zen view modes.

## Features

- **Pomodoro Timer**: Focus / Short break / Long break modes (25 / 5 / 15 min defaults, customizable), SVG countdown ring, 4-round session dots, keyboard shortcuts (`Space` to start/pause, `R` to reset, `Esc` to exit Zen mode).
- **4 Dynamic Scene Themes**:
  - **Evening Desk** (Amber)
  - **Zen Cafe** (Matcha)
  - **Sunset Terrace** (Clay)
  - **Midnight Lounge** (Plum)
- **Glass & Zen Modes**: Switch cards to faded frosted-glass clouds (**Glass**) or hide cards completely behind a minimal floating timer pill (**Zen**) to enjoy the full-bleed background artwork.
- **Built-in Web Audio Lo-Fi Mixer**: 76 BPM swung dusty boom-bap drums, 4-bar jazzy Rhodes chord loop, balanced stereo soft rain + light breeze, warm vinyl crackle, and a completion chime — zero external audio files.
- **Focus Tasks & Quick Notes**: Add, check off, pin a task inside the timer ring, and jot quick scratchpad notes — all persisted in `localStorage`.

## Run Locally

```bash
python3 -m http.server 4173 --bind localhost
```

Then open `http://localhost:4173`.
