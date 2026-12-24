# duc99nd.github.io

My personal site: [duc99nd.github.io](https://duc99nd.github.io/)

On the first screen, a water buffalo grazes on my real GitHub contribution calendar. It walks by itself until you press **Play it yourself**. Then lead it with the arrow keys, W A S D, a swipe or the buttons on a phone, and eat all the grass as fast as you can.

## How it works

- Plain HTML, CSS and JavaScript. No framework, no build step.
- `script.js` draws everything on a canvas. The more contributions a day has, the taller its grass.
- `sound.js` makes the moo, the munching and the flute in the browser, without audio files. A button turns the sound off.
- Your best time stays in your browser.
- A [GitHub Action](https://github.com/duc99nd/duc99nd/blob/main/.github/workflows/buffalo.yml) saves the calendar and the state of my pull requests every day. `data/contributions.json` is the fallback when that file cannot be loaded.
- Light and dark themes follow the system. With reduced motion turned on, the buffalo waits until you play.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.
