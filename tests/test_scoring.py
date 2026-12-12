import unittest
from pathlib import Path

from build import score_text
from data import EVENT_SCORING, load_ranking_data, parse_points, score_limits_for_key


class ScoringTests(unittest.TestCase):
    def test_wqc_changes_after_2021(self):
        self.assertEqual(score_limits_for_key("wqc2021")["regular"], 210)
        self.assertEqual(score_limits_for_key("wqc2022")["regular"], 240)

    def test_mmm_changes_in_2023_with_same_combined_maximum(self):
        self.assertEqual(score_limits_for_key("mmm2022"), {"regular": 160, "final": 40, "total": 200})
        self.assertEqual(score_limits_for_key("mmm2023"), {"regular": 150, "final": 50, "total": 200})

    def test_final_maximums_are_points_not_question_counts(self):
        for key in ("sova2017", "mmm2017"):
            self.assertEqual(score_limits_for_key(key), {"regular": 160, "final": 80, "total": 240})
        self.assertEqual(score_limits_for_key("mmm2018")["total"], 220)
        self.assertEqual(score_limits_for_key("zimko2019")["final"], 60)

    def test_croatian_open_and_recent_open_transitions(self):
        for key, regular, final in [
            ("cro2015", 150, 0), ("cro2016", 160, 0),
            ("cro2017", 210, 0), ("cro2026", 210, 0),
            ("sova2025", 160, 40), ("sova2026", 150, 50),
            ("oo2024", 160, 40), ("oo2025", 150, 50),
        ]:
            with self.subTest(key=key):
                self.assertEqual(score_limits_for_key(key), {"regular": regular, "final": final, "total": regular + final})

    def test_missing_scores_and_unknown_editions_do_not_invent_denominators(self):
        self.assertIsNone(score_limits_for_key("mmm2099"))
        self.assertEqual(score_text(None, 150), "—")
        self.assertEqual(score_text("-", 150), "—")
        self.assertEqual(score_text(0, 150), "0/150")
        self.assertEqual(score_text(12.5, 40), "12,5/40")
        self.assertEqual(score_text(120), "120")

    def test_entire_individual_archive_has_valid_maximums(self):
        archive = load_ranking_data(Path(__file__).resolve().parents[1] / "rank.xlsx")
        self.assertEqual({event.key for event in archive.tournaments}, set(EVENT_SCORING))
        for player in archive.players:
            for key, result in player.event_details.items():
                with self.subTest(player=player.name, event=key):
                    limits = score_limits_for_key(key)
                    total, regular = parse_points(result.total), parse_points(result.regular)
                    if total is not None:
                        self.assertGreaterEqual(total, 0)
                        self.assertLessEqual(total, limits["total" if result.is_finalist else "regular"])
                    if result.is_finalist and total is not None and regular is not None:
                        self.assertLessEqual(regular, limits["regular"])
                        self.assertGreaterEqual(total - regular, 0)
                        self.assertLessEqual(total - regular, limits["final"])


if __name__ == "__main__":
    unittest.main()
