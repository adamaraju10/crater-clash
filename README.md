# Crater Clash

An original turn-based tank artillery game for 2 to 8 players. Play on one shared screen, or online with friends on their own laptops and phones. Bots can fill any seat.

**Play:** https://nturaga.github.io/crater-clash/

**Code:** https://github.com/nturaga/crater-clash

Plain HTML, JavaScript and canvas: no build step and no downloaded art or sound. Online play loads the small PeerJS library only when you host or join a room.

## Playing together online

1. One person opens https://nturaga.github.io/crater-clash/ and presses **Host online room**.
2. Everyone else opens the join link (or presses **Join with a code** and types the room code).
3. Each person who joins gets a seat. The host presses **Start**.

The host's browser runs the game, so the host keeps the page open. If someone leaves, a bot takes over their tank. Online play connects browsers directly through the free PeerJS service, so some strict school or office networks may block it.

## Controls (on your turn)

- **Aim:** Left/Right or A/D (hold Shift for fine moves)
- **Power:** Up/Down or W/S
- **Weapon:** Q/E or Tab
- **Fire:** Space
- **Phone or mouse:** drag from your tank to aim, use the buttons along the bottom, tap FIRE

On the setup screen, click a seat (or press 1 to 8) to make it a player, a bot or empty. R changes the number of rounds.

## Arsenal (the same for every tank)

| Weapon | What it does |
|---|---|
| Light Shell | Unlimited basic shot |
| Heavy Shell | A bigger, harder hit |
| Mini Nuke | Wide blast |
| Big Nuke | Huge blast |
| Doomsday Shell | The big one |
| Cluster Bomb | Splits into 6 at the top of its arc |
| Bouncer | Bounces 3 times, then blows |
| Roller | Rolls downhill into dips |
| Fire Bomb | Sets the ground on fire |
| Dirt Mound | Piles up a hill of dirt |
| Dirt Digger | Scoops out a big hole |
| Shield | Soaks up 50 damage in the next round |
| Parachute | No damage from one fall |

Everyone earns cash each round from damage dealt, knockouts and round wins, then restocks in the shop. Stock carries over between rounds. Wind changes every turn.
