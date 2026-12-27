# Key Steps Piano

A tablet app that teaches young children piano step by step, using colors and finger numbers.

- 22 short lessons in 6 units: meet the keyboard, right-hand fingers, first songs, five-finger songs, left hand, moving up
- Traditional and public-domain songs only
- Multiple player profiles with stars, stickers and badges
- Grown-ups view (behind a times-table question) with practice time, skills learned and the notes children miss most
- Hears the real keyboard through the tablet microphone, a USB-MIDI cable, or on-screen touch keys
- A Family Hub button in the same corner of every screen, and a lesson left partway can be picked up again
- Installs from Chrome as an app and works offline

## Install on an Android tablet

1. Open https://nischalrana.github.io/key-steps-piano/ in Chrome.
2. Tap ⋮ → **Install app** (or **Add to Home screen**).
3. Open Key Steps → **For grown-ups** → **Your keyboard** → **Use microphone** → **Allow**.

Progress is stored on the device. If you are signed in to the [Family Hub](https://github.com/nischalrana/family-hub), it also matches across your devices (`sync.js`). Choose who is who under **For grown-ups** → **Family Hub**. Use **Back up progress** now and then.

If another family signs in to the hub on the same device, this family's players are set aside and hidden. They come back when this family signs in again.

## Deploy

Every push to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`
(Settings → Pages → Source must be set to **GitHub Actions**).
