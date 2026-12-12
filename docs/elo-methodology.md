# Experimental quiz ratings

Only an actual appearance changes a player's rating or its uncertainty. An absent player's rating and last-appearance change remain frozen. Activity determines inclusion on the leaderboard, not a deduction from the earned rating.

## Entry and provisional ratings

Every unrated player starts at **1500**, with an initial standard deviation of 900 points. This is a deliberately uncertain prior, not an assumption that all competitors have equal established strength. The first quiz can therefore produce a substantial correction. The first two appearances are provisional; the third establishes an initial rating. Provisional points are hollow in the history chart and its tooltip labels them “privremeno”.

The engine estimates one opponent-adjusted performance per quiz and combines it with the player's prior rating through a Gaussian update. It replaces the earlier Codeforces-style update, whose equal initial field and repeated expected-place corrections produced a misleading multi-year climb. This is a custom experimental tournament model, not an implementation of FIDE Elo, Glicko or TrueSkill.

## Performance and opponent strength

For each participant, observed place is one plus the sum of opponents' pair results against them. Final ranking sets which player won. Identical recorded placements draw. A one-point edge is treated as a narrow result rather than the same strength of evidence as a large win: the pair result is a logistic function of the absolute score gap with a three-point scale. A recorded tie-break has a minimal directional effect. If either score is missing, the model uses the recorded placement alone.

Only comparable scores enter the margin: combined scores when both players played the final, regular-round scores in a mixed-final comparison, and regular scores when neither played the final. The model never compares one player's combined qualifying-plus-final score to another's regular score as if both answered the same questions.

With `n` participants and score-aware place `r`, the performance percentile is `(n - r + 1) / (n + 1)`. One virtual win and one virtual loss keep unbeaten and last-place results finite, including small fields. A fixed reference curve maps the standard-normal quantile `z` to `1500 + 725*z` above the median and `1500 + 350*z` below it. The narrower lower tail keeps weak performances on a useful positive scale; the upper tail remains broad. These are explicit scale-calibration choices, shared by every player and historical year, with no names or leaderboard positions in the formula.

Known opponents anchor the event's strength. The field offset is the median of each known participant's pre-quiz rating minus their reference performance. Unrated entrants do not enter this offset. The observed performance is the participant's reference performance plus this offset. Winning against a weak field therefore does not earn the same performance as beating established strong players. Repeating unchanged results in the same field does not require the rating spread to keep expanding.

## Updating ratings

On an appearance, prior variance receives `40²` points of process variance so recent results can change established ratings. Observation variance is `170² / format_weight`. The gain is `prior_variance / (prior_variance + observation_variance)`; the new mean moves that fraction toward the observed performance, and posterior variance is `(1 - gain) * prior_variance`. All performances use pre-quiz ratings and updates are simultaneous. No variance or mean changes occur during absence.

Broad initial uncertainty allows a strong newcomer to move sharply after their first results. Established players have smaller, steadier updates. In a scored 52-player regression example, three initial wins produce about **2874**. In the unchanged-field regression, a repeating second-place performance moves less than 25 points between appearances three and 24, instead of the earlier model's prolonged climb.

The display uses the rating directly, with a floor of 100. There is no separate piecewise display remapping. These remain experimental quiz ratings, not independently established chess-equivalent ratings.

## Format weights, eligibility and dates

WQC and each live Open have equal weight 1.00; Croatian Open has weight 0.75. Format weight changes the amount of information supplied by a quiz, not its nominal maximum score. Historical score maximums remain available separately for score displays.

Activity counts appearances in the last five fully recorded quizzes held within 365 days. The normal five-quiz season requires three appearances. Sparse seasons lower the threshold to half the available season opportunities, rounded up: two in a four-quiz season, for example. The threshold is capped by the number of recent opportunities. During the archive's first four recorded events, one appearance is sufficient. The recorded season calendar supplies the opportunity count; future scores and placements never enter earlier rating updates. This keeps Kotiga eligible throughout 2020, while one return appearance in 2026 is insufficient. The table shows only eligible players, with rank, name and rating. Inactive players' earned ratings remain available in the history chart. Player profile pages have no rating component.

A festival uses its last recorded day. Month-only events use the month's last day; Croatian Opens therefore display 31 October. SOVA 2024 has only a partial field and supplies neither a rating update nor an activity opportunity; it is omitted from the selector and timeline. Historical snapshots never use future results.

## Verification

Run `python -m unittest discover -s tests -p 'test_*.py' -v` and `node --test tests/h2h-model.test.cjs`.

Tests cover a 1500 entry rating, rapid provisional placement after three wins, no prolonged climb with unchanged results, opponent strength, unchanged input states, all ten orders of an unbeaten player's three appearances in a five-event season, row-order invariance, ties, absence freezing, last-appearance deltas, eligibility, partial fields, comparable score margins, format weights, dates and future leakage. Historical checks include Širola in 2014–16; Kotiga ahead of Trgovec in 2022–23; and Pozderac narrowly ahead after MMM 2026, remaining ahead after Croatian Open and Osijek. The nearly equal Osijek scores give both leaders positive, reasonably similar changes; different uncertainty can produce different gains.

Retrospective walk-forward checks predict each quiz using only earlier ratings, then compare predictions with actual finishes. The 2024–26 check covers 47,238 non-tied established-player comparisons, with about **87.7% ordering accuracy**, **76.4% among top-ten pairs**, and Brier score **0.087**. These checks informed development; they are not an untouched external validation set. Pairs from one quiz are correlated, and the archive is incomplete. Predictive checks do not establish an absolute or cross-era chess-equivalent scale.
