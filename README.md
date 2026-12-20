# Crater Clash

**Version 1.0** (see [CHANGELOG.md](CHANGELOG.md))

An original turn-based tank artillery game for 2 to 8 players. Play on one shared screen, or online with friends on their own laptops and phones. Bots can take any seat.

**Play:** https://nturaga.github.io/crater-clash/

**Code:** https://github.com/nturaga/crater-clash

## Quick start

1. Open the play link.
2. On the setup screen, tap a seat (or press 1 to 8) to make it a player, a bot or empty, and tap **Rename** to change its name. You need at least 2 tanks.
3. Press **START** (Enter).

Players take turns. On your turn, aim, set the power, pick a weapon and fire. Every tank's health shows above it and in the strip under the top bar. The last tank standing wins the round, and the player with the most round wins takes the match.

## Controls

**Keyboard (on your turn)**

- **Aim:** Left/Right or A/D (hold Shift for small moves)
- **Power:** Up/Down or W/S
- **Change weapon:** Q/E or Tab
- **Fire:** Space
- **Menu (pause, quit, leave a room, exit full screen):** Esc, or the Menu button at the top left
- **Sound on or off:** M

**Phone or tablet:** hold it sideways. The game fills the screen with big **Aim left**, **Aim right**, **Power +**, **Power -**, **Prev weapon**, **Next weapon**, **FIRE** and **Menu** buttons down both sides. The Menu lets you quit the match, leave an online room or exit full screen. You can also drag from your tank to aim. On Android, the **Full screen** button on the setup screen hides the browser bars. Held upright, the game asks you to turn the phone sideways.

**Mouse:** drag from your tank to aim, or use the buttons along the bottom.

**Setup screen keys:** 1 to 8 change seats, S opens settings, R changes the number of rounds, H hosts an online room, J joins one, Enter starts.

## Playing together online

1. One person opens the game and presses **Host online (H)**, then picks a name.
2. They share the room code, or press **Copy join link** and send the link.
3. Everyone else opens the link (or presses **Join a room (J)** and types the code), then picks a name. Each person gets their own seat and plays from their own laptop or phone, and can tap **Rename** on their seat to change their name before the game starts.
4. The host sets up bots and settings and presses **START**.

The host's browser runs the game, so the host keeps the page open until the match ends. If someone leaves, a bot takes over their tank. If someone joins mid-match, they take over a bot's tank or join at the next round. Online play connects browsers directly through the free PeerJS service, so some strict school or office networks may block it.

## Match settings

Press **Settings (S)** on the setup screen. Choices are remembered on each device, and in an online room the host's settings apply to everyone.

- **Rounds:** 1, 3, 5, 7 or 10 (default 3)
- **Wind:** off, calm, normal or wild (default Random). Wind shifts a little every turn unless it's off. The top of the screen shows its strength and direction.
- **Gravity:** moon, normal or heavy (default Random)
- **Hills:** flat, rolling or mountains (default Random)
- **Screen edges:** bounce, open or wrap (default **Bounce**, so shells rebound off the side walls, which are drawn in yellow and grey). Open lets shells fly off the screen. Wrap sends them out one side and back in the other.

**Random** lets the game pick a new choice every round. The round banner and the top bar show what it picked. **Randomize all** sets every setting to Random, and **Defaults** goes back to the starting setup.

## Arsenal (the same for every tank)

| Weapon | What it does | Shop price | You start with |
|---|---|---|---|
| Light Shell | Basic shot | free | unlimited |
| Heavy Shell | A bigger, harder hit | $40 | 3 |
| Mini Nuke | Wide blast | $120 | 1 |
| Big Nuke | Huge blast | $250 | 0 |
| Doomsday Shell | The big one | $500 | 0 |
| Cluster Bomb | Splits into 6 at the top of its arc | $100 | 1 |
| Bouncer | Bounces 3 times, then blows | $60 | 0 |
| Roller | Rolls downhill into dips | $60 | 0 |
| Fire Bomb | Sets the ground on fire | $90 | 0 |
| Dirt Mound | Piles up a hill of dirt | $40 | 1 |
| Dirt Digger | Scoops out a big hole | $40 | 1 |
| Shield | Soaks up 50 damage, switches on at the start of the next round | $120 | 0 |
| Parachute | Opens by itself and stops damage from one fall | $60 | 0 |

## Cash and the shop

After each round, every tank earns cash: $50 for taking part, $1 per point of damage dealt (up to $250), $100 per knockout and $150 for winning the round. Between rounds each player shops on their own device (or in turn on a shared screen). Tap an item to buy one; on a keyboard, arrows pick, Space buys and Enter finishes. Anything you don't use carries over to later rounds. Bots shop for themselves.

## Tips

- Tanks fall when the ground under them is blown away. A long fall hurts unless you have a parachute.
- With Bounce on, a shot that misses can come back off the wall, toward you as well as your enemies.
- Ramp up with Heavy Shells and save the nukes for when tanks are bunched together.

## Built with

Plain modern JavaScript, HTML5 canvas and Web Audio: no frameworks, no build step and no downloaded art or sound. Online rooms use WebRTC through the PeerJS library, which loads only when you host or join.

## Privacy

The page uses Cloudflare Web Analytics to count visits. It's privacy-friendly: it sets no cookies and doesn't track players across sites. The game itself collects nothing; names and settings stay on each device.

## License

Copyright (c) 2026 Nitesh Turaga. All rights reserved.
