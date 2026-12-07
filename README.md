# quiz night

A pub-style team quiz: one laptop drives the TV, team captains answer on their phones, scores add up themselves.

Live: https://stester101.github.io/christmas-quiz-2026/

- `index.html`: front page (ready-made quizzes, how it works)
- `host.html`: the host app (add `#tv` for the TV window)
- `play.html`: the team captains' phone page
- `remote.html`: the host's phone remote (answers, read-out lines, next button)
- `present.js`: presenting mode (laptop full screen on the TV view, driven by keys or the remote)
- `guide.html`: full guide, quiz file format, and how to make your own copy
- `quizzes/`: ready-made quiz files and the starter example
- `img/`: icon and link-preview image
- Add `?quiz=<name>` to `host.html` to load a ready-made quiz, and `&demo=1` for a practice run with pretend guests and bots
- `database.rules.json`: Firebase Realtime Database rules for your own copy

Run `node tools/stamp.js` before each push (cache-busting and a syntax check).

Guest lists and private questions are never stored in this repo.
