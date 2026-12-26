# Word War buzzer: protocol

The server keeps the buzzer state and is the only one that decides. The big screen says which word is up. The host decides who is right. Players can only press.

Rules: `src/buzzer/turns.js` (pure). Server: `server/buzzer.js`, `server/players.js`. Client for the big screen and the controller: `src/buzzer/host.js`. Player page: `buzzer.html`, `src/buzzer/player-main.js`.

## 1. The big screen reports the word: `stage.race`

One optional field in the `stage` of the existing `report` message (`POST /api/screen`):

    race: { word: 0, phase: 'locked' | 'open' | 'done' }   or null

| Word War scene | race |
| --- | --- |
| phase `ready` or `clue` | `{ word, phase: 'locked' }` |
| phase `scramble` (letters on screen) | `{ word, phase: 'open' }` |
| phase `answer` | `{ word, phase: 'done' }` |
| phase `over`, another scene, still loading | `null` |

`raceOf(game.state)` from `src/buzzer/host.js` makes this. The buzzers open when `race` changes to `open`. Sending the same report again changes nothing. `null` holds the turn; coming back to the same word continues it (Scoreboard and back, reload). Undo from the answer to the letters opens the word again for every team.

The teams come from `stage.teams`, which is already sent. An eliminated team disappears from that list, so its phone loses its buzzer at once. A new name keeps the phone.

Until `race` is sent, the buzzers stay locked. An old big screen without the field keeps working.

## 2. What the server sends to the big screen and to every controller

On `/api/screen/events` and `/api/controller/events`, once after connecting and after every change:

    { type: 'buzzer', buzzer: {
      mode: 'hands' | 'phones',
      seconds: 5,
      code: 'K7QPMX' | null,
      address: '192.168.1.20:4180/buzz' | null,
      link: 'http://192.168.1.20:4180/buzzer.html#j=K7QPMX' | null,
      phase: 'locked' | 'open' | 'answer' | 'done',
      away: false,
      up: true,
      word: 0 | null,
      turn: 12,
      first: 'team-1' | null,
      winner: 'team-1' | null,
      left: 4200,
      late: false,
      teams: [{ id: 'team-1', name: 'TEAM 1', phone: 'none' | 'on' | 'away', asked: false, locked: false }]
    } }

- `code`, `address`, `link` are null in `hands` mode. Draw the QR from `link`. Show `address` and `code` for a phone that cannot scan.
- `first`: the team that answers now. `left`: milliseconds left at the moment of sending. `late`: the time is over; nothing happens until the host decides.
- `winner`: set by `right`. It does not give points.
- `locked`: this team must wait for another team.
- `asked`: a second phone asks for this team's place. `phone: 'away'`: the phone dropped; its place is kept.
- `up`: the letters are on the screen, so the turn actions can be used.
- `teams` is in the same order as `stage.teams`, so the index can be used for `win:<i>:<points>`.

## 3. What the host may send

Controller: `POST /api/controller`. Big screen: `POST /api/screen`, with `screen` as in its other messages.

    { type: 'buzzer', id: '<new random id>', action: '<action>', turn: <buzzer.turn> }

| action | works when | effect |
| --- | --- | --- |
| `mode:phones`, `mode:hands` | always | Switches, also in the middle of a word. With the letters up, `phones` opens the buzzers at once. |
| `seconds:N` | 2 to 60 | Answer time from the next buzz on. |
| `right` | a team answers | Word over, that team is `winner`. |
| `wrong` | a team answers | For wrong and for too slow. That team is locked, the others may buzz. When every team is locked, all but the last one may buzz again. |
| `nobody` | letters up, not done | Word over without a winner. Showing the answer (`race.phase: 'done'`) does the same. |
| `open-all` | letters up | Everybody may buzz; repairs a wrong press on Right, Wrong or Nobody. |
| `give:<team id>` | buzzers open | The host gives the turn by hand (raised hand, broken phone). |
| `free:<team id>` | a phone has the place | Frees the place. That phone cannot take the same team again for 20 seconds. |
| `new-code` | phones | New player code; connected phones stay. |
| `clear` | phones | Disconnects all phones and makes a new code. |

Answers: `{ ok: true }`, or `{ ok: false, reason }` with `changed` (the turn moved on: look, then press again) or `nothing` (not possible now). The same `id` sent again counts once.

## 4. Client module: `src/buzzer/host.js`

    import { createBuzzerHost, hostSteps, hostText, raceOf } from '../buzzer/host.js';

    const buzzer = createBuzzerHost({
      send: (body) => post('/api/controller', body),
      onChange: (state) => draw(),
    });

    if (buzzer.receive(message)) return;
    buzzer.press('wrong');

- Big screen: `send: ({ type, ...more }) => tell(type, more)`.
- `buzzer.state`: the object of part 2, null before the first message. `buzzer.left`: milliseconds left now, for a countdown.
- `hostSteps(state)`: the buttons that can be used now, as `[{ action, label }]`; empty in `hands` mode. `hostText(state)`: one line that says what happens.

## 5. Players

| Request | Meaning |
| --- | --- |
| `GET /buzz` | Short address, leads to `/buzzer.html` |
| `GET /api/buzzer/events` | `{ type: 'player', … }`, `{ type: 'gone', reason }`, `{ type: 'ping' }` |
| `POST /api/buzzer` `{ type: 'join', code }` | Gives the player cookie |
| `{ type: 'team', team }` | Takes a team; refused as `taken`, `freed`, `no-team`, `has-team`, `off` |
| `{ type: 'leave' }` | Changes team; not while the buzzers are open |
| `{ type: 'buzz', turn }` | Result: `first`, `other`, `early`, `locked`, `stale`, `done`, `off`, `no-team` |
| `{ type: 'here' }` | Heartbeat every 3.5 seconds; `away` after 12 seconds without one |

A player gets: the names of the teams, its own team, the state of its button, who was first and the time left. Never the stage, the clue, the letters, the answer, the points or a code.

Fairness: the first complete message to arrive wins. An early press locks that phone for 1.5 seconds; more presses do not make it longer. A press that was on its way while the letters opened counts, up to 1 second. The phone never repeats a lost press by itself.

Dropped phone: its place and its turn stay. The same browser gets them back by itself. Another phone gets the place only after the host frees it.

## 6. Protection

- Player cookie `celebrity_bluff_player` is HttpOnly, SameSite=Strict and sent to `/api/buzzer` only. Players are kept apart from controllers: a player secret opens nothing in `/api/controller`, `/api/questions` or `/api/pictures`.
- The player code cannot be used to connect a controller, and the other way round.
- At most 12 players with 2 streams each. They use no controller places.
- 6 wrong codes a minute, 60 requests at once then 20 a second, for each address. 10 presses at once then 5 a second for each player. Messages up to 256 bytes with exact shapes.
- At most 40 connections for each address on the Wi-Fi side.
- After a restart of the show program, the mode is `hands` again and phones scan again.

## Connected (2026-12-26)

- `src/game/round-2-game-main.js` gives `race`, `src/show/player.js` puts it in the stage.
- Big screen: `src/show/buzz-banner.js` shows who buzzed first with the seconds, "Time is up!" and who may buzz next. It never shows a player code.
- Controller: the steps `connect`, `rules-buzz`, `buzz-open`, `buzz`, `buzz-next` in `src/show/guide.js`, and the page "Players' buzzer code" in `src/show/guide-sheets.js`.
- Right on a buzz: the big screen shows the word and gives that team the points (`settleBuzz` in `src/show/player.js`), as one step for Undo. Undo of a buzz sends `open-all`, Undo of Wrong sends `give:<team>`.
- Check: `node tools/guided-show-check.mjs <build folder> buzzers` and `node tools/guided-edges-check.mjs <build folder> buzzers`.
