# Celebrity Bluff study game

A free classroom game show in a browser. One computer runs the big screen, and phones on the same Wi-Fi are the controllers. It has Fact or Bluff, Word War, Top 10, Final Four, a Jackpot and a Scoreboard, and you can type your own questions.

It is made by a fan, inspired by the Philippine TV game show. It is not connected with, approved by or paid for by the show or its network.

## Play it

You need Node.js 22 or newer.

```
npm install
npm run build
node server/show.js
```

Open the address it prints, press Start the show, and scan the code with a phone. The host's script is in `docs/Celebrity-Bluff-Program-Rundown.pdf`, and every step on the phone is in `docs/Celebrity-Bluff-Controller-Help.pdf`.

## Work on it

- `src/game`: the games and their sample questions
- `src/show`: the big screen, the controller and the question editor
- `server`: the small local server, with no other packages
- `launch` and the `.bat` files: install and start without typing commands
- `npm test`: the automatic tests

## Licence

The code is under the MIT licence, see `LICENSE`. The fonts in `public/fonts` have their own free licences, in `public/licenses`. Word War uses Gill Sans Ultra Bold when it is already installed on the computer. That font is not included.
