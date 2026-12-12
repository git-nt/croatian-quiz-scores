"""Sequential tournament Elo with fixed format weights and frozen inactive ratings."""
from __future__ import annotations

import calendar
import math
import re
from dataclasses import dataclass, field
from datetime import date

from data import SERIES_BY_CODE, series_code_from_key, parse_points

# One shared calibration for all players and all historical snapshots.
INTERNAL_START = 1600.0
DISPLAY_START = 1900.0
# Fixed, monotone calibration of model strength to a broad chess-like scale.
# No player names, leaderboard positions, or snapshot-dependent normalisation.
DISPLAY_ANCHORS = ((1000, 600), (1400, 1500), (1750, 2200), (2250, 2500),
                   (2750, 2700), (2900, 2775), (3100, 2850))
ESTABLISHED_LEARNING_RATE = 0.5
FIRST_EVENT_LEARNING_RATE = 1.0
FORMAT_WEIGHTS = {"cro": 0.75}  # WQC and each live Open have weight 1.


@dataclass
class Event:
    key: str
    label: str
    day: date
    ranks: dict[str, int]
    complete: bool = True
    exact_date: bool = True
    weight: float = 1.0
    scores: dict[str, dict] = field(default_factory=dict)
    season_size: int = 5


@dataclass
class Rating:
    value: float = INTERNAL_START
    dates: list[date] = field(default_factory=list)
    last_event: str = ""
    change: float = 0.0


def display_rating(value: float) -> float:
    left, right = DISPLAY_ANCHORS[:2]
    for lower, upper in zip(DISPLAY_ANCHORS, DISPLAY_ANCHORS[1:]):
        left, right = lower, upper
        if value <= upper[0]:
            break
    return max(100.0, left[1] + (value - left[0]) * (right[1] - left[1]) / (right[0] - left[0]))


def event_day(key: str, display: str | None) -> tuple[date, bool]:
    year = int(re.search(r"\d{4}", key).group())
    if display:
        match = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", display)
        if match:
            return date(int(match[3]), int(match[2]), int(match[1])), True
    month = SERIES_BY_CODE[series_code_from_key(key)].month_for_year(year)
    return date(year, month, calendar.monthrange(year, month)[1]), False


def events_from_data(data, dates: dict) -> list[Event]:
    events = []
    for tournament in data.tournaments:
        ranks = {p.name: p.ranks[tournament.key] for p in data.players if tournament.key in p.ranks}
        day, exact = event_day(tournament.key, dates.get(tournament.key, {}).get("date"))
        code = series_code_from_key(tournament.key)
        complete = len(ranks) >= data.contestants_count.get(tournament.key, len(ranks))
        scores = {p.name: {"total": parse_points(p.event_details[tournament.key].total),
                           "regular": parse_points(p.event_details[tournament.key].regular),
                           "finalist": p.event_details[tournament.key].is_finalist}
                  for p in data.players if tournament.key in p.event_details}
        events.append(Event(tournament.key, tournament.label, day, ranks, complete, exact, FORMAT_WEIGHTS.get(code, 1.0), scores))
    # Eligibility uses the season calendar, not a future result or placement.
    for event in events:
        event.season_size = sum(other.complete and other.day.year == event.day.year for other in events)
    return sorted(events, key=lambda event: (event.day, event.key))


def probability(a: float, b: float) -> float:
    return 1 / (1 + 10 ** (max(-4000, min(4000, b - a)) / 400))


def observed_result(event: Event, a: str, b: str) -> float:
    """Use comparable phase scores to soften narrow wins; final ranks set direction."""
    if event.ranks[a] == event.ranks[b]:
        return .5
    left, right = event.scores.get(a), event.scores.get(b)
    if not left or not right:
        return float(event.ranks[a] < event.ranks[b])
    both_final = left["finalist"] and right["finalist"]
    av = left["total"] if both_final or not left["finalist"] else left["regular"]
    bv = right["total"] if both_final or not right["finalist"] else right["regular"]
    if av is None or bv is None:
        return float(event.ranks[a] < event.ranks[b])
    # A one-point edge is close to a draw; a substantial gap approaches a full win.
    edge = 1 / (1 + math.exp(-min(abs(av - bv) / 3.0, 35)))
    edge = max(.505, edge)  # Preserve an official tie-break without overstating it.
    return edge if event.ranks[a] < event.ranks[b] else 1 - edge


def changes_for_event(event: Event, states: dict[str, Rating]) -> dict[str, float]:
    """Codeforces-style tournament Elo: compare expected and actual places.

    Use the Elo expected place, take its geometric mean with actual place, find
    the rating corresponding to that target place, and move toward it. New
    players use a faster first update. All updates are simultaneous and centred.
    """
    # Final ranks include finals. Equal ranks use their average ordinal position.
    names = sorted(event.ranks)
    before = {name: states[name].value if name in states else INTERNAL_START for name in names}
    changes = {}
    for name in names:
        opponents = [before[other] for other in names if other != name]
        def expected_place(value):
            return 1 + sum(probability(other, value) for other in opponents)
        actual_place = 1 + sum(observed_result(event, other, name) for other in names if other != name)
        target = math.sqrt(actual_place * expected_place(before[name]))
        low, high = -4000.0, 8000.0
        for _ in range(28):
            mid = (low + high) / 2
            if expected_place(mid) > target:
                low = mid
            else:
                high = mid
        appearances = len(states[name].dates) if name in states else 0
        # Higher uncertainty initially, tapering smoothly toward the established rate.
        rate = ESTABLISHED_LEARNING_RATE + (FIRST_EVENT_LEARNING_RATE - ESTABLISHED_LEARNING_RATE) / (1 + appearances)
        changes[name] = ((low + high) / 2 - before[name]) * rate * event.weight
    centre = sum(changes.values()) / len(changes)
    return {name: change - centre for name, change in changes.items()}


def calculate(events: list[Event]) -> dict:
    states: dict[str, Rating] = {}
    snapshots, checks, rated = [], [], []
    for event in sorted(events, key=lambda e: (e.day, e.key)):
        check = {"key": event.key, "year": event.day.year, "pairs": 0, "correct": 0,
                 "brier": 0.0, "top_pairs": 0, "top_correct": 0}
        if event.complete and len(event.ranks) >= 2:
            known = sorted(name for name in event.ranks if name in states and len(states[name].dates) >= 3)
            # Predictions use pre-event ratings; future results cannot leak back.
            for i, a in enumerate(known):
                for b in known[i + 1:]:
                    if event.ranks[a] == event.ranks[b]:
                        continue
                    expected = probability(states[a].value, states[b].value)
                    outcome = event.ranks[a] < event.ranks[b]
                    correct = (expected > .5) == outcome
                    check["pairs"] += 1
                    check["correct"] += correct
                    check["brier"] += (expected - outcome) ** 2
                    if event.ranks[a] <= 10 and event.ranks[b] <= 10:
                        check["top_pairs"] += 1
                        check["top_correct"] += correct
            changes = changes_for_event(event, states)
            for name, change in changes.items():
                state = states.setdefault(name, Rating())
                previous = display_rating(state.value)
                state.value += change
                state.change = display_rating(state.value) - previous
                state.dates.append(event.day)
                state.last_event = event.key
            rated.append(event)
        checks.append(check)
        window = [quiz for quiz in rated if (event.day - quiz.day).days <= 365][-5:]
        required = 1 if len(rated) < 5 else max(1, math.ceil(min(5, event.season_size, len(window)) / 2))
        rows = []
        for name, state in states.items():
            activity = sum(name in quiz.ranks for quiz in window)
            elapsed = (event.day - state.dates[-1]).days
            eligible = activity >= required and elapsed <= 365
            status = "active" if eligible else "inactive" if elapsed > 365 else "low_activity"
            rows.append({"name": name, "rating": display_rating(state.value), "change": state.change,
                         "events": len(state.dates), "recent": activity, "last": state.last_event,
                         "penalty": 0, "status": status})
        rows.sort(key=lambda row: (-row["rating"], row["name"]))
        snapshots.append({"key": event.key, "label": event.label, "date": event.day.isoformat(),
                          "exact_date": event.exact_date, "complete": event.complete,
                          "activity_size": len(window), "activity_required": required, "rows": rows})
    return {"snapshots": snapshots, "checks": checks}
