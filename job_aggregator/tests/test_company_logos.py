import unittest

from app.ingest.company_logos import collect_companies, company_key


class CompanyKeyTests(unittest.TestCase):
    def test_matches_the_database_key(self):
        self.assertEqual(company_key("Mom&#8217;s Meals"), "mom s meals")
        self.assertEqual(company_key("  Monday.com "), "monday com")
        self.assertEqual(company_key("BRÜGGEN GmbH"), "brüggen gmbh")


class CollectCompaniesTests(unittest.TestCase):
    def test_keeps_one_row_per_company_with_what_the_feed_gave(self):
        rows = [
            {"company": "Zscaler", "company_logo_url": "https://cdn.example/z.png", "company_website": "https://www.zscaler.com/careers"},
            {"company": "zscaler", "company_logo_url": "", "company_website": ""},
            {"company": "Nobody"},
        ]
        self.assertEqual(
            collect_companies(rows),
            [{"company_key": "zscaler", "domain": "zscaler.com", "logo_url": "https://cdn.example/z.png"}],
        )

    def test_refuses_links_that_are_not_https_or_are_job_boards(self):
        rows = [
            {"company": "A", "company_logo_url": "http://cdn.example/a.png"},
            {"company": "B", "company_logo_url": "javascript:alert(1)"},
            {"company": "C", "company_website": "https://www.linkedin.com/company/c"},
        ]
        self.assertEqual(collect_companies(rows), [])


if __name__ == "__main__":
    unittest.main()
