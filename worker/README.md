# Relay Worker

`worker.js` is a small Cloudflare Worker that gives Crater Clash short-lived TURN relay logins, so players on strict home or phone networks can still join online rooms. It runs in the Cloudflare account, not on GitHub Pages.

It needs two Worker secrets from a Cloudflare TURN key (Realtime > TURN Server): `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. The key never appears in the game page. Only https://nturaga.github.io may request logins, and each one lasts 4 hours.

Copyright (c) 2026 Nitesh Turaga. All rights reserved.
