import unittest

from app.ingest.limits import job_field, limit_rows


def row(title, company, day, community=False, description="x"):
    return {
        "title": title,
        "company": company,
        "posted_at": f"2026-12-{day:02d}T00:00:00+00:00",
        "is_community": community,
        "description": description,
    }


class JobFieldTests(unittest.TestCase):
    def test_matches_the_database_rules(self):
        for title, field in (
            ("Senior Software Engineer", "engineering"),
            ("Data Engineer", "data"),
            ("Sales Engineer", "sales"),
            ("Product Designer", "design"),
            ("Product Manager", "product"),
            ("Customer Support Specialist", "support"),
            ("Registered Nurse", "healthcare"),
            ("Financial Analyst", "finance"),
            ("Talent Acquisition Partner", "hr"),
            ("Content Marketing Lead", "marketing"),
            ("Operations Coordinator", "operations"),
            ("Barista", "other"),
        ):
            self.assertEqual(job_field(title), field, title)


class LimitRowsTests(unittest.TestCase):
    def test_keeps_every_field_instead_of_only_the_newest(self):
        rows = [row(f"Software Engineer {i}", f"Eng {i}", 20 - i) for i in range(12)]
        rows += [row(f"UX Designer {i}", f"Des {i}", 5 - i) for i in range(3)]
        kept = limit_rows(rows, listings=6, community=0)
        self.assertEqual(len(kept), 6)
        self.assertEqual(sum(1 for r in kept if r["title"].startswith("UX")), 3)

    def test_keeps_the_newest_community_posts_and_trims_long_text(self):
        rows = [row(f"Post {i}", "Reddit", 10 - i, community=True) for i in range(5)]
        rows.append(row("Software Engineer", "Acme", 1, description="y" * 20000))
        kept = limit_rows(rows, listings=5, community=2)
        self.assertEqual({r["title"] for r in kept if r["is_community"]}, {"Post 0", "Post 1"})
        self.assertEqual(len([r for r in kept if r["title"] == "Software Engineer"][0]["description"]), 12000)

    def test_one_company_cannot_fill_a_field(self):
        rows = [row(f"Software Engineer {i}", "Same Co", 20 - i) for i in range(20)]
        self.assertEqual(len(limit_rows(rows, listings=100, community=0)), 6)


if __name__ == "__main__":
    unittest.main()
