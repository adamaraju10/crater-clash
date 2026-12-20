# Online rooms Worker

`worker.js` runs Crater Clash's online rooms on Cloudflare's free Workers plan. Each room code gets its own small Durable Object that passes messages between the host's page (which runs the game) and up to 7 other players. Only pages on https://nturaga.github.io can connect. `wrangler.toml` at the top of the repo tells Cloudflare how to deploy it.

On the Workers Free plan nothing is charged. If a daily free limit is ever reached, rooms stop working until the limits reset at midnight UTC.

## Deploy (phone or laptop)

1. In the Cloudflare dashboard, open **Workers & Pages** and choose **Create application**.
2. Choose to import from **GitHub**, allow Cloudflare to see only the `crater-clash` repository, and pick it.
3. Keep the project name `crater-clash` (it must match `wrangler.toml`) and keep the other settings as they are. Choose **Save and Deploy**.
4. When the build finishes, open the Worker's `workers.dev` address. It should say "Crater Clash rooms are running."
5. Put that address in `ROOMS_URL` at the top of `game.js`.

Copyright (c) 2026 Nitesh Turaga. All rights reserved.
