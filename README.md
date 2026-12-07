# quiz night

A pub-style team quiz: one laptop drives the TV, team captains answer on their phones, scores add up themselves.

Live: https://stester101.github.io/christmas-quiz-2026/

- `index.html`: front page (ready-made quizzes, how it works)
- `host.html`: the host app (add `#tv` for the TV window)
- `play.html`: the captains' phone page
- `guide.html`: full guide, quiz file format, and how to make your own copy
- `quizzes/`: ready-made quiz files
- `database.rules.json`: Firebase Realtime Database rules for your own copy

Run `node tools/stamp.js` before each push (cache-busting and a syntax check).

Guest lists and private questions are never stored in this repo.
