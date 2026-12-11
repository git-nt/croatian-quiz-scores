# Experimental quiz ELO

The ELO tab uses a sequential tournament-rating model. Only an actual appearance changes a player's earned rating. An absent player's rating and last-appearance change remain frozen, including when other players compete. Activity determines inclusion on the leaderboard, not a deduction from ELO.

## Tournament update

The engine uses the Elo logistic probability on an internal 400-point scale. A player's expected place is one plus the sum of opponents' probabilities of beating them. Following the [published Codeforces tournament-rating approach](https://codeforces.com/blog/entry/20762), it takes the geometric mean of expected and observed place, finds the rating corresponding to that target place, and moves toward it. Learning starts at 1.0 and tapers smoothly toward 0.5 as appearances accumulate: `0.5 + 0.5 / (1 + prior_appearances)`. This reflects greater uncertainty in new players without a sudden provisional/established cutoff. Changes are computed simultaneously from pre-quiz ratings and centred across the field. Missing an event is never a loss.

Observed places are score-aware. Final ranking sets which player won. A one-point edge is treated as a narrow result rather than the same strength of evidence as a large win: the pair result is a logistic function of the absolute score gap with a three-point scale. Identical recorded placements draw; a recorded tie-break has a minimal directional effect. If either score is missing, the model uses the recorded placement alone.

Only comparable scores enter the margin: total scores when both players played the final, regular-round scores in a mixed-final comparison, and regular scores when neither played the final. The model never compares one player's combined qualifying-plus-final score to another's regular score as if both answered the same questions.

## Format weights and scale

The final requested weights are WQC = each live Open = 1.00; Croatian Open = 0.75. This supersedes weighting formats purely by question count. Croatian Open is the lowest-weight format. The same constants apply to every player and historical period.

A fixed monotone piecewise-linear calibration maps internal strength onto a broad chess-like display scale. The fixed anchor pairs (internal → displayed) are 1000 → 600, 1400 → 1500, 1750 → 2200, 2250 → 2500, 2750 → 2700, 2900 → 2775 and 3100 → 2850. Values interpolate between anchors and extrapolate outside them, with a floor of 100. The same mapping applies to every player and historical snapshot; it never uses a name or current leaderboard rank. New players start at internal 1600, displayed 1900, before their first result.

This broadens the lower and middle field instead of placing almost everybody above 2300. Calibration does not change order or predictions. It is an explicit presentation choice, not independent evidence that a quiz player has an equivalent chess rating. These are experimental quiz ratings, not FIDE chess ratings; a 400-point displayed difference must not be interpreted using FIDE probabilities. Expectations and retrospective prediction checks use the consistent internal scale. Published changes are the actual difference between calibrated ratings before and after the player’s own appearance.

## Eligibility and dates

Activity counts appearances in the last five fully recorded quizzes held within 365 days. The normal five-quiz season requires three appearances. Sparse seasons lower the threshold to half the available season opportunities, rounded up: two in a four-quiz season, for example. The threshold is capped by the number of recent opportunities. During the archive’s first four recorded events, one appearance is sufficient. The recorded season calendar supplies the opportunity count; future scores and placements never enter earlier rating updates. This keeps Kotiga eligible throughout 2020, while one return appearance in 2026 is insufficient. Eligibility is calculated internally. The public table shows only eligible players, with rank, name and ELO; it does not display appearance counts or an inactive-player toggle. Inactive players’ earned ratings remain available in the history chart on the ELO tab. Player profile pages have no ELO component.

A festival uses its last recorded day. Month-only events use the month's last day; Croatian Opens therefore display 31 October. SOVA 2024 has only a partial field and supplies neither a rating update nor an activity opportunity; it is omitted from the public ELO selector and timeline. Earlier snapshots never use future results.

## Verification

Run `python -m unittest discover -s tests -p 'test_elo.py' -v` and `node --test tests/h2h-model.test.cjs`.

Tests cover all ten orders of an unbeaten player's three appearances in a five-event season, row-order invariance, recorded ties, absence freezing, last-appearance deltas, activity eligibility, partial fields, score margins, mixed final stages, format weights, dates and future leakage. Historical checks include Širola in 2014–16; Kotiga ahead of Trgovec in 2022–23; and Pozderac narrowly ahead after MMM 2026, remaining ahead after Croatian Open and Osijek. The nearly equal Osijek scores produce similar rating changes.

Retrospective walk-forward checks predict each quiz using only earlier ratings, then compare predictions with actual finishes. The later-period check covers 47,238 non-tied established-player comparisons in 2024–26, with about 88.3% ordering accuracy and 78.5% among top-ten pairs. These checks informed development; they are not an untouched external validation set. Pairs from one quiz are correlated, and the archive is incomplete. The experimental label reflects these limits.
