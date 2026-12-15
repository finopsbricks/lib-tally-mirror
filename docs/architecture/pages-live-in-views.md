# Pages Live in views/

The body of each mirror page lives in `src/views/`, not in the apps (tally-sync and
tally.finopsbricks.com). An app's page file only builds a `Mirror` (`src/views/mirror.js`) and
renders the view. The README's "The pages" shows an example.

What differs between the two mirrors goes through the `Mirror` or a slot (as `OverviewPage`
takes `notice`, `health` and `history`). Do not copy a view into an app to change it.
