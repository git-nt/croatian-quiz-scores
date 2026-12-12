"""Build static HTML site from rank.xlsx data and Jinja2 templates."""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
import unicodedata
from datetime import date
from types import SimpleNamespace
from pathlib import Path

from jinja2 import Environment, FileSystemLoader
from markupsafe import Markup

from data import (
    SERIES,
    SERIES_BY_CODE,
    blurb_for_key,
    load_ranking_data,
    medalists_by_event,
    parse_points,
    score_limits_for_key,
    series_code_from_key,
)

BASE = Path(__file__).resolve().parent
OUT = BASE / "_site"


def score_text(value, maximum=None) -> str:
    points = parse_points(value)
    if points is None:
        return "—"
    text = f"{points:g}".replace(".", ",")
    return f"{text}/{maximum}" if maximum else text


def event_label(key: str, label: str) -> str:
    """Display title: Croatian style '.' after year; WQC adds '(Hrvatska)'.

    If the label ends with a parenthetical after the year (e.g. SOVA 2021 (24h maraton)),
    the dot goes after the year: SOVA 2021. (24h maraton) — not after the closing paren.
    """
    raw = (label or "").strip()
    if series_code_from_key(key) == "wqc":
        m = re.search(r"(\d{4})", raw) or re.search(r"(\d{4})", key)
        return f"WQC {m.group(1)}. (Hrvatska)" if m else raw
    if not raw:
        return raw
    if re.search(r"\([^)]+\)\s*\.?\s*$", raw):
        m_ok = re.match(r"^(.+?)\s+(\d{4})\.\s+(\([^)]+\))\s*$", raw)
        if m_ok:
            return raw
        m_fix = re.match(r"^(.+?)\s+(\d{4})\s+(\([^)]+\))\s*\.?\s*$", raw)
        if m_fix:
            return f"{m_fix.group(1)} {m_fix.group(2)}. {m_fix.group(3)}"
    return raw if raw.endswith(".") else f"{raw}."


def player_slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", name)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-") or "player"


def _is_upcoming(code: str, year: int) -> bool:
    """Active series whose usual month for that year hasn't passed yet (as of build date)."""
    s = SERIES_BY_CODE.get(code)
    if s is None or s.defunct:
        return False
    today = date.today()
    return (year, s.month_for_year(year)) >= (today.year, today.month)


def _build_timeline(data, p, tl_active, tl_defunct):
    event_map: dict[tuple[str, int], str] = {}
    events_by_key = {t.key: t for t in data.tournaments}
    all_years: set[int] = set()
    for t in data.tournaments:
        y = t.year
        if y is None:
            continue
        yr = int(y)
        sc = series_code_from_key(t.key)
        event_map[(sc, yr)] = t.key
        all_years.add(yr)

    years = sorted(all_years)

    def _make_cells(series_list):
        rows = []
        for code, label in series_list:
            cells = []
            for yr in years:
                tkey = event_map.get((code, yr))
                if tkey is None:
                    state = "upcoming" if _is_upcoming(code, yr) else "no_event"
                    cells.append({"year": yr, "state": state})
                else:
                    ed = p.event_details.get(tkey)
                    if ed is None:
                        cells.append({"year": yr, "state": "absent", "key": tkey})
                    else:
                        if ed.rank == 1:
                            css = "tl-gold"
                        elif ed.rank == 2:
                            css = "tl-silver"
                        elif ed.rank == 3:
                            css = "tl-bronze"
                        elif ed.is_finalist:
                            css = "tl-final"
                        else:
                            css = "tl-played"
                        cells.append({
                            "year": yr,
                            "state": "played",
                            "rank": ed.rank,
                            "css": css,
                            "key": tkey,
                            "label": event_label(tkey, events_by_key[tkey].label),
                            "total_n": data.contestants_count.get(tkey),
                            "total": ed.total,
                            "regular": ed.regular,
                            "finalist": ed.is_finalist,
                            "limits": score_limits_for_key(tkey),
                            "final_points": (
                                parse_points(ed.total) - parse_points(ed.regular)
                                if ed.is_finalist and parse_points(ed.total) is not None
                                and parse_points(ed.regular) is not None else None
                            ),
                        })
            # Only include a series row if the player was at least absent once
            # (i.e. the event was held at least once in their year range)
            if any(c["state"] in ("absent", "played") for c in cells):
                rows.append({"code": code, "label": label, "cells": cells})
        return rows

    return years, _make_cells(tl_active), _make_cells(tl_defunct)


def build(base_url: str = ""):
    base_url = base_url.rstrip("/")

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    # Search Console verification files must remain available at the site root.
    for verification_file in BASE.glob("google*.html"):
        shutil.copy2(verification_file, OUT / verification_file.name)

    static_src = BASE / "static"
    if static_src.exists():
        shutil.copytree(static_src, OUT / "static")

    env = Environment(
        loader=FileSystemLoader(str(BASE / "templates")),
        autoescape=True,
    )
    def is_hks_event(key: str) -> bool:
        info = SERIES_BY_CODE.get(series_code_from_key(key))
        return info is not None and info.category == "hks"

    env.globals["player_slug"] = player_slug
    env.globals["event_label"] = event_label
    env.globals["is_hks_event"] = is_hks_event
    env.globals["series_code_from_key"] = series_code_from_key
    env.globals["base_url"] = base_url
    env.globals["score_limits_for_key"] = score_limits_for_key
    env.globals["score_text"] = score_text

    def static_url(name: str) -> str:
        """URL for a file in static/, with a content hash so browsers refetch it after every change."""
        digest = hashlib.sha1((static_src / name).read_bytes()).hexdigest()[:10]
        return f"{base_url}/static/{name}?v={digest}"

    env.globals["static_url"] = static_url

    def team_event_label(series_code: str, year: int) -> str:
        if series_code == "edp":
            return f"EDP {year}."
        s = SERIES_BY_CODE.get(series_code)
        return f"{s.name} {year}." if s else f"{series_code.upper()} {year}."
    env.globals["team_event_label"] = team_event_label
    env.globals["series_info"] = lambda code: SERIES_BY_CODE.get(code)

    # ── Event dates ──
    _event_dates: dict[str, dict] = {}
    _dates_file = BASE / "event_dates.json"
    if _dates_file.exists():
        with open(_dates_file, encoding="utf-8") as _f:
            _event_dates = json.load(_f)

    def event_date_for(key: str) -> dict | None:
        return _event_dates.get(key)

    env.globals["event_date_for"] = event_date_for

    data = load_ranking_data()
    events_medals = list(reversed(medalists_by_event(data)))

    # ── Team championship data (all files in team_results/) ──
    from data import player_match_key as _pmk

    # Load every JSON file; filename stem = series code ("edp", "ovako", "sova", …)
    _all_team_raw: dict[str, list] = {}
    for _tf in sorted((BASE / "team_results").glob("*.json")):
        with open(_tf, encoding="utf-8") as _f:
            _all_team_raw[_tf.stem] = json.load(_f)

    # EDP specifically (for events page accordion + EDP year pages)
    edp_raw    = _all_team_raw.get("edp", [])
    edp_by_year = sorted(edp_raw, key=lambda e: e["year"], reverse=True)

    # Categorise series: "edp" → hks_team; everything else → live_team
    _live_team_codes = [c for c in _all_team_raw if c != "edp"]

    # Per-player team medal lookup: match_key → [{series, year, rank, team}]
    _team_player_medals: dict[str, list] = {}
    for _series_code, _entries in _all_team_raw.items():
        for entry in _entries:
            for slot in entry["podium"]:
                for member in slot["members"]:
                    mk = _pmk(member)
                    _team_player_medals.setdefault(mk, []).append({
                        "series": _series_code,
                        "year":   entry["year"],
                        "label":  entry.get("label"),
                        "rank":   slot["rank"],
                        "team":   slot["team"],
                        "members": slot["members"],
                    })
    _special_months = {"edp": 11, "php": 3}

    def _medal_sort_key(m):
        s = SERIES_BY_CODE.get(m["series"])
        month = s.month_for_year(m["year"]) if s else _special_months.get(m["series"], 6)
        return (m["rank"], m["year"], month)

    for _ml in _team_player_medals.values():
        _ml.sort(key=_medal_sort_key)

    # Live team series sorted by SERIES order for consistent display
    live_team_series = [s for s in SERIES if s.code in _live_team_codes]

    # ── Pair championship data (all files in pair_results/) ──
    _all_pair_raw: dict[str, list] = {}
    for _pf in sorted((BASE / "pair_results").glob("*.json")):
        with open(_pf, encoding="utf-8") as _f:
            _all_pair_raw[_pf.stem] = json.load(_f)

    def _hr_key(name: str) -> str:
        """Croatian-alphabet sort key by surname (Č<D, Š<T<U<V, Ž after Z)."""
        s = name.split()[-1].lower()
        out, i = [], 0
        while i < len(s):
            c = s[i]
            nxt = s[i+1] if i+1 < len(s) else ""
            if c == "č":   out.append("cz1")
            elif c == "ć": out.append("cz2")
            elif c == "đ": out.append("dz")
            elif c == "š": out.append("sz")   # s < š < t
            elif c == "ž": out.append("zz")   # z < ž
            elif c == "l" and nxt == "j": out.append("lz"); i += 1
            elif c == "n" and nxt == "j": out.append("nz"); i += 1
            else: out.append(c)
            i += 1
        return "".join(out)

    # Normalize live pair order: sort each pair alphabetically by surname (Croatian)
    for _sc, _entries in _all_pair_raw.items():
        if _sc == "php":
            continue
        for _e in _entries:
            for _slot in _e["podium"]:
                _slot["players"] = sorted(_slot["players"], key=_hr_key)

    # Normalize team member order: sort alphabetically by surname (Croatian, all series)
    for _sc, _entries in _all_team_raw.items():
        for _e in _entries:
            for _slot in _e["podium"]:
                _slot["members"] = sorted(_slot["members"], key=_hr_key)

    # PHP specifically (for events page + PHP year pages)
    php_raw = _all_pair_raw.get("php", [])
    php_by_year = sorted(php_raw, key=lambda e: e["year"], reverse=True)

    # Categorise: "php" → hks_pair; everything else → live_pair
    _live_pair_codes = [c for c in _all_pair_raw if c != "php"]

    # Per-player pair medal lookup: match_key → [{series, year, rank, players}]
    _pair_player_medals: dict[str, list] = {}
    for _series_code, _entries in _all_pair_raw.items():
        for entry in _entries:
            for slot in entry["podium"]:
                for player in slot["players"]:
                    mk = _pmk(player)
                    _pair_player_medals.setdefault(mk, []).append({
                        "series":  _series_code,
                        "year":    entry["year"],
                        "label":   entry.get("label"),
                        "rank":    slot["rank"],
                        "players": slot["players"],
                    })
    for _ml in _pair_player_medals.values():
        _ml.sort(key=_medal_sort_key)

    live_pair_series = [s for s in SERIES if s.code in _live_pair_codes]

    # Flat medal list for the medals page; tables are counted in the browser so any year range works.
    # k = kind, c = category, s = series, y = year, r = rank, n = medal holders
    _year_by_key = {t.key: int(t.year) for t in data.tournaments}
    medal_entries: list[dict] = []
    for p in data.players:
        for _tkey, _rank in p.ranks.items():
            if _rank in (1, 2, 3):
                _sc = series_code_from_key(_tkey)
                medal_entries.append({
                    "k": "individual", "c": SERIES_BY_CODE[_sc].category, "s": _sc,
                    "y": _year_by_key[_tkey], "r": _rank, "n": [p.name],
                })
    for _kind, _raw, _hks_code, _holders in (
        ("teams", _all_team_raw, "edp", "members"),
        ("pairs", _all_pair_raw, "php", "players"),
    ):
        for _sc, _entries in _raw.items():
            for _e in _entries:
                for _slot in _e["podium"]:
                    medal_entries.append({
                        "k": _kind, "c": _hks_code if _sc == _hks_code else "live", "s": _sc,
                        "y": _e["year"], "r": _slot["rank"], "n": _slot[_holders],
                    })
    medal_data = {
        "entries": medal_entries,
        "slugs": {n: player_slug(n) for e in medal_entries for n in e["n"]},
    }

    # Combined chronological podium lists for medals page
    def _podium_chrono_key(e):
        s = SERIES_BY_CODE.get(e["code"])
        month = s.month_for_year(e["year"]) if s else _special_months.get(e["code"], 6)
        return (-e["year"], -month)

    def pair_event_label(series_code: str, year: int) -> str:
        if series_code == "php":
            return f"PHP {year}."
        s = SERIES_BY_CODE.get(series_code)
        return f"{s.name} {year}." if s else f"{series_code.upper()} {year}."
    env.globals["pair_event_label"] = pair_event_label

    # Set of known player slugs for linking
    known_slugs = {player_slug(p.name) for p in data.players}
    pages = 0

    def write_page(path: str, template_name: str, context: dict):
        nonlocal pages
        tpl = env.get_template(template_name)
        html = tpl.render(**context)
        dest = OUT / path / "index.html" if path else OUT / "index.html"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(html, encoding="utf-8")
        pages += 1

    # ── Home (= players list) ──
    players_sorted = sorted(data.players, key=lambda p: p.name.lower())

    # Collect extra names (team/pair-only, no individual data)
    _all_team_pair_names_pre: set[str] = set()
    for _entries in _all_team_raw.values():
        for _e in _entries:
            for _slot in _e["podium"]:
                for _m in _slot["members"]:
                    _all_team_pair_names_pre.add(_m)
    for _entries in _all_pair_raw.values():
        for _e in _entries:
            for _slot in _e["podium"]:
                for _p in _slot["players"]:
                    _all_team_pair_names_pre.add(_p)
    _indiv_slugs = {player_slug(p.name) for p in data.players}
    _extra_names = sorted(
        {n for n in _all_team_pair_names_pre if player_slug(n) not in _indiv_slugs},
        key=lambda n: n.lower()
    )

    player_options = [
        {"name": pl.name, "slug": player_slug(pl.name)}
        for pl in players_sorted
    ] + [
        {"name": n, "slug": player_slug(n)} for n in _extra_names
    ]
    player_options.sort(key=lambda o: o["name"].lower())

    # Latest events (individual / pair / team podiums grouped per event)
    _latest: dict[str, dict] = {}

    def _latest_event(code: str, year: int, label: str) -> dict:
        s = SERIES_BY_CODE.get(code)
        month = s.month_for_year(year) if s else _special_months.get(code, 6)
        return _latest.setdefault(f"{code}{year}", {
            "key": f"{code}{year}", "year": year, "month": month, "label": label,
            "individual": [], "pairs": [], "teams": [],
        })

    for _t, _podium in events_medals:
        if _t.year is not None and _podium:
            _code = series_code_from_key(_t.key)
            _latest_event(_code, int(_t.year), event_label(_t.key, _t.label))["individual"] = _podium
    for _sc, _entries in _all_pair_raw.items():
        for _e in _entries:
            _label = _e.get("label") or pair_event_label(_sc, _e["year"])
            _latest_event(_sc, _e["year"], _label)["pairs"] = _e["podium"]
    for _sc, _entries in _all_team_raw.items():
        for _e in _entries:
            _label = _e.get("label") or team_event_label(_sc, _e["year"])
            _latest_event(_sc, _e["year"], _label)["teams"] = _e["podium"]
    latest_events = sorted(_latest.values(), key=lambda e: (e["year"], e["month"]), reverse=True)[:7]

    write_page("", "players.html", {
        "title": "Svi igrači",
        "players": players_sorted,
        "player_options": player_options,
        "latest_events": latest_events,
    })

    # Individual results only: team/pair podiums are not complete attendance lists.
    h2h_players = [
        {
            "name": p.name,
            "slug": player_slug(p.name),
            "results": {
                key: {"rank": ed.rank, "points": parse_points(ed.total),
                      "regular": parse_points(ed.regular),
                      "finalist": ed.is_finalist}
                for key, ed in p.event_details.items()
            },
        }
        for p in players_sorted
    ]
    h2h_events = [{"key": t.key, "label": event_label(t.key, t.label),
                   "series": series_code_from_key(t.key),
                   "category": SERIES_BY_CODE[series_code_from_key(t.key)].category,
                   "limits": score_limits_for_key(t.key),
                   "year": int(t.year) if t.year else None}
                  for t in reversed(data.tournaments)]
    rank_players = {p["slug"]: {"name": p["name"], "slug": p["slug"],
                    "results": {key: {"rank": result["rank"]} for key, result in p["results"].items()}}
                    for p in h2h_players}
    h2h_fields = {}
    for participant in rank_players.values():
        for key in participant["results"]:
            h2h_fields.setdefault(key, []).append(participant)

    def profile_opponent_data(slug):
        selected = rank_players.get(slug)
        if not selected or not selected["results"]:
            return None
        opponents = {}
        for key in selected["results"]:
            for other in h2h_fields.get(key, []):
                if other["slug"] == slug:
                    continue
                row = opponents.setdefault(other["slug"], {"name": other["name"], "slug": other["slug"], "results": {}})
                row["results"][key] = other["results"][key]
        return {"player": selected, "players": [selected, *opponents.values()],
                "events": [event for event in h2h_events if event["key"] in selected["results"]]}

    write_page("h2h", "h2h.html", {
        "title": "Međusobni omjer",
        "h2h_data": {
            "players": h2h_players,
            "events": h2h_events,
        },
        "player_options": [{"name": p["name"], "slug": p["slug"]} for p in h2h_players],
        "h2h_series": [s for s in SERIES if any(series_code_from_key(t.key) == s.code for t in data.tournaments)],
    })

    # Ratings are fitted chronologically: later results never enter earlier snapshots.
    from elo import calculate as calculate_elo, events_from_data, PROVISIONAL_APPEARANCES
    elo_result = calculate_elo(events_from_data(data, _event_dates))
    elo_snapshots = [snapshot for snapshot in elo_result["snapshots"] if snapshot["complete"]]
    elo_names = sorted({row["name"] for snapshot in elo_snapshots for row in snapshot["rows"]})
    elo_ids = {name: i for i, name in enumerate(elo_names)}
    elo_payload = {
        "provisional_appearances": PROVISIONAL_APPEARANCES,
        "players": [{"name": name, "slug": player_slug(name)} for name in elo_names],
        "snapshots": [{
            "key": snapshot["key"],
            "label": event_label(snapshot["key"], snapshot["label"]),
            "date": snapshot["date"],
            "activity_size": snapshot["activity_size"],
            "activity_required": snapshot["activity_required"],
            "rows": [[elo_ids[row["name"]], round(row["rating"], 1), round(row["change"], 1),
                      row["events"], row["recent"], row["last"], round(row["penalty"], 1), row["status"]]
                     for row in snapshot["rows"]],
        } for snapshot in elo_snapshots],
    }
    elo_checks = []
    for label, first, last in [("2014.–2023.", 2014, 2023), ("2024.–2026.", 2024, 2026)]:
        checks = [check for check in elo_result["checks"] if first <= check["year"] <= last]
        pairs = sum(check["pairs"] for check in checks)
        top_pairs = sum(check["top_pairs"] for check in checks)
        elo_checks.append({"label": label, "pairs": pairs,
                           "accuracy": round(100 * sum(check["correct"] for check in checks) / pairs, 1) if pairs else None,
                           "top_accuracy": round(100 * sum(check["top_correct"] for check in checks) / top_pairs, 1) if top_pairs else None})
    write_page("elo", "elo.html", {"title": "ELO", "elo_data": elo_payload, "elo_checks": elo_checks})

    # ── Medals ──
    team_podiums_sorted = []
    for _sc, _entries in _all_team_raw.items():
        _cat = "edp" if _sc == "edp" else "live"
        for _e in _entries:
            team_podiums_sorted.append({
                "code": _sc, "cat": _cat, "year": _e["year"],
                "podium": _e["podium"],
                "label": _e.get("label") or team_event_label(_sc, _e["year"]),
                "event_key": f"{_sc}{_e['year']}",
            })
    team_podiums_sorted.sort(key=_podium_chrono_key)

    pair_podiums_sorted = []
    for _sc, _entries in _all_pair_raw.items():
        _cat = "php" if _sc == "php" else "live"
        for _e in _entries:
            pair_podiums_sorted.append({
                "code": _sc, "cat": _cat, "year": _e["year"],
                "podium": _e["podium"],
                "label": _e.get("label") or pair_event_label(_sc, _e["year"]),
                "event_key": f"{_sc}{_e['year']}",
            })
    pair_podiums_sorted.sort(key=_podium_chrono_key)

    write_page("medals", "medals.html", {
        "title": "Medalje",
        "medal_data": medal_data,
        "series": SERIES,
        "events_medals": events_medals,
        "live_team_series": live_team_series,
        "live_pair_series": live_pair_series,
        "team_podiums_sorted": team_podiums_sorted,
        "pair_podiums_sorted": pair_podiums_sorted,
        "data": data,
    })

    # ── Player detail pages ──
    # Timeline rows follow the calendar (open and HKS mixed), active series first
    _by_month = sorted(SERIES, key=lambda s: s.month)
    tl_active_series  = [(s.code, s.name) for s in _by_month if not s.defunct]
    tl_defunct_series = [(s.code, s.name) for s in _by_month if s.defunct]

    def _percentile(rank: int | None, total: int | None) -> float | None:
        """Higher is better: 1st place → 100, last → 0. None when undefined."""
        if rank is None or total is None or total < 1:
            return None
        if total == 1:
            return 100.0
        pct = (total - rank) / (total - 1) * 100.0
        return max(0.0, min(100.0, pct))

    for p in data.players:
        slug = player_slug(p.name)
        g, s, b = p.medal_counts()

        podium: list[dict] = []
        chart_labels: list[str] = []
        chart_ranks: list[int] = []
        chart_totals: list[int | None] = []
        chart_percentiles: list[float | None] = []
        chart_cats: list[str] = []
        chart_series: list[str] = []
        chart_scores: list[list[str]] = []
        for t in data.tournaments:
            ed = p.event_details.get(t.key)
            if ed is not None:
                total_n = data.contestants_count.get(t.key)
                pct = _percentile(ed.rank, total_n)
                code = series_code_from_key(t.key)
                s_info = SERIES_BY_CODE.get(code)
                cat = "hks" if (s_info and s_info.category == "hks") else "live"
                chart_labels.append(event_label(t.key, t.label))
                chart_ranks.append(ed.rank)
                chart_totals.append(total_n)
                chart_percentiles.append(round(pct, 1) if pct is not None else None)
                chart_cats.append(cat)
                chart_series.append(code)
                limits = score_limits_for_key(t.key) or {}
                if ed.is_finalist:
                    lines = ["Osnovni dio: " + score_text(ed.regular, limits.get("regular"))]
                    regular, total = parse_points(ed.regular), parse_points(ed.total)
                    if regular is not None and total is not None:
                        lines.append("Finale: " + score_text(total - regular, limits.get("final")))
                    lines.append("Ukupno: " + score_text(ed.total, limits.get("total")))
                else:
                    lines = ["Bodovi: " + score_text(ed.total, limits.get("regular"))]
                chart_scores.append(lines)
                if ed.rank <= 3:
                    podium.append({"t": t, "rank": ed.rank, "series": code, "year": int(t.year)})
        podium.sort(key=_medal_sort_key)
        edp_medals  = _team_player_medals.get(_pmk(p.name), [])
        pair_medals = _pair_player_medals.get(_pmk(p.name), [])
        chart_labels_js = Markup(json.dumps(chart_labels, ensure_ascii=False))
        chart_ranks_js = Markup(json.dumps(chart_ranks, ensure_ascii=False))
        chart_totals_js = Markup(json.dumps(chart_totals, ensure_ascii=False))
        chart_percentiles_js = Markup(json.dumps(chart_percentiles, ensure_ascii=False))
        chart_cats_js = Markup(json.dumps(chart_cats, ensure_ascii=False))
        chart_series_js = Markup(json.dumps(chart_series, ensure_ascii=False))
        chart_max = max(chart_ranks) if chart_ranks else 1

        tl_years, tl_active, tl_defunct = _build_timeline(
            data, p, tl_active_series, tl_defunct_series
        )

        opponent_data = profile_opponent_data(slug)
        write_page(f"players/{slug}", "player.html", {
            "title": p.name,
            "player": p,
            "current_slug": slug,
            "opponent_data": opponent_data,
            "opponent_series": [s for s in SERIES if opponent_data and any(event["series"] == s.code for event in opponent_data["events"])],
            "player_options": player_options,
            "podium": podium,
            "edp_medals": edp_medals,
            "pair_medals": pair_medals,
            "known_slugs": known_slugs,
            "g": g,
            "s": s,
            "b": b,
            "blurb_for_key": blurb_for_key,
            "chart_labels_js": chart_labels_js,
            "chart_ranks_js": chart_ranks_js,
            "chart_totals_js": chart_totals_js,
            "chart_percentiles_js": chart_percentiles_js,
            "chart_cats_js": chart_cats_js,
            "chart_series_js": chart_series_js,
            "chart_scores_js": Markup(json.dumps(chart_scores, ensure_ascii=False)),
            "chart_max": chart_max,
            "has_chart": len(chart_ranks) >= 2,
            "tl_years": tl_years,
            "series": SERIES,
            "tl_active": tl_active,
            "tl_defunct": tl_defunct,
        })

    # ── Team/pair-only player pages ──
    _seen_extra: set[str] = set()
    for _name in _extra_names:
        _slug = player_slug(_name)
        if _slug in _indiv_slugs or _slug in _seen_extra:
            continue
        _seen_extra.add(_slug)
        _mk = _pmk(_name)
        _tm = _team_player_medals.get(_mk, [])
        _pm = _pair_player_medals.get(_mk, [])
        write_page(f"players/{_slug}", "player.html", {
            "title": _name,
            "player": SimpleNamespace(name=_name),
            "current_slug": _slug,
            "player_options": player_options,
            "podium": [],
            "edp_medals": _tm,
            "pair_medals": _pm,
            "known_slugs": known_slugs | _seen_extra,
            "g": 0, "s": 0, "b": 0,
            "blurb_for_key": blurb_for_key,
            "chart_labels_js": Markup("[]"),
            "chart_ranks_js": Markup("[]"),
            "chart_totals_js": Markup("[]"),
            "chart_percentiles_js": Markup("[]"),
            "chart_cats_js": Markup("[]"),
            "chart_series_js": Markup("[]"),
            "chart_max": 1,
            "has_chart": False,
            "tl_years": [],
            "series": SERIES,
            "tl_active": [],
            "tl_defunct": [],
        })

    # ── Tournaments list ──
    # Group tournaments by series then by category, HKS first
    from collections import defaultdict
    tournaments_by_series: dict[str, list] = defaultdict(list)
    for t in data.tournaments:
        sc = series_code_from_key(t.key)
        tournaments_by_series[sc].append(t)

    def _series_group(cat):
        return [
            {
                "series": s,
                "tournaments": sorted(
                    tournaments_by_series.get(s.code, []),
                    key=lambda t: t.year or 0,
                ),
            }
            for s in SERIES
            if s.category == cat and tournaments_by_series.get(s.code)
        ]

    # Events page: Live Events (active) then Defunct Live Events
    _events_live_order = ["mmm", "sova", "oo"]
    _events_defunct_order = ["zimko", "ovako"]

    def _series_group_filtered(cat, defunct):
        order = _events_live_order if not defunct else _events_defunct_order
        groups = [
            g for g in _series_group(cat)
            if g["series"].defunct == defunct
        ]
        return sorted(
            groups,
            key=lambda g: order.index(g["series"].code)
            if g["series"].code in order else 99,
        )

    category_groups = [
        {"label": "HKS", "groups": _series_group("hks")},
        {"label": "Open kvizovi", "groups": _series_group_filtered("live", False)},
        {"label": "Neaktivni openi", "groups": _series_group_filtered("live", True)},
    ]
    # Team-only event years per series (not in individual data), for events page links
    _team_only_by_series: dict[str, list[dict]] = {}
    for _sc, _entries in _all_team_raw.items():
        if _sc == "edp":
            continue
        _keys = {t.key for t in data.tournaments}
        _extra = [e for e in _entries if f"{_sc}{e['year']}" not in _keys]
        if _extra:
            _team_only_by_series[_sc] = sorted(_extra, key=lambda e: e["year"], reverse=True)

    write_page("events", "tournaments.html", {
        "title": "Događaji",
        "category_groups": category_groups,
        "edp_by_year": edp_by_year,
        "php_by_year": php_by_year,
        "team_only_by_series": _team_only_by_series,
        "blurb_for_key": blurb_for_key,
    })

    # ── EDP year detail pages ──
    for entry in edp_raw:
        write_page(f"events/edp{entry['year']}", "edp_event.html", {
            "title": f"EDP {entry['year']}.",
            "year": entry["year"],
            "podium": entry["podium"],
            "external_link": entry.get("external_link"),
        })

    # ── PHP year detail pages ──
    for entry in php_raw:
        write_page(f"events/php{entry['year']}", "php_event.html", {
            "title": f"PHP {entry['year']}.",
            "year": entry["year"],
            "podium": entry["podium"],
            "external_link": entry.get("external_link"),
        })

    # Build lookup: (series_code, year) → team/pair podium entry
    _team_by_event: dict[tuple[str, int], dict] = {}
    for _sc, _entries in _all_team_raw.items():
        if _sc == "edp":
            continue
        for _e in _entries:
            _team_by_event[(_sc, _e["year"])] = _e

    _pair_by_event: dict[tuple[str, int], dict] = {}
    for _sc, _entries in _all_pair_raw.items():
        if _sc == "php":
            continue
        for _e in _entries:
            _pair_by_event[(_sc, _e["year"])] = _e

    # ── Tournament detail pages ──
    for t in data.tournaments:
        rows = data.standings_rows(t.key)
        has_sheet = t.key in data.sheet_by_key
        podium: list[tuple[str, int]] = []
        for p in data.players:
            r = p.ranks.get(t.key)
            if r is not None and 1 <= r <= 3:
                podium.append((p.name, r))
        podium.sort(key=lambda x: (x[1], x[0].lower()))
        finalist_count = sum(1 for row in rows if row.is_finalist)
        placement_only = bool(rows) and not any(
            row.total is not None or row.is_finalist for row in rows
        )
        sc = series_code_from_key(t.key)
        series_obj = SERIES_BY_CODE.get(sc)
        is_score_only = series_obj is not None and series_obj.category == "hks"
        is_live_event = series_obj is not None and series_obj.category == "live"
        # Team results for this specific event year (if available)
        _year_match = re.search(r"(\d{4})", t.key)
        _event_year = int(_year_match.group(1)) if _year_match else None
        team_entry = _team_by_event.get((sc, _event_year)) if _event_year else None
        pair_entry = _pair_by_event.get((sc, _event_year)) if _event_year else None
        _meta = event_date_for(t.key) or {}
        write_page(f"events/{t.key}", "tournament.html", {
            "title": event_label(t.key, t.label),
            "t": t,
            "rows": rows,
            "has_sheet": has_sheet,
            "podium": podium,
            "finalist_count": finalist_count,
            "placement_only": placement_only,
            "is_score_only": is_score_only,
            "is_live_event": is_live_event,
            "blurb_for_key": blurb_for_key,
            "team_entry": team_entry,
            "pair_entry": pair_entry,
            "team_only": False,
            "external_link": _meta.get("external_link"),
        })

    # ── Team-only event pages (no individual data) ──
    _tournament_keys = {t.key for t in data.tournaments}
    for _sc, _entries in _all_team_raw.items():
        if _sc == "edp":
            continue
        _series_obj = SERIES_BY_CODE.get(_sc)
        if not _series_obj:
            continue
        for _entry in _entries:
            _ekey = f"{_sc}{_entry['year']}"
            if _ekey in _tournament_keys:
                continue
            _raw = _entry.get("label") or f"{_series_obj.name} {_entry['year']}"
            _disp = event_label(_ekey, _raw)
            _t = SimpleNamespace(label=_disp, key=_ekey)
            _team_ext = _entry.get("external_link") or (event_date_for(_ekey) or {}).get(
                "external_link"
            )
            write_page(f"events/{_ekey}", "tournament.html", {
                "title": _disp,
                "t": _t,
                "rows": [],
                "has_sheet": False,
                "podium": [],
                "finalist_count": 0,
                "placement_only": False,
                "is_score_only": False,
                "is_live_event": True,
                "blurb_for_key": blurb_for_key,
                "team_entry": _entry,
                "pair_entry": None,
                "team_only": True,
                "external_link": _team_ext,
            })

    print(f"Built {pages} pages → {OUT.relative_to(BASE)}/")


if __name__ == "__main__":
    base = sys.argv[1] if len(sys.argv) > 1 else ""
    build(base)
