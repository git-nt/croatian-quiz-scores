# Project and agent guide

Read this guide before editing this repository. It records the current product rules and the decisions behind them so a new session can continue without reconstructing the conversation. New explicit user instructions take precedence. Update this guide when an agreed rule changes; do not preserve a rejected design just because an older section or branch used it.

## Start here

1. Inspect `git status`, the current branch, and recent history. Preserve unrelated user changes. A tracked `.DS_Store` has often been dirty; do not stage or discard it incidentally.
2. Fetch `origin` before starting a new feature. The integration branch is **`main`**, although the user sometimes calls it “master.” The local `main` checkout may be old; use current `origin/main`, not an assumed up-to-date local branch.
3. Use a new feature branch, normally `codex/<feature>`, unless the user specifies another name. Continue an open PR on its branch; start a fresh branch after that PR is merged.
4. Read the relevant model, template, stylesheet, and tests before changing behavior. For scoring changes, read the score rules below first.
5. Finish authorized work, build it, and verify it. Ask only when a consequential ambiguity cannot be resolved from the source and these decisions. Do not repeatedly ask permission for routine work already authorized.

Snapshot checked **2026-12-13**: Mini League PR [#34](https://github.com/git-nt/croatian-quiz-scores/pull/34) is merged. `origin/main` was `f1a2070`. Profile/H2H refinements were merged through PRs #31 and #33. These are historical references, not a substitute for checking current Git state.

## Site, language, and scope

- Repository: `git-nt/croatian-quiz-scores`; public site: `https://croquizstats.com/`.
- This is a static archive of Croatian quiz results, players, medals, H2H comparisons, and mini leagues. It is not a React app and has no application backend or database.
- Visible UI is Croatian. Preserve diacritics and use clear, direct wording rather than puns or invented branding.
- The preferred proposed site name is **“Rezultati hrvatskih kvizova.”** The user liked this suggestion; the actual header/title still says **“Hrvatski kvizovi – statistike i rezultati.”** Do not describe the rename as already implemented, or silently change branding during an unrelated task.
- Routes and fragment identifiers are English: `/players/<slug>/`, `/events/<key>/`, `/medals/`, `/h2h/`, `/mini-league/`, and profile `#results`, `#history`, `#h2h`.
- Preserve existing pages and unrelated features. A new component is not permission to redesign Igrači, Medalje, Događaji, or player biographies.

## Architecture and source files

| Source | Responsibility |
| --- | --- |
| `rank.xlsx` | Individual results, one sheet per event. Authoritative data, not generated output. |
| `data.py` | Workbook parsing, canonical player identities, placements, finalist detection, series and score maximums. |
| `series.json` | Series names, categories, usual months, historical month overrides, active/defunct status. |
| `event_scoring.json` | Explicit maximum **points** for each edition: regular and final phases. |
| `event_dates.json` | Display dates, locations, and source links. Some dates are month-only or date ranges. |
| `team_results/*.json`, `pair_results/*.json` | Separate team and pair records, including EDP/PHP. |
| `build.py` | Jinja rendering, display helpers, asset hashing, timeline/chart data, H2H and league JSON. |
| `templates/base.html`, `static/style.css` | Shared layout, navigation and visual system. |
| `templates/player.html`, `static/player-results.js` | Profile results card, shared filters and Pregled/Centil/Plasman views. |
| `templates/_player_opponents.html`, `static/player-opponents.js` | A player's overview of records against all other players. |
| `templates/h2h.html`, `static/h2h-model.js`, `static/h2h.js` | Two-player comparisons and their historical graph. |
| `templates/mini_league.html`, `static/mini-league-model.js`, `static/mini-league.js`, `static/mini-league.css` | Mini League calculations and UI. |
| `static/player-combobox.js` | Shared searchable player picker; optional selected-player exclusions for leagues. |
| `_site/` | Generated site. Rebuild it; never make source fixes directly here. |

Templates use `static_url(...)` for content-hashed asset URLs. Retain cache busting and `base_url` support. Chart.js is loaded from a CDN; most UI is plain JavaScript with no npm build step.

## Data integrity

- `rank.xlsx` sheets `results` and `medals` are deliberately ignored. Summaries and medals are derived from individual event sheets.
- Event sheets start with result data in row 1. Column A is the recorded final placement; if missing, the loader derives placement from row order. B is the player name. C is the total score; for finalists this includes the final. D is the regular-round score for finalists.
- Finalist detection is based on both C and D being numeric, not on finishing in the top three. For non-finalists C is the regular score and D may be absent.
- Missing scores are missing, not zero. A real numeric zero is valid. Missing ranks/scores and unknown maximums are different concepts.
- Preserve canonical player merging across spelling, spacing and diacritic variants. Do not casually change `player_match_key` or `player_slug`: links, identity matching, and saved comparison URLs depend on them.
- **SOVA 2024 is a partial top-seven archive**, with the true field size overridden to **80** in `CONTESTANTS_OVERRIDES`. Do not treat seven loaded names as the total field or infer that unlisted players definitely did not attend. Existing comparisons use recorded appearances only. If expanding partial fields, obtain actual data rather than fabricate it.
- Individual attendance must not be inferred from team/pair podiums: those records are not complete individual attendance lists.
- Keep tied final placements tied. Different scores do not override the recorded placement. Presentation may order tied names alphabetically without inventing a sporting advantage.

## Scoring: outcome and comparable scores are separate

**Final placement decides wins, losses, draws, medals, and league results.** A smaller rank wins; equal recorded ranks draw. Never replace final placement with qualifying placement or raw points to decide the outcome.

For numerical score comparisons, apply the rule separately to each pair:

| Players in that match | Scores to compare |
| --- | --- |
| Both reached the final | Both combined regular + final totals. |
| Exactly one reached the final | Both regular-round scores; use the finalist's D/`regular` value. |
| Neither reached the final | Their regular scores, stored as C/`points`. |

A player can therefore use a combined score against one league opponent and a regular score against another in the same quiz. Do not choose one score basis for the entire league or round.

If either comparable score is missing, omit that pair from **both sides' numerical score sums**. Keep the match outcome and league points, because final ranks are still known. Mark partial score aggregates with `*`; show `—` when no comparable score is available. Preserve conservation: total score-for equals total opponent scores, and score differences sum to zero.

Show earned/possible points wherever relevant and known, e.g. `120/150`; do not replace this with “120 bodova.” Genuine fractions use a decimal comma. In Mini League aggregate columns, disable digit grouping: **`6494`, not `6.494`**. Do not invent a denominator for a new/unknown format.

### Agreed score maximums

`event_scoring.json` is the executable source of truth. These are maximum **points**, not question counts; e.g. a two-point final can have 80 possible points.

| Edition(s) | Regular | Final |
| --- | ---: | ---: |
| WQC 2014–2021 | 210 | 0 |
| WQC 2022–2026 | 240 | 0 |
| Croatian Open 2015 | 150 | 0 |
| Croatian Open 2016 | 160 | 0 |
| Croatian Open 2017–2026 | 210 | 0 |
| SOVA 2017 | 160 | 80 |
| SOVA 2018, 2019, 2024, 2025 | 160 | 40 |
| SOVA 2026 | 150 | 50 |
| MMM 2017 | 160 | 80 |
| MMM 2018 | 160 | 60 |
| MMM 2019–2022 | 160 | 40 |
| MMM 2023–2026 | 150 | 50 |
| OVaKO 2019 | 160 | 40 |
| ZIMKO 2019 | 160 | 60 |
| ZIMKO 2020, 2022 | 160 | 40 |
| Osijek Open 2024 | 160 | 40 |
| Osijek Open 2025, 2026 | 150 | 50 |

Combined maximum = regular + final. Do not extrapolate undocumented editions, especially unusual/marathon formats, merely from a neighboring year. Update the JSON and meaningful scoring tests when the user supplies a new format.

## Visual and interaction rules

- Keep the existing visual system: restrained white cards on a pale grey page, inherited fonts, compact controls, consistent border radii and spacing. Avoid huge empty areas, oversized numeric columns, and long player names spilling outside cells.
- Do not enlarge navigation pills to fit a new label. The shared pill width is `6.5rem`; keep the existing height/padding. H2H stays in the normal navigation row with the other components. Navigation may wrap naturally on phones.
- H2H uses the subtle grey navigation treatment. Mini liga has its own **sage tint and outline** via `nav-mini-league`, with a stronger active outline; do not turn it back into an indistinguishable H2H-grey pill.
- Reuse the Medalje-style quiz buttons, category hierarchy and single dual-handle year slider. Do not replace working profile quiz buttons with a native dropdown to make the toolbar look shorter: the user explicitly rejected that.
- Keep a view switch centered independently of surrounding controls. Do not place an unrelated filter beside it in a `space-between` toolbar and call the switch centered.
- Numeric column headers and numeric values must align. **`style.css` has a global `.wrap table th/td { text-align: left; }` rule that can override weak component selectors.** Check computed alignment for headers **and** body cells. Narrow headers may also overflow their padded content box even when `scrollWidth` looks fine; leave adequate space or reduce header padding.
- Verify actual text centers, not just matching cell boundaries. Past fixes centered headers while leaving values left-aligned, or left small headers visibly offset because of excessive padding.
- Use proper column sizing and wrap long names. A numeric cell should not reserve a large invisible score slot. Scroll wide tables inside their card on phones; keep player names visible when practical.
- Mobile functionality must work by tap, not require hover. Do not reintroduce hover-only profile result details. Keep keyboard access and clear labels for icon buttons.

## Player profiles: final agreed structure

The always-visible **Individualni nastupi** year-by-year grid remains a rank grid. Its rank/square directly links to the event results. Do not attach the removed score hover popups to it; they caused Safari alignment and mobile interaction problems.

Below it are two compact collapsible cards, **both collapsed by default** on an ordinary profile load:

1. **Rezultati** (`#results`): one centered **Pregled · Centil · Plasman** switch. Pregled retains the full per-quiz table, including field sizes, regular/combined-final scores, medals and known maximums. Centil/Plasman are chart views of the same filtered records. Initialize/resize the chart when visible, and preserve the filter when changing view.
2. **Međusobni omjeri** (`#h2h`): that player's records against everyone they have faced. This overview belongs on the profile; the standalone H2H tab is for comparing two selected players.

For the Rezultati filters, **only Sve is shown initially**. Expanding it reveals Open kvizovi/HKS; choosing a category reveals its series buttons. Choosing Sve again resets and collapses the choices. Do not instantly show all subordinate options in the default view.

For the profile H2H overview:

- Show wins–draws–losses in that order, including zeros, e.g. `26–0–1`. Provide a visible order key so draws are obvious.
- Header is **`% pobjeda`**. It is literal wins divided by all matches, not a half-point performance percentage. **`0–10–0` is 0%**, and the ten draws remain visible in the record. The user explicitly rejected “Učinak (%)” and changing this calculation.
- Keep sort choices coherent with displayed data: number of quizzes, wins, win percentage. Search wording is **“Tražite igrača…”**, not “Pretražite igrača…”.
- The overview opens a two-player H2H comparison with the profile player as P1, preserving applicable filter/search context on return.
- New links use `#h2h`; legacy `#medusobni-omjeri` links are accepted and normalized. An explicit deep link can open its target card; this does not change ordinary collapsed defaults.

Do not revert to separate “Rezultati po kvizu” and “Rezultati kroz vrijeme” profile cards, the confusing heading “Uspješnost kroz vrijeme,” three default-open cards, or a duplicate set of filters for table and graph.

## Standalone H2H

- Route `/h2h/`; navigation label **H2H**; main title **Međusobni omjer**. Start with empty player selections. Do not auto-select popular players or add query parameters on an untouched initial load.
- Only quizzes with both recorded appearances count. Preserve year/category/series filtering, including MMM-only and Osijek Open-only comparisons.
- Keep the player-swap icon: it flips P1/P2, their results, history, and corresponding overview links.
- Summary is **P1 wins – draws – P2 wins**, e.g. `17–0–3`. The middle value is grey and labelled “neriješeno,” **including zero**. Earlier instructions to hide zero draws were superseded by this three-part display.
- Center the numbers and separators independently of player-name lengths or number of digits. Long names must not move the central score.
- Above the scorecard, provide two named profile-overview links: P1 on the left, P2 on the right. Preserve the relevant filters, but do not copy P1's opponent-search query into P2's overview and accidentally make it empty.
- Results table: quiz-name column sized for **“WQC 2025. (Hrvatska)”**, compact player columns, wrapped header names, centered rank/score groups. Light green marks the better recorded placement. Do not add a redundant Ishod column.
- Use the existing numbered medal coins for placements 1–3. Avoid an unexplained bare number where rank and points could be confused.
- In mixed-final rows, show comparable regular scores with a compact **finale** detail control; tapping it exposes regular/final/total scores and final placement. Both-finalist rows can show the combined score. Do not restore the universal F marker, superscript-like `+22`, or a second line that makes every mixed-final row taller.
- Historical chart title: **Omjer kroz vrijeme**, not “Prednost.” The line tracks running win difference, but tooltips show each player's actual cumulative wins on separate labelled lines, rather than calling `-3` an “omjer.” Use surnames, or full names when surnames match. Prevent overlapping condensed year ticks. A requested `4:3` or `32–1` is an actual record, not a chart aspect ratio.
- Do not restore “Pobjede” beneath each large summary value, the removed result-count blurb, or “Pobjedu donosi bolji konačni plasman.”

## Mini League

- Route `/mini-league/`, UI **Mini liga**. Current introduction: **“Kreirajte ligu od 2 do 8 igrača. Uključuju se samo kvizovi na kojima su svi nastupili.”**
- Select **2–8 unique players**, initially none. Reuse the searchable combobox, exclude already selected players from suggestions, allow removal, and disable further additions at eight.
- **Every selected player must have a valid recorded rank at every retained quiz.** This is an intersection across the full roster, not separate schedules for each pair. Adding/removing a player changes the whole eligible schedule.
- Every retained quiz produces one match for every unordered pair. With `n` players and `q` quizzes, each player has `q*(n-1)` matches and the league has `q*n*(n-1)/2` fixtures.
- **Football scoring: win 3, draw 1, loss 0.** Earlier proposals of wins-only/NFL sorting or 1/½/0 were superseded.
- Sort by league points, then 3–1–0 points in matches among players tied on league points. If that still ties, share a position; alphabetical display is not a sporting tiebreaker. Quiz score difference is currently a statistic, **not an extra sorting criterion**. Do not silently add goal-difference sorting.
- Standings columns are **# · Igrač · Pob. · Ner. · Por. · Ukupno · +/- · Bodovi**. “Bodovi” must not be abbreviated to “Bod.”; “Ukupno” replaced the unclear “Post.”; “+/-” replaced “Razl.”.
- `Ukupno` sums quiz points **per matchup**, not once per quiz. `+/-` is quiz points scored minus opponents' comparable quiz points. Use the pair-specific final rule above. `Bodovi` is the distinct 3–1–0 league total.
- Do not write “primljeni” for opponents' quiz points. Current explanation uses **“postignuti bodovi − bodovi protivnika.”**
- Keep the all-against-all W–D–L matrix, oriented to the player in the row. Do not link a matrix cell to an unrestricted two-player comparison that includes quizzes outside the league schedule.
- **Rezultati po kvizu** combines the eligible-quiz checklist and expandable round details. A quiz can be excluded/reincluded without removing it from the candidate list. Excluding all quizzes must leave a usable way to restore them.
- Each expanded quiz shows final placement, regular score, final-only contribution, combined total where applicable, and league points earned that round. Show known score maximums. A nested **Susreti** disclosure shows every individual pairing's actual comparable scores and whether the final is included.
- An excluded quiz can still be previewed, with a clear note that it is not counted in standings. Load round details on demand; keep the outer quiz disclosure open when its inclusion checkbox changes.
- Shareable URLs preserve selected players, years, category/series, and explicit excluded editions. The untouched initial URL remains clean. Copy-link action has a selectable-text fallback if clipboard access fails.
- Test missing attendance, all-draw schedules, partial/missing scores, mixed finals within one quiz, tied league positions, maximum roster size, round/aggregate consistency, and URL restoration.

## ELO: archived experiment, not production

The user explicitly chose **not to ship ELO**. Keep `/elo/`, ELO navigation, scripts, generated files, and profile rating components out of production unless the user explicitly reopens that scope. Do not merge the experimental branch wholesale into current main: it predates subsequent profile/league changes and contains superseded UI.

Saved and pushed branches:

- `codex/elo-experiment` at `076dce4`: original saved experiment.
- `codex/elo-prototype` at `5c189ea`: later prototype with `elo.py`, `tests/test_elo.py`, and `docs/elo-methodology.md`. Read that methodology from the branch before resuming; it is not present on main.

If work resumes, preserve all newer main features and treat the model as unfinished research. Latest requirements and lessons:

- Earned ratings **must not decay with inactivity**. Inactivity controls leaderboard eligibility; absent players' ratings freeze. One isolated return in a busy season need not reactivate a player, but skipping WQC alone in sparse 2020 must not make Kotiga inactive.
- Eligibility should reflect actual historical opportunities, not a rigid modern-season count in early years. The saved prototype uses the last five fully recorded quizzes within 365 days; normally three appearances, a lower threshold in sparse seasons, and one appearance during the first four archive events. SOVA 2024's partial field is excluded from rating/activity opportunities.
- **Latest weight decision: WQC equals each live Open**, not three Opens. Croatian Open has the lowest weight; the saved prototype uses 0.75 versus 1.00 for the others. Do not resurrect earlier question-count weighting without discussing it.
- New players should start around 1000–1500, **not 1900**, with enough uncertainty that winning the first three quizzes can establish a rating around 2750+. Avoid an artificial multi-year climb for stable players such as Međeral in 2014–2020.
- Ratings must have a meaningful spread; weak players should not all be squeezed around 2300. Desired chess-like numbers are calibration checks, not permission to hardcode names or ranks into a formula.
- Qualitative checks discussed: Širola on top in 2014–16; Kotiga/Živanović strong in 2019; Kotiga clearly ahead of Trgovec in 2022–23; Pozderac narrowly ahead of Trgovec after MMM 2026 and still after Osijek. Only those two were expected around/above 2800 in current form, with Pozderac around 2850. Historical Štimac/Kotiga peaks and stable-player drift also need scrutiny. Do not equate these expectations with independently proven cross-era ratings.
- The last saved model is a custom opponent-adjusted Gaussian performance model, not FIDE Elo. It starts at 1500 with broad uncertainty and first-two-appearance provisional markers; it does not use a hidden display remapping. Its methodology contains parameters, regression tests and development-time predictive checks. Revalidate rather than assume it solves every concern.
- Use comparable phase scores for any margin-of-victory term. Use no future results in historical updates. Display exact dates when known; the ELO prototype uses month-end for month-only dates (Croatian Open: 31 October), explicitly as an approximation rather than a newly discovered actual event date.
- Experimental UI decisions: an experimental-component note under ELO; only rank/name/rating in the leaderboard; no Promjena/Nastupi columns, inactive-toggle clutter, “Kako se računa?” or “Snaga igrača nakon svakog kviza.” Keep initial `/elo/` clean. Clicking a player must reveal the chart visibly rather than silently updating something off-screen. Do not restore ELO on personal profile pages.

## Indexing, verification, and publishing

- The site was deliberately de-indexed. Keep the shared **`<meta name="robots" content="noindex" />`** on all generated pages, including new ones.
- Keep Google Search Console verification file **`googleef7ba6fefd728ad1.html`** available unchanged at the site root. `build.py` copies `google*.html` into `_site/` before rendering. Do not remove it after verification succeeds.
- Do not add a blanket robots.txt crawl block as a substitute for noindex; crawlers need to read the directive. Do not promise that a code merge instantly removes every indexed result or guarantees GDPR compliance. Public source results alone were not treated as a legal exemption.
- `.github/workflows/deploy.yml` deploys GitHub Pages on pushes to **main**, with Python 3.12. It must build `_site/`, upload the **github-pages** artifact with `actions/upload-pages-artifact`, then run `actions/deploy-pages` in that run. A previous deployment failed with “No artifacts named github-pages”; check the upload step, artifact name and run dependencies if it recurs. The punycode deprecation warning does not explain a missing artifact.
- Opening or pushing a feature PR is not the same as production deployment. Do not merge it simply because work is complete; the user normally reviews and merges. When asked for a PR, actually open it, attach/link it, and report a verified URL promptly.
- The user wants outsiders unable to submit or merge PRs. After briefly disabling PRs entirely, they re-enabled them with **`pull_request_creation_policy: collaborators_only`**. Verified on 2026-12-13: `has_pull_requests` is true and `git-nt` is the only direct collaborator/owner listed. Preserve this restriction; do not enable submissions from everyone, invite collaborators, or expand write/merge access without a new instruction. PR creation and merge permission are separate. Agents may create requested PRs through the authorized owner account, but must not merge them without instruction.
- When PRs were disabled, Git push still worked while PR endpoints returned 404 and the web UI omitted Pull requests. Check repository feature availability if that recurs; do not assume a token or Git failure, silently change settings, or claim a PR exists.
- Never print credentials or commit tokens. If an API request fails but Git transport works, do not claim a PR was created. Complete the files/branch and report the concrete remaining issue if it cannot be resolved.

## Build, test, and local preview

From the repository root:

```sh
# One-time environment setup if .venv is absent:
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt

# Build; optional first argument is the Pages base path:
.venv/bin/python build.py

# Serve the generated site locally:
.venv/bin/python -m http.server 8000 --bind 127.0.0.1 --directory _site

# Python scoring checks:
.venv/bin/python -m unittest discover -s tests -p 'test_*.py'

# Pure JavaScript model tests with a working Node installation:
node --test tests/h2h-model.test.cjs tests/mini-league-model.test.cjs
```

- Check whether port 8000 already serves this checkout before starting another server. Rebuilding `_site/` updates an existing static server; a server restart is usually unnecessary.
- On this Mac, bare `python3` may not have Jinja/openpyxl; use `.venv/bin/python`. A previously installed Homebrew Node failed due to a missing ICU library; if that recurs, use a working Node runtime or the available Node REPL tool to run the CommonJS tests. Do not fix host libraries or install system packages gratuitously, and do not claim tests ran if the runtime failed.
- The build deletes/recreates `_site/`. Never put unique source files there. Keep generated output and unrelated `.DS_Store` changes out of commits.
- Snapshot validation: 1,093 built pages; 6 Python scoring tests; 15 H2H and 18 Mini League model tests. Counts will change as features grow. Past checks compared 692 real H2H pair records across 60 leagues, and checked conservation for 294 player score totals.
- Add meaningful regression coverage for scoring/model behavior, especially final-score bases, missing scores and ties. Do not write tests that only mirror a trivial CSS/text edit.
- For visual changes, inspect both desktop and a 320px-wide phone layout, including long names, uneven name lengths, one/two-digit scores, all-draw records, eight-player tables and expanded quiz details. Verify no cell text spills, controls retain state, horizontal scrolling works and numeric text is actually centered. Restore temporary viewport overrides afterwards.
- Confirm local links, deep links, clean initial URLs, noindex, and verification-file preservation when touching shared templates/build logic. For docs-only changes, validate references and consistency; do not rebuild or run the entire application test suite without a relevant reason.

## Communication and handoff

- The user values fast, concrete progress and direct answers. Keep updates brief, explain real findings, and do not leave a task at a plan when implementation is authorized.
- Exercise design judgment, but keep established controls and wording unless a requested improvement justifies changing them. Do not introduce a new UI pattern merely because it looks cleaner in isolation.
- When delivering an implementation, state what changed, how it was checked, the localhost URL when relevant, and the branch/PR status. Do not say “redeployed” for production when only `_site/` was rebuilt locally.
- Preserve this guide as the canonical record. `CLAUDE.md` points here so separate agents do not maintain conflicting copies.
