import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import { createJobsDb, type JobsDb } from "./helpers/jobs-db";

let jobs: JobsDb;
before(async () => {
  jobs = await createJobsDb();
});

type Job = Parameters<JobsDb["details"]>[0];

describe("work mode", () => {
  const cases: [string, Job, string | null][] = [
    ["location says remote", { location: "Remote - Croatia" }, "remote"],
    ["title says remote", { title: "Engineer (Remote)", location: "London" }, "remote"],
    ["description says fully remote", { location: "Berlin", description: "This is a fully remote position." }, "remote"],
    ["remote-only feed", { location: "Anywhere", source: "remotejobs" }, "remote"],
    ["location says hybrid", { location: "Bengaluru (Hybrid)" }, "hybrid"],
    ["description names a hybrid role", { location: "London", description: "This hybrid role is 3 days in office." }, "hybrid"],
    ["hybrid cloud is not a hybrid job", { location: "Pune", description: "You will run our hybrid cloud." }, "onsite"],
    ["a plain city", { location: "Mexico City" }, "onsite"],
    ["arbeitnow is not assumed remote", { location: "München", source: "arbeitnow" }, "onsite"],
    ["no location and no signal", { location: "" }, null],
  ];
  for (const [name, job, expected] of cases) {
    it(name, async () => assert.equal((await jobs.details(job)).work_mode, expected));
  }
});

describe("job type", () => {
  const cases: [string, Job, string | null][] = [
    ["intern in the title", { title: "Software Engineering Intern" }, "internship"],
    ["German working student", { title: "Werkstudent Marketing" }, "internship"],
    ["internal is not intern", { title: "Internal Auditor" }, null],
    ["contract in the title", { title: "Designer (Contract)" }, "contract"],
    ["part-time in the title", { title: "Part-time Bookkeeper" }, "part_time"],
    ["full-time in the description", { description: "Type: full-time. You will own contracts." }, "full_time"],
    ["a fixed-term role", { description: "This is a fixed-term contract for 12 months." }, "contract"],
    ["legal contracts are not a contract job", { description: "Review vendor contracts." }, null],
  ];
  for (const [name, job, expected] of cases) {
    it(name, async () => assert.equal((await jobs.details(job)).job_type, expected));
  }
});

describe("country and city", () => {
  const cases: [string, string[], string | null][] = [
    ["Bengaluru", ["IN"], "Bengaluru"],
    ["Pune, India", ["IN"], "Pune"],
    ["Bangalore, IN", ["IN"], "Bangalore"],
    ["San Francisco, CA", ["US"], "San Francisco"],
    ["US-SF, US-NYC, US-Remote", ["US"], null],
    ["Berlin, Berlin, Germany", ["DE"], "Berlin"],
    ["München, Bavaria", ["DE"], "München"],
    ["London", ["GB"], "London"],
    ["Mexico City", ["MX"], "Mexico City"],
    ["Remote - Croatia", ["HR"], null],
    ["Toronto, Canada", ["CA"], "Toronto"],
    ["Remote", [], null],
    ["Location TBD", [], null],
  ];
  for (const [location, countries, city] of cases) {
    it(location, async () => {
      const row = await jobs.details({ location });
      assert.deepEqual(row.countries, countries);
      assert.equal(row.city, city);
    });
  }

  it("uses the Arbeitnow country site when the town is unknown", async () => {
    const row = await jobs.details({ location: "Delft", source: "arbeitnow", apply_url: "https://www.arbeitnow.nl/jobs/1" });
    assert.deepEqual(row.countries, ["NL"]);
  });
});

describe("experience level", () => {
  const cases: [string, Job, string | null][] = [
    ["junior", { title: "Junior Developer" }, "entry"],
    ["senior", { title: "Sr. Product Manager" }, "senior"],
    ["staff", { title: "Staff Engineer" }, "lead"],
    ["director", { title: "Director of Sales" }, "executive"],
    ["head of", { title: "Head of Operations" }, "executive"],
    ["years in the description", { title: "Analyst", description: "3+ years of experience in finance." }, "mid"],
    ["company age is not experience", { title: "Analyst", description: "We have 12 years of history." }, null],
    ["plain manager is unknown", { title: "Product Manager" }, null],
  ];
  for (const [name, job, expected] of cases) {
    it(name, async () => assert.equal((await jobs.details(job)).experience_level, expected));
  }
});

describe("stated pay", () => {
  async function pay(description: string) {
    const row = await jobs.details({ description });
    return [row.salary_min, row.salary_max, row.salary_currency, row.salary_period];
  }
  const none = [null, null, null, null];

  it("reads a dollar range with k", async () => {
    assert.deepEqual(await pay("Salary: $120k - $150k plus equity"), [120000, 150000, "USD", "year"]);
  });
  it("reads a currency code range", async () => {
    assert.deepEqual(await pay("Salary: USD 90000 - 110000"), [90000, 110000, "USD", "year"]);
  });
  it("reads a pound range with commas", async () => {
    assert.deepEqual(await pay("The salary range is £45,000 to £55,000."), [45000, 55000, "GBP", "year"]);
  });
  it("reads lakhs per annum as rupees", async () => {
    assert.deepEqual(await pay("CTC 18-24 LPA"), [1800000, 2400000, "INR", "year"]);
  });
  it("reads an hourly rate", async () => {
    assert.deepEqual(await pay("Pay: $25 - $30 per hour"), [25, 30, "USD", "hour"]);
  });
  it("reads a single stated salary", async () => {
    assert.deepEqual(await pay("Base salary of €70,000 per year."), [70000, 70000, "EUR", "year"]);
  });
  it("ignores funding amounts", async () => {
    assert.deepEqual(await pay("We raised $50,000,000 last year."), none);
  });
  it("ignores monthly pay rather than calling it yearly", async () => {
    assert.deepEqual(await pay("Stipend: $1,500 per month"), none);
  });
  it("is empty when nothing is stated", async () => {
    assert.deepEqual(await pay("Competitive compensation."), none);
  });
});

describe("company and employer", () => {
  it("decodes HTML entities and builds a match key", async () => {
    const row = await jobs.details({ company: "Mom&#8217;s Meals", title: "R&amp;D Lead" });
    assert.equal(row.company, "Mom’s Meals");
    assert.equal(row.title, "R&D Lead");
    assert.equal(row.company_key, "mom s meals");
  });

  it("knows an employer board from a job aggregator", async () => {
    assert.equal((await jobs.details({ source: "lever" })).direct_employer, true);
    assert.equal((await jobs.details({ source: "arbeitnow" })).direct_employer, false);
  });

  it("takes the company website from a company-hosted apply link", async () => {
    const row = await jobs.details({ company: "Airbnb", apply_url: "https://careers.airbnb.com/positions/1" });
    assert.equal(row.company_domain, "airbnb.com");
  });

  it("never takes a job board as the company website", async () => {
    const row = await jobs.details({ company: "Nobody", apply_url: "https://www.arbeitnow.com/jobs/2" });
    assert.equal(row.company_domain, null);
  });

  it("uses the known website for a company on a shared board", async () => {
    const row = await jobs.details({ company: "Stripe", apply_url: "https://boards.greenhouse.io/stripe/jobs/3" });
    assert.equal(row.company_domain, "stripe.com");
  });

  it("notes visa sponsorship only when it is offered", async () => {
    assert.equal((await jobs.details({ description: "We offer visa sponsorship." })).mentions_visa, true);
    assert.equal((await jobs.details({ description: "We are unable to offer visa sponsorship." })).mentions_visa, false);
  });

  it("recomputes when a posting changes", async () => {
    const id = await jobs.insert({ location: "Pune" });
    await jobs.db.query("update public.jobs set location = 'Remote' where id = $1", [id]);
    const res = await jobs.db.query<{ work_mode: string }>("select work_mode from public.jobs where id = $1", [id]);
    assert.equal(res.rows[0].work_mode, "remote");
  });
});
