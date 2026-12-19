import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import { createJobsDb, type JobsDb, type TestJob } from "./helpers/jobs-db";

type Counts = Record<string, number>;

type Facets = {
  work_mode: Counts;
  country: Counts;
  experience: Counts;
  posted: Counts;
  currency: Counts;
  job_type: Counts;
  pay_stated: number;
  direct: number;
  visa: number;
  company: { key: string; name: string; count: number; domain: string | null; logo_url: string | null }[];
};

type Result = {
  total: number;
  jobs: { title: string; company: string; logo_url: string | null; company_domain: string | null }[];
  facets: Facets;
};

/** One posting per thing a filter can ask for. Titles are the handle tests assert on. */
const FIXTURES: TestJob[] = [
  { title: "Remote Platform Engineer", company: "Acme", location: "Remote - India", daysAgo: 0 },
  { title: "Hybrid Product Manager", company: "Beta Labs", location: "Pune (Hybrid)", daysAgo: 3,
    description: "Type: full-time. 6 years of experience. Salary: USD 90000 - 110000. We offer visa sponsorship." },
  { title: "Senior Data Analyst", company: "Beta Labs", location: "Berlin", daysAgo: 20, source: "arbeitnow",
    apply_url: "https://www.arbeitnow.com/jobs/a", description: "Type: part-time" },
  { title: "Design Intern", company: "Cobalt", location: "London", daysAgo: 45,
    description: "Salary: £30,000 - £35,000" },
  { title: "Head of Operations", company: "Delta", location: "Bengaluru", daysAgo: 1, source: "remotejobs",
    apply_url: "https://remotejobs.org/j/1", description: "Contract role. CTC 40-50 LPA" },
  { title: "Community Post", company: "Reddit", location: "Remote", is_community: true },
];

let jobs: JobsDb;
before(async () => {
  jobs = await createJobsDb();
  for (const job of FIXTURES) await jobs.insert(job);
});

async function search(filters: Record<string, unknown> = {}): Promise<Result> {
  const res = await jobs.db.query<{ out: Result }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify(filters)]);
  return res.rows[0].out;
}

async function titles(filters: Record<string, unknown>): Promise<string[]> {
  return (await search(filters)).jobs.map((job) => job.title).sort();
}

const ALL = ["Design Intern", "Head of Operations", "Hybrid Product Manager", "Remote Platform Engineer", "Senior Data Analyst"];
const R = "Remote Platform Engineer";
const H = "Hybrid Product Manager";
const S = "Senior Data Analyst";
const I = "Design Intern";
const O = "Head of Operations";

describe("search_jobs filters", () => {
  const cases: [string, Record<string, unknown>, string[]][] = [
    ["no filter leaves out community posts", {}, ALL],
    ["keyword in title", { q: "engineer" }, [R]],
    ["keyword is matched by stem", { q: "engineering" }, [R]],
    ["partial keyword while typing", { q: "anal" }, [S]],
    ["every keyword must match", { q: "product pune" }, [H]],
    ["keyword in company", { q: "cobalt" }, [I]],
    ["punctuation in a keyword is harmless", { q: "c++ & 'x' | !(" }, []],
    ["city", { place: "pune" }, [H]],
    ["city under another spelling", { place: "bangalore" }, [O]],
    ["remote", { modes: ["remote"] }, [O, R]],
    ["hybrid", { modes: ["hybrid"] }, [H]],
    ["on-site", { modes: ["onsite"] }, [I, S]],
    ["two work modes", { modes: ["hybrid", "onsite"] }, [I, H, S].sort()],
    ["full-time", { types: ["full_time"] }, [H]],
    ["part-time", { types: ["part_time"] }, [S]],
    ["contract", { types: ["contract"] }, [O]],
    ["internship", { types: ["internship"] }, [I]],
    ["country", { countries: ["IN"] }, [O, H, R].sort()],
    ["two countries", { countries: ["DE", "GB"] }, [I, S]],
    ["experience level", { levels: ["senior"] }, [H, S].sort()],
    ["company", { companies: ["beta labs"] }, [H, S].sort()],
    ["posted in the last day", { posted: 1 }, [R]],
    ["posted in the last 7 days", { posted: 7 }, [O, H, R].sort()],
    ["posted in the last 30 days", { posted: 30 }, [O, H, R, S].sort()],
    ["hide likely closed keeps old employer listings", { hide_old: true }, ALL],
    ["hide likely closed drops old job-board copies", { hide_old: true, posted: 30 }, [O, H, R, S].sort()],
    ["pay stated", { pay_stated: true }, [I, O, H].sort()],
    ["currency", { currency: "GBP" }, [I]],
    ["minimum pay in a currency", { currency: "USD", salary_min: 100000 }, [H]],
    ["minimum pay above every posting", { currency: "USD", salary_min: 200000 }, []],
    ["direct from employer", { direct: true }, [I, H, R].sort()],
    ["visa sponsorship", { visa: true }, [H]],
    ["source from an older link", { sources: ["arbeitnow"] }, [S]],
    ["any of several roles", { titles: ["product manager", "data analyst"] }, [H, S].sort()],
    ["filters combine", { countries: ["IN"], modes: ["hybrid"], types: ["full_time"], q: "product" }, [H]],
  ];
  for (const [name, filters, expected] of cases) {
    it(name, async () => assert.deepEqual(await titles(filters), expected));
  }

  it("leaves out jobs the person already applied to", async () => {
    const found = await titles({ exclude_urls: ["https://www.arbeitnow.com/jobs/a"] });
    assert.ok(!found.includes(S));
    assert.equal(found.length, ALL.length - 1);
  });
});

describe("search_jobs ordering and paging", () => {
  it("is newest first", async () => {
    assert.deepEqual((await search()).jobs.map((j) => j.title), [R, O, H, S, I]);
  });

  it("pages without repeating and keeps the full total", async () => {
    const first = await search({ limit: 2 });
    const second = await search({ limit: 2, offset: 2 });
    assert.equal(first.total, 5);
    assert.equal(second.total, 5);
    assert.deepEqual([...first.jobs, ...second.jobs].map((j) => j.title), [R, O, H, S]);
  });

  it("sorts by stated pay, with unstated pay last", async () => {
    const found = (await search({ sort: "salary", currency: null })).jobs.map((j) => j.title);
    assert.deepEqual(found.slice(0, 3), [H, O, I]);
  });

  it("puts postings that name the person's skills first", async () => {
    const found = (await search({ sort: "skills", skills: ["data analyst"] })).jobs.map((j) => j.title);
    assert.equal(found[0], S);
    assert.equal(found.length, 5);
  });
});

describe("search_jobs counts", () => {
  it("counts each option under the other filters, not its own", async () => {
    const { facets } = await search({ countries: ["IN"], modes: ["remote"] });
    assert.deepEqual(facets.work_mode, { remote: 2, hybrid: 1 });
    assert.deepEqual(facets.country, { IN: 2 });
    assert.equal(facets.experience.executive, 1);
  });

  it("counts date windows, pay, direct employers and visa", async () => {
    const { facets } = await search();
    assert.deepEqual(facets.posted, { "1": 1, "7": 3, "30": 4 });
    assert.equal(facets.pay_stated, 3);
    assert.equal(facets.direct, 3);
    assert.equal(facets.visa, 1);
    assert.deepEqual(facets.currency, { USD: 1, GBP: 1, INR: 1 });
  });

  it("lists companies with their key and count, busiest first", async () => {
    const { facets } = await search();
    assert.deepEqual(facets.company[0], { key: "beta labs", name: "Beta Labs", count: 2, domain: null, logo_url: null });
  });

  it("keeps counts when nothing matches", async () => {
    const result = await search({ types: ["temporary"] });
    assert.equal(result.total, 0);
    assert.deepEqual(result.jobs, []);
    assert.equal(result.facets.job_type.full_time, 1);
  });
});

describe("search_jobs logos", () => {
  it("takes the logo and website from the companies table, including for jobs added earlier", async () => {
    await jobs.insert({ title: "Logo Job", company: "Feedco" });
    await jobs.db.query("insert into public.companies (company_key, domain, logo_url) values ('feedco', 'feedco.com', 'https://img.example/c.png')");
    const found = (await search({ q: "logo" })).jobs[0];
    assert.equal(found.logo_url, "https://img.example/c.png");
    assert.equal(found.company_domain, "feedco.com");
  });
});

describe("search_jobs access", () => {
  it("can be called by a visitor who is not signed in", async () => {
    await jobs.db.exec("grant select on public.jobs to anon; create policy anon_read on public.jobs for select to anon using (true); set role anon;");
    try {
      assert.ok((await search()).total > 0);
    } finally {
      await jobs.db.exec("reset role");
    }
  });
});

describe("search_jobs review regressions", () => {
  let own: JobsDb;
  before(async () => {
    own = await createJobsDb();
    await own.insert({ title: "IT Support &#00; &#55357;&#56960;", location: "Cambridge, MA" });
    await own.insert({ title: "C++ Developer", location: "Sydney, Australia" });
    await own.insert({ title: "C# Developer", location: "Chicago, IL" });
    await own.insert({ title: ".NET Engineer", location: "Indianapolis" });
    await own.insert({ title: "Network Admin", location: "San Francisco, CA" });
    await own.insert({ title: "Support Lead", location: "San Francisco" });
  });

  async function found(filters: Record<string, unknown>) {
    const res = await own.db.query<{ out: Result }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify(filters)]);
    return res.rows[0].out.jobs.map((job) => job.title.split(" &")[0]).sort();
  }

  it("keeps C++, C#, .NET and IT apart", async () => {
    assert.deepEqual(await found({ q: "c++" }), ["C++ Developer"]);
    assert.deepEqual(await found({ q: "C#" }), ["C# Developer"]);
    assert.deepEqual(await found({ q: ".net" }), [".NET Engineer"]);
    assert.deepEqual(await found({ q: "IT" }), ["IT Support"]);
    assert.deepEqual(await found({ q: "the" }), []);
  });

  it("matches places as whole words and keeps a comma phrase together", async () => {
    assert.deepEqual(await found({ places: ["us"] }), []);
    assert.deepEqual(await found({ places: ["india"] }), []);
    assert.deepEqual(await found({ places: ["San Francisco, CA"] }), ["Network Admin", "Support Lead"]);
  });

  it("puts a US city that shares a name abroad in the US", async () => {
    assert.deepEqual(await found({ countries: ["US"] }), ["C# Developer", "IT Support", "Network Admin", "Support Lead"]);
    assert.deepEqual(await found({ countries: ["GB"] }), []);
  });
});

describe("search_jobs pay order", () => {
  it("compares currencies and hourly rates on one scale", async () => {
    const own = await createJobsDb();
    await own.insert({ title: "Rupees", description: "CTC 40-50 LPA" });
    await own.insert({ title: "Dollars", description: "Salary: USD 150000 - 180000" });
    await own.insert({ title: "Hourly", description: "Pays $60 per hour" });
    const res = await own.db.query<{ out: Result }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify({ sort: "salary" })]);
    assert.deepEqual(res.rows[0].out.jobs.map((job) => job.title), ["Dollars", "Hourly", "Rupees"]);
  });
});

describe("search_jobs keyword order", () => {
  it("puts jobs named for the keyword before ones that only mention it", async () => {
    const own = await createJobsDb();
    await own.insert({ title: "Product Designer", daysAgo: 9 });
    await own.insert({ title: "Backend Engineer", description: "You will design services.", daysAgo: 0 });
    const res = await own.db.query<{ out: Result }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify({ q: "designer" })]);
    assert.deepEqual(res.rows[0].out.jobs.map((job) => job.title), ["Product Designer", "Backend Engineer"]);
  });
});

describe("search_jobs saved roles", () => {
  it("matches a role against titles only, not text the posting mentions", async () => {
    const own = await createJobsDb();
    await own.insert({ title: "Product Designer" });
    await own.insert({ title: "Backend Engineer", description: "Work with a product designer." });
    const res = await own.db.query<{ out: Result }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify({ titles: ["product designer"] })]);
    assert.deepEqual(res.rows[0].out.jobs.map((job) => job.title), ["Product Designer"]);
  });
});
