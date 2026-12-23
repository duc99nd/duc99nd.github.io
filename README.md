# duc99nd.github.io

My personal site: [duc99nd.github.io](https://duc99nd.github.io/)

The first screen is a snake game played on my real GitHub contribution calendar. It plays by itself until you press **Play it yourself**. Then steer with the arrow keys, W A S D, a swipe or the buttons on a phone.

## How it works

- Plain HTML, CSS and JavaScript. No framework, no build step.
- `script.js` draws the board on a canvas. The autopilot looks for the shortest way to the next day with contributions, and turns only where it still has room for its body.
- A [GitHub Action](https://github.com/duc99nd/duc99nd/blob/main/.github/workflows/snake.yml) saves the calendar and the state of my pull requests every day. `data/contributions.json` is the fallback when that file cannot be loaded.
- Light and dark themes follow the system. With reduced motion turned on, the snake waits until you play.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.
