# Wanberg Games

The home page for our games: https://cwanberg.github.io/

- [Riftbeasts](https://cwanberg.github.io/riftbeasts/)
- [Sir Donut Adventure](https://cwanberg.github.io/sir_donut_adventure/)
- [Sir Donut and the Quest for the Sacred Strawberry](https://cwanberg.github.io/sir_donut/)
- [Little Guy Get Home](https://cwanberg.github.io/little-guy-get-home/)

## Sign-in and online saves
Anyone can play without signing in, and progress stays in that browser. Family members can sign in with Google on the home page. Each one then has their own progress, kept in the browser and online, on any device.

- `family.js` does all of it: sign-in, saving, and asking which progress to keep when two devices disagree. Every game page loads it from here (`/family.js`), so update this file first.
- The online part is a free Firebase project. Its rules let people on the family list reach only their own saves. The list is kept in the project, never in these files.

© 2026 Wanberg. All rights reserved. Text is set in Asap Condensed (SIL Open Font License, see `font-license.txt`).
