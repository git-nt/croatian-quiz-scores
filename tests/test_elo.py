import json
import unittest
from datetime import date
from itertools import combinations
from pathlib import Path

from data import load_ranking_data
from elo import Event, Rating, DISPLAY_START, INTERNAL_START, calculate, changes_for_event, display_rating, event_day, events_from_data, observed_result


def rows(result, index=-1):
    return {row['name']: row for row in result['snapshots'][index]['rows']}


def quiz(key, day, names, ranks=None, complete=True):
    return Event(key, key, day, dict(zip(names, ranks or range(1, len(names) + 1))), complete)


class EloTests(unittest.TestCase):
    def test_display_scale_is_broad_fixed_and_monotone(self):
        self.assertEqual(Rating().value, 1500)
        self.assertEqual(display_rating(INTERNAL_START), DISPLAY_START)
        self.assertEqual(display_rating(1000), 1000)
        self.assertEqual(display_rating(2750), 2750)
        values = [display_rating(n) for n in range(900, 3400)]
        self.assertTrue(all(a < b for a, b in zip(values, values[1:])))

    def test_three_initial_wins_in_a_large_field_establish_high_rating_quickly(self):
        names = [f'Player {i}' for i in range(52)]
        events = [quiz(str(i), date(2026, i + 1, 1), names) for i in range(3)]
        for event in events:
            event.scores = {name: {'total': 200 - i * 3, 'regular': None, 'finalist': False}
                            for i, name in enumerate(names)}
        result = calculate(events)
        winner = rows(result)[names[0]]
        self.assertGreaterEqual(winner['rating'], 2700)
        self.assertLess(winner['rating'], 3000)
        self.assertTrue(rows(result, 0)[names[0]]['provisional'])
        self.assertTrue(rows(result, 1)[names[0]]['provisional'])
        self.assertFalse(winner['provisional'])

    def test_repeated_unchanged_results_do_not_create_a_long_rating_climb(self):
        names = [f'Player {i}' for i in range(52)]
        events = [quiz(str(i), date(2024 + i // 12, 1 + i % 12, 1), names) for i in range(24)]
        result = calculate(events)
        initial = rows(result, 2)[names[1]]['rating']
        final = rows(result)[names[1]]['rating']
        self.assertLess(abs(final - initial), 25)

    def test_provisional_rating_accounts_for_opponent_strength_and_does_not_mutate_priors(self):
        event = quiz('field', date(2026, 1, 1), list('ABCDEFGH'))
        weak = {name: Rating(value=1000, dates=[date(2025, 1, 1)] * 3) for name in 'BCDEFGH'}
        strong = {name: Rating(value=2200, dates=[date(2025, 1, 1)] * 3) for name in 'BCDEFGH'}
        lower = INTERNAL_START + changes_for_event(event, weak)['A']
        higher = INTERNAL_START + changes_for_event(event, strong)['A']
        self.assertGreater(higher - lower, 1000)
        self.assertLess(lower, 2400)
        self.assertEqual(weak['B'].value, 1000)
        self.assertEqual(weak['B'].variance, Rating().variance)

    def test_three_unbeaten_appearances_out_of_five_rank_first_in_every_order(self):
        for played in combinations(range(5), 3):
            events = []
            for i in range(5):
                names = list('ABCDEFGH') if i in played else list('BCDEFGH')
                events.append(quiz(str(i), date(2026, i + 1, 1), names))
            result = calculate(events)
            values = rows(result)
            self.assertEqual(result['snapshots'][-1]['rows'][0]['name'], 'A', played)
            self.assertGreater(values['A']['rating'], values['B']['rating'], played)
            self.assertEqual(values['A']['status'], 'active')

    def test_equal_placements_are_draws_and_player_order_does_not_change_ratings(self):
        tied = calculate([quiz('tie', date(2026, 1, 1), ['A', 'B'], [1, 1])])
        self.assertAlmostEqual(rows(tied)['A']['rating'], DISPLAY_START)
        self.assertAlmostEqual(rows(tied)['B']['rating'], DISPLAY_START)
        a = quiz('a', date(2026, 1, 1), ['A', 'B', 'C'], [1, 2, 2])
        b = quiz('a', date(2026, 1, 1), ['C', 'B', 'A'], [2, 2, 1])
        left, right = rows(calculate([a])), rows(calculate([b]))
        for name in left:
            self.assertAlmostEqual(left[name]['rating'], right[name]['rating'], places=6)
        self.assertAlmostEqual(left['B']['rating'], left['C']['rating'])

    def test_future_results_do_not_change_historical_snapshots(self):
        early = [quiz('a', date(2025, 1, 1), list('ABC')), quiz('b', date(2025, 2, 1), list('BCA'))]
        future = quiz('future', date(2026, 1, 1), list('CABD'))
        self.assertEqual(calculate(early)['snapshots'], calculate(early + [future])['snapshots'][:2])

    def test_absence_freezes_rating_and_last_appearance_change(self):
        events = [quiz('first', date(2024, 1, 1), list('ABC'))]
        events += [quiz(str(i), date(2025, i + 1, 1), list('CDE')) for i in range(5)]
        result = calculate(events)
        first, last = rows(result, 0)['A'], rows(result)['A']
        self.assertEqual(first['rating'], last['rating'])
        self.assertEqual(first['change'], last['change'])
        self.assertEqual(last['status'], 'inactive')
        self.assertEqual(last['last'], 'first')

    def test_activity_is_three_of_last_five_with_early_bootstrap(self):
        events = [quiz('a', date(2026, 1, 1), list('ABCD'))]
        events += [quiz(str(i), date(2026, i + 2, 1), list('BCD')) for i in range(4)]
        result = calculate(events)
        self.assertEqual(rows(result, 3)['A']['status'], 'active')
        self.assertEqual(rows(result)['A']['status'], 'low_activity')
        self.assertEqual(result['snapshots'][-1]['activity_required'], 3)
        self.assertEqual(result['snapshots'][-1]['activity_size'], 5)

    def test_incomplete_fields_are_not_treated_as_complete_tournaments(self):
        events = [quiz('full', date(2025, 1, 1), list('ABC')), quiz('partial', date(2025, 2, 1), list('AZ'), complete=False)]
        result = calculate(events)
        self.assertNotIn('Z', rows(result))
        self.assertEqual(rows(result)['A']['events'], 1)
        self.assertEqual(rows(result, 0)['A']['rating'], rows(result)['A']['rating'])

    def test_month_only_and_multi_day_dates_have_deterministic_order(self):
        self.assertEqual(event_day('mmm2018', '6.–8.10.2018.'), (date(2018, 10, 8), True))
        self.assertEqual(event_day('cro2026', 'listopad 2026.'), (date(2026, 10, 31), False))

    def test_score_margin_softens_close_finishes_and_uses_comparable_phases(self):
        e = quiz('close', date(2026, 1, 1), ['A', 'B'])
        e.scores = {'A': {'total': 135, 'regular': 100, 'finalist': True}, 'B': {'total': 99, 'regular': None, 'finalist': False}}
        mixed = observed_result(e, 'A', 'B')
        self.assertGreater(mixed, .5)
        self.assertLess(mixed, .6)
        e.scores['B'] = {'total': 134, 'regular': 110, 'finalist': True}
        self.assertAlmostEqual(observed_result(e, 'A', 'B'), mixed)
        close = changes_for_event(e, {'A': Rating(), 'B': Rating()})['A']
        e.scores['B']['total'] = 100
        wide = changes_for_event(e, {'A': Rating(), 'B': Rating()})['A']
        self.assertLess(close, wide)

    def test_format_weights_follow_latest_requested_hierarchy(self):
        data = load_ranking_data()
        base = Path(__file__).resolve().parents[1]
        events = {e.key: e for e in events_from_data(data, json.loads((base / 'event_dates.json').read_text()))}
        self.assertEqual(events['wqc2026'].weight, events['mmm2026'].weight)
        self.assertEqual(events['wqc2026'].weight, events['oo2026'].weight)
        self.assertLess(events['cro2026'].weight, events['wqc2026'].weight)

    def test_historical_walk_forward_predictions_and_named_sanity_checks(self):
        base = Path(__file__).resolve().parents[1]
        data = load_ranking_data()
        events = events_from_data(data, json.loads((base / 'event_dates.json').read_text()))
        self.assertEqual([e.key for e in events if not e.complete], ['sova2024'])
        result = calculate(events)
        by_key = {s['key']: s for s in result['snapshots']}
        active = lambda key: [r for r in by_key[key]['rows'] if r['status'] == 'active']
        for key in ['wqc2014', 'wqc2015', 'cro2016']:
            self.assertEqual(active(key)[0]['name'], 'Dorjana Širola')
        for key in ['cro2022', 'cro2023']:
            self.assertEqual(active(key)[0]['name'], 'Dean Kotiga')
            self.assertEqual(active(key)[1]['name'], 'Neven Trgovec')
        expected = ['Domagoj Pozderac', 'Neven Trgovec', 'Lucian Šošić', 'Lovro Jurišić']
        self.assertEqual([r['name'] for r in active('oo2026')[:4]], expected)
        self.assertEqual([r['name'] for r in active('mmm2026')[:2]], expected[:2])
        self.assertEqual([r['name'] for r in active('cro2026')[:2]], expected[:2])
        # A four-quiz season needs two recent appearances, not three of five
        # spanning a different, busier season. Kotiga played 3/4 in 2020.
        for event in events:
            if event.day.year == 2020:
                self.assertEqual(next(r for r in by_key[event.key]['rows'] if r['name'] == 'Dean Kotiga')['status'], 'active')
        self.assertGreater(active('oo2026')[1]['rating'], 2800)
        self.assertLess(active('oo2026')[2]['rating'], 2800)
        # Different uncertainty allows different gains; a narrow finish must
        # still give both players a positive, reasonably similar update.
        self.assertTrue(all(row['change'] > 0 for row in active('oo2026')[:2]))
        self.assertLess(abs(active('oo2026')[0]['change'] - active('oo2026')[1]['change']), 10)
        kotiga = next(r for r in by_key['oo2026']['rows'] if r['name'] == 'Dean Kotiga')
        self.assertEqual(kotiga['status'], 'low_activity')
        frozen = next(r['rating'] for r in by_key['mmm2023']['rows'] if r['name'] == 'Dean Kotiga')
        for snapshot in result['snapshots']:
            if '2023-10' <= snapshot['date'] < '2026-09':
                row = next(r for r in snapshot['rows'] if r['name'] == 'Dean Kotiga')
                self.assertEqual(row['rating'], frozen)
        checks = [c for c in result['checks'] if c['year'] >= 2024]
        n = sum(c['pairs'] for c in checks)
        accuracy = sum(c['correct'] for c in checks) / n
        self.assertGreater(accuracy, .80)
        self.assertLess(sum(c['brier'] for c in checks) / n, .15)
        print('Walk-forward 2024–2026:', n, 'pairs;', round(100 * accuracy, 1), '% accurate')


if __name__ == '__main__':
    unittest.main()
