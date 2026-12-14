import unittest
from unittest import mock

from app.ingest import company_profiles as profiles


def binding(site, qid, links="10", **values):
    row = {"site": {"value": site}, "item": {"value": f"http://www.wikidata.org/entity/{qid}"}, "links": {"value": links}}
    row.update({name: {"value": value} for name, value in values.items()})
    return row


class Reply:
    def __init__(self, status, bindings=()):
        self.status_code = status
        self._bindings = list(bindings)

    def json(self):
        return {"results": {"bindings": self._bindings}}


class ParseTest(unittest.TestCase):
    def test_reads_one_company_across_its_rows(self):
        rows = [
            binding("https://stripe.com/", "Q1", inception="2010-01-01T00:00:00Z", hqLabel="South San Francisco",
                    countryLabel="United States", industryLabel="financial services", employees="2500", asOf="2020-01-01T00:00:00Z"),
            binding("https://stripe.com/", "Q1", inception="2010-01-01T00:00:00Z", hqLabel="San Francisco",
                    countryLabel="United States", industryLabel="software industry", employees="8000", asOf="2022-01-01T00:00:00Z"),
        ]
        self.assertEqual(
            profiles.parse_profiles(rows, ["stripe.com"])["stripe.com"],
            {"wikidata_id": "Q1", "founded": 2010, "headquarters": "San Francisco, United States", "employees": 8000,
             "employees_year": 2022, "industries": ["financial services", "software"]},
        )

    def test_picks_the_company_wikipedia_writes_about(self):
        rows = [binding("https://www.airbnb.com/", "Q2", links="0"), binding("https://www.airbnb.com/", "Q3", links="60")]
        self.assertEqual(profiles.parse_profiles(rows, ["airbnb.com"])["airbnb.com"]["wikidata_id"], "Q3")

    def test_stores_nothing_when_two_organisations_could_be_meant(self):
        rows = [binding("https://imc.com", "Q4", links="3"), binding("https://imc.com", "Q5", links="7")]
        self.assertEqual(profiles.parse_profiles(rows, ["imc.com"]), {})

    def test_ignores_another_website_and_unlabelled_places(self):
        rows = [binding("https://notstripe.com", "Q6"), binding("https://wiz.io", "Q7", hqLabel="Q999")]
        found = profiles.parse_profiles(rows, ["stripe.com", "wiz.io"])
        self.assertEqual(list(found), ["wiz.io"])
        self.assertIsNone(found["wiz.io"]["headquarters"])


class UpdateTest(unittest.TestCase):
    def test_marks_unmatched_companies_as_checked_and_skips_bad_domains(self):
        asked = []

        def post(url, data, headers, timeout):
            asked.append(data["query"])
            return Reply(200, [binding("https://figma.com", "Q8", inception="2012-01-01T00:00:00Z")])

        companies = [
            {"company_key": "figma", "domain": "figma.com"},
            {"company_key": "nobody", "domain": "nobody.example"},
            {"company_key": "odd", "domain": "x> } DELETE"},
        ]
        rows = [row for batch in profiles._updates(companies, post=post) for row in batch]
        self.assertEqual([(row["company_key"], row["founded"]) for row in rows], [("figma", 2012), ("nobody", None)])
        self.assertNotIn("DELETE", asked[0])

    def test_stops_at_the_first_refusal_and_marks_nothing(self):
        calls = []

        def post(*args, **kwargs):
            calls.append(1)
            return Reply(429)

        companies = [{"company_key": f"c{i}", "domain": f"c{i}.com"} for i in range(65)]
        self.assertEqual(list(profiles._updates(companies, post=post)), [])
        self.assertEqual(len(calls), 1)

    def test_pauses_between_batches(self):
        pauses = []
        companies = [{"company_key": f"c{i}", "domain": f"c{i}.com"} for i in range(65)]
        batches = list(profiles._updates(companies, post=lambda *a, **k: Reply(200), sleep=pauses.append))
        self.assertEqual([len(batch) for batch in batches], [30, 30, 5])
        self.assertEqual(len(pauses), 2)


class RestTest(unittest.TestCase):
    def test_upserts_only_the_profile_columns(self):
        read = mock.Mock(status_code=200, json=lambda: [{"company_key": "figma", "domain": "figma.com"}])
        with mock.patch.object(profiles.requests, "get", return_value=read), \
                mock.patch.object(profiles.requests, "post", return_value=mock.Mock(status_code=201)) as write:
            saved = profiles.enrich_companies_via_rest("https://db.example", "key", post=lambda *a, **k: Reply(200))
        self.assertEqual(saved, 1)
        row = write.call_args.kwargs["json"][0]
        self.assertNotIn("domain", row)
        self.assertNotIn("logo_url", row)
        self.assertEqual(row["industries"], [])

    def test_a_database_without_the_columns_is_left_alone(self):
        with mock.patch.object(profiles.requests, "get", return_value=mock.Mock(status_code=400)), \
                mock.patch.object(profiles.requests, "post") as write:
            self.assertEqual(profiles.enrich_companies_via_rest("https://db.example", "key"), 0)
        write.assert_not_called()


if __name__ == "__main__":
    unittest.main()
