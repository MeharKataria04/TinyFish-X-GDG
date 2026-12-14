"""Unit tests for pure logic only. The FIXTURE data below is for tests; the app never uses it."""
import sys, os, unittest
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from verification import get_status
from matching import score
from dedupe import remove_duplicates

TODAY = date(2026, 12, 14)
FIXTURE_PROFILE = {"skills": ["Python", "SQL"], "roles": ["Software"], "degree": "B.Tech",
                   "branch": "Computer Science", "grad_year": 2027, "locations": ["Bengaluru"], "work_mode": "Hybrid"}


class StatusTests(unittest.TestCase):
    def test_closed_quote_wins(self):
        self.assertEqual(get_status({"closed_quote": "Closed", "deadline": "2027-01-01"}, TODAY)[0], "CLOSED")
    def test_past_deadline_is_closed(self):
        self.assertEqual(get_status({"deadline": "2026-12-01"}, TODAY)[0], "CLOSED")
    def test_future_deadline_is_open(self):
        self.assertEqual(get_status({"deadline": "2026-12-14"}, TODAY)[0], "OPEN")
    def test_open_quote_without_deadline(self):
        self.assertEqual(get_status({"open_quote": "Apply now"}, TODAY)[0], "OPEN")
    def test_nothing_is_unverified(self):
        self.assertEqual(get_status({}, TODAY)[0], "UNVERIFIED")


class ScoreTests(unittest.TestCase):
    def test_unknown_gets_neutral_half(self):
        total, _, _ = score({"title": "Software Intern"}, FIXTURE_PROFILE)
        self.assertEqual(total, 60)  # role 20 full + the other 80 points at half = 40
    def test_perfect_match_is_100(self):
        item = {"title": "Software Intern", "required_skills": "python, sql", "eligibility": "B.Tech Computer Science",
                "graduation_year_requirement": "2027", "location": "Bengaluru", "work_mode": "Hybrid"}
        self.assertEqual(score(item, FIXTURE_PROFILE)[0], 100)


class DedupeTests(unittest.TestCase):
    def test_same_company_title(self):
        a = {"company": "Acme", "title": "Intern"}
        self.assertEqual(len(remove_duplicates([a, dict(a, apply_url="x")])), 1)
    def test_same_apply_link(self):
        a = {"company": "A", "title": "One", "apply_url": "http://x.com/1"}
        b = {"company": "B", "title": "Two", "apply_url": "http://x.com/1/"}
        self.assertEqual(len(remove_duplicates([a, b])), 1)

if __name__ == "__main__":
    unittest.main()
