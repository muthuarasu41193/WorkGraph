# Job inventory proposal (phase 0)

Checked 5 December 2026 against the public Greenhouse, Lever and Ashby APIs.
Nothing has been changed: `companies.json`, GitHub variables and secrets are as before.

## Choice

| Option | File | Boards | Jobs on boards | Description text |
|---|---|---|---|---|
| Today | `companies.json` | 6 (5 live) | 1,447 | 7.6 MB |
| First wave: boards with an India job, plus today's | `boards.wave1.json` | 128 | 17,940 | 108 MB |
| Full verified list | `boards.candidates.json` | 327 | 38,213 | 241 MB |

Both larger options exceed the feed's 5,000-job cap, so risks 1 and 2 below apply to the first
wave too. The wave only reduces storage and ingest time.

## Risks of a larger list

1. **The ranked feed would see only the newest 5,000 jobs** (`PROFILE_RANK_CANDIDATE_CAP`,
   `lib/jobs-catalog.ts`). Simulated on the full list, the 5,000th newest job was posted on
   3 December, two days before this check, and 338 of 2,142 India-located postings made the cut.
2. **Each ranked request loads those descriptions.** At about 6,300 characters per job on
   average, that is roughly 30 MB per request on the full list (estimate).
3. **The 30-minute workflow limit.** Production writes through Supabase REST (the only database
   secrets set), 25 rows per request. The last run took about 0.56 s per request. The full list
   plus current feeds is about 1,700 requests, so about 16 minutes of upserts, plus id lookups
   and fetching: an estimated 20 to 30 minutes. Not measured.
4. **The REST path never prunes** closed jobs, and the batching from Task 4 does not apply to it.
5. **Database size.** Description text alone is 241 MB for the full list. The current
   database size and plan limit were not checked.

## Counts for the full list

Estimates read from posting text. Community and remote feeds are not included.
India is a floor: postings with an unrecognised location count as `unknown`.

Live: 28421 of 38213 (stale: 9792).

| Source | Live jobs |
|---|---|
| greenhouse | 26082 |
| ashby | 1907 |
| lever | 432 |

| Country | Live jobs |
|---|---|
| US | 17739 |
| unknown | 4810 |
| IN | 1407 |
| GB | 1313 |
| remote | 853 |
| CA | 839 |
| DE | 552 |
| SG | 491 |
| AU | 417 |

| Title family | Live jobs |
|---|---|
| other | 11197 |
| engineering | 10707 |
| sales | 2999 |
| recruiting | 788 |
| product | 739 |
| finance | 706 |
| marketing | 644 |
| design | 337 |
| data | 242 |
| people | 62 |

| Family | US | unknown | IN | GB | remote | CA | DE | SG | AU |
|---|---|---|---|---|---|---|---|---|---|
| other | 6770 | 2080 | 561 | 506 | 325 | 292 | 252 | 224 | 187 |
| engineering | 7183 | 1485 | 595 | 420 | 286 | 373 | 139 | 121 | 105 |
| sales | 1435 | 713 | 74 | 243 | 173 | 51 | 118 | 88 | 104 |
| recruiting | 627 | 72 | 22 | 21 | 13 | 13 | 1 | 12 | 7 |
| product | 464 | 135 | 37 | 27 | 12 | 38 | 12 | 13 | 1 |
| finance | 468 | 109 | 51 | 31 | 13 | 17 | 7 | 7 | 3 |
| marketing | 406 | 94 | 26 | 38 | 23 | 18 | 18 | 14 | 7 |
| design | 216 | 53 | 16 | 19 | 3 | 22 | 4 | 3 | 1 |
| data | 136 | 54 | 19 | 6 | 5 | 13 | 1 | 8 | 0 |
| people | 34 | 15 | 6 | 2 | 0 | 2 | 0 | 1 | 2 |

Today's six boards have, in India: engineering 12, finance 6, sales 4, recruiting 3.

## India-located postings by board

All ages, including stale.

| ATS | Slug | India | All jobs |
|---|---|---|---|
| lever | paytm | 154 | 184 |
| greenhouse | okta | 105 | 360 |
| greenhouse | zscaler | 90 | 368 |
| greenhouse | mongodb | 73 | 432 |
| greenhouse | purestorage | 73 | 437 |
| lever | gohighlevel | 64 | 92 |
| greenhouse | databricks | 62 | 847 |
| lever | meesho | 59 | 60 |
| ashby | tekion | 55 | 82 |
| ashby | sarvam | 47 | 47 |
| greenhouse | stripe | 43 | 750 |
| lever | hevodata | 41 | 42 |
| greenhouse | point72 | 40 | 206 |
| greenhouse | highradius | 39 | 66 |
| greenhouse | sigmoid | 39 | 44 |
| greenhouse | rubrik | 38 | 230 |
| greenhouse | inmobi | 36 | 64 |
| greenhouse | coupang | 34 | 665 |
| greenhouse | smartsheet | 33 | 85 |
| greenhouse | payoneer | 33 | 102 |
| lever | zeta | 33 | 37 |
| greenhouse | anaplan | 33 | 129 |
| greenhouse | zenoti | 31 | 51 |
| greenhouse | tide | 29 | 96 |
| greenhouse | pubmatic | 28 | 84 |
| greenhouse | gitlab | 26 | 231 |
| greenhouse | fivetran | 25 | 186 |
| lever | veeva | 25 | 884 |
| greenhouse | netradyne | 24 | 36 |
| greenhouse | celonis | 23 | 234 |
| greenhouse | squarepointcapital | 22 | 87 |
| greenhouse | hackerrank | 18 | 31 |
| greenhouse | netskope | 17 | 130 |
| lever | acceldata | 17 | 42 |
| greenhouse | elastic | 16 | 364 |
| greenhouse | sentinellabs | 16 | 228 |
| greenhouse | gleanwork | 16 | 116 |
| lever | mindtickle | 16 | 17 |
| greenhouse | twilio | 15 | 102 |
| greenhouse | roblox | 15 | 257 |
| greenhouse | toast | 15 | 293 |
| lever | nium | 15 | 39 |
| greenhouse | appian | 15 | 155 |
| greenhouse | imc | 15 | 142 |
| ashby | signoz | 14 | 15 |
| greenhouse | zocdoc | 13 | 65 |
| ashby | openai | 13 | 884 |
| ashby | snowflake | 13 | 398 |
| ashby | ema | 13 | 39 |
| greenhouse | razorpaysoftwareprivatelimited | 12 | 16 |
| greenhouse | sumologic | 12 | 28 |
| greenhouse | bitgo | 12 | 60 |
| greenhouse | scopely | 12 | 162 |
| ashby | plane | 12 | 35 |
| greenhouse | wizinc | 11 | 96 |
| greenhouse | agoda | 11 | 329 |
| greenhouse | glance | 11 | 21 |
| greenhouse | towerresearchcapital | 11 | 90 |
| greenhouse | 6sense | 11 | 38 |
| lever | cred | 10 | 11 |
| lever | fampay | 10 | 10 |
| greenhouse | airbnb | 9 | 191 |
| greenhouse | groww | 9 | 9 |
| greenhouse | jfrog | 9 | 85 |
| lever | outreach | 9 | 18 |
| lever | cyderes | 9 | 12 |
| greenhouse | commvault | 8 | 58 |
| greenhouse | coinbase | 8 | 259 |
| ashby | spotdraft | 8 | 12 |
| greenhouse | newrelic | 7 | 42 |
| greenhouse | anthropic | 7 | 668 |
| greenhouse | togetherai | 7 | 82 |
| greenhouse | showpad | 7 | 26 |
| greenhouse | stockx | 7 | 19 |
| greenhouse | tripactions | 7 | 233 |
| greenhouse | zuora | 7 | 41 |
| ashby | harvey | 7 | 367 |
| greenhouse | worldquant | 7 | 81 |
| greenhouse | singlestore | 6 | 39 |
| greenhouse | starburst | 6 | 34 |
| greenhouse | datadog | 6 | 392 |
| greenhouse | observeai | 5 | 10 |
| greenhouse | samsara | 5 | 295 |
| greenhouse | turing | 5 | 31 |
| greenhouse | project44 | 5 | 13 |
| ashby | apollo | 5 | 36 |
| greenhouse | yext | 5 | 28 |
| ashby | atlan | 5 | 9 |
| greenhouse | druva | 4 | 15 |
| greenhouse | yugabyte | 4 | 19 |
| greenhouse | mixpanel | 4 | 36 |
| greenhouse | flexport | 4 | 214 |
| greenhouse | komodohealth | 4 | 19 |
| greenhouse | neo4j | 4 | 63 |
| ashby | clickhouse | 4 | 215 |
| ashby | cerebras | 4 | 111 |
| ashby | composio | 4 | 31 |
| greenhouse | taboola | 4 | 30 |
| greenhouse | bloomreach | 4 | 55 |
| greenhouse | launchdarkly | 3 | 36 |
| greenhouse | coursera | 3 | 34 |
| greenhouse | fourkites | 3 | 9 |
| greenhouse | waymo | 3 | 333 |
| ashby | cognition | 3 | 127 |
| greenhouse | xendit | 3 | 19 |
| greenhouse | jumptrading | 3 | 80 |
| greenhouse | figma | 2 | 132 |
| greenhouse | karat | 2 | 11 |
| greenhouse | adyen | 2 | 247 |
| lever | pocketfm | 2 | 14 |
| ashby | notion | 2 | 177 |
| ashby | elevenlabs | 2 | 95 |
| ashby | temporal | 2 | 96 |
| ashby | smallest | 2 | 2 |
| greenhouse | grafanalabs | 1 | 137 |
| greenhouse | orcasecurity | 1 | 13 |
| greenhouse | fastly | 1 | 50 |
| greenhouse | scaleai | 1 | 160 |
| greenhouse | seekout | 1 | 4 |
| greenhouse | duolingo | 1 | 58 |
| greenhouse | salesloft | 1 | 18 |
| lever | spotify | 1 | 110 |
| lever | xsolla | 1 | 185 |
| ashby | zapier | 1 | 6 |
| greenhouse | moloco | 1 | 52 |
| ashby | gigaml | 1 | 32 |

## How the list was built, and what is not proven

- Slugs were proposed from the assistant's own knowledge, not collected from each company's
  careers page as the plan said. The API check proves a board is live, not who owns it.
- Greenhouse returns the board's company name. Lever and Ashby names are made from the slug, so
  ownership there rests on sample titles, locations and the description text.
- Removed by hand as a different or unidentifiable employer: `greenhouse/archer` (veterinary
  clinic), `greenhouse/motive` (Denver agency), `greenhouse/wise` (US field sales),
  `greenhouse/ramp` (one test posting; `ashby/ramp` is kept), `greenhouse/slice`, `lever/porter`
  (nurse practitioners), `lever/hevo` (`lever/hevodata` is kept), `lever/fi`, `ashby/navi`,
  `ashby/pylon` (mortgage operations).
- Empty boards are left out, because ownership cannot be checked without postings.
- A Lever board hosted in the EU would read as dead: only `api.lever.co` is called.
- Across both batches: 894 candidates, 337 live, 24 empty, 533 not found, 0 unknown.

## Adzuna and GitHub variables

- No `ADZUNA_APP_ID` or `ADZUNA_APP_KEY` secret exists and no repository variables are set. The
  last production run logged `adzuna=0`. Setting `ADZUNA_COUNTRIES` alone would do nothing.
- Proposed values for later: `ADZUNA_COUNTRIES` = `in,us,gb`; `ADZUNA_SEARCH_QUERIES` =
  `software engineer|data analyst|product manager|recruiter|talent acquisition|human resources|sales executive|account manager|marketing manager|accountant|financial analyst|customer support`;
  one page per query.
- That is 3 countries x 12 queries x 1 page x 4 runs = 144 calls a day.
- **Blocked** until you confirm a licence covering a paid product and the account's rate limits,
  and the required linked "Adzuna" attribution (116 x 23 px) is planned. This is as recorded in
  the plan; the terms were not re-read: https://developer.adzuna.com/docs/terms_of_service

---

## Full list, board by board

Boards checked: 327. live: 327, empty: 0, dead: 0, unknown: 0

Jobs on live boards: 38213. Description text: 241.0 MB (characters / 1,000,000).

| ATS | Boards | Live | Jobs |
|---|---|---|---|
| greenhouse | 200 | 200 | 29741 |
| lever | 27 | 27 | 2575 |
| ashby | 100 | 100 | 5897 |

| ATS | Slug | Status | Company | Jobs | Sample titles |
|---|---|---|---|---|---|
| greenhouse | stripe | live | Stripe | 750 | Account Executive, AI Sales; Account Executive, AI Sales; Account Executive, AI Startups - Grower |
| greenhouse | airbnb | live | Airbnb | 191 | Account Executive (Hotels); AirCover Specialist, Claims Experience; Associate Legal Counsel, Japan |
| greenhouse | figma | live | Figma | 132 | Account Executive, Enterprise; Account Executive, Enterprise (Bengaluru, India); Account Executive, Enterprise (Berlin, Germany) |
| greenhouse | groww | live | Groww | 9 | Assistant Manager - Internal Audit; Associate - Influencer Marketing; Content - Intern |
| greenhouse | druva | live | Druva | 15 | Bay Area Sales - Future Opportunities; Field CTO; Global Account Manager (NY/NJ) |
| greenhouse | rubrik | live | Rubrik Job Board | 230 | Account Executive; Account Executive, Denmark; Account Executive, Finland |
| greenhouse | razorpaysoftwareprivatelimited | live | Razorpay Software Private Limited | 16 | Communication Designer; DevOps Enginer; Engineering Manager |
| greenhouse | observeai | live | Observe.AI | 10 | AI Agent Engineer, Client Facing; AI Agent Experience Designer; Director, Accounting |
| greenhouse | commvault | live | Commvault | 58 | Associate Counsel; AVP, Strategic Technology Alliances; Channel Sales Engineer (France) |
| greenhouse | netskope | live | Netskope | 130 | AI Agent Developer; AI Agent Quality Engineer; AI Business Analyst |
| greenhouse | zscaler | live | Zscaler | 368 | Account Executive; Account Executive - Commercial; Account Executive, Commercial |
| greenhouse | okta | live | Okta | 360 | AE, Okta & Auth0; Alliance Partnership Manager; AP & Expenses Projects Analyst |
| greenhouse | twilio | live | Twilio | 102 | Americas Sales Business Partner Manager; Applications Engineer 2; Architect |
| greenhouse | samsara | live | Samsara | 294 | Account Development Representative - Canada; Account Development Representative - Canada; Account Development Representative - DACH |
| greenhouse | databricks | live | Databricks | 847 | デリバリーソリューションアーキテクト; Account Executive; Account Executive - Digital Native |
| greenhouse | mongodb | live | MongoDB | 432 | 2027 - AI and People Transformation Intern, NYC; 2027 - Finance Intern, San Francisco; 2027 - Software Engineering Intern, AMER |
| greenhouse | elastic | live | Elastic | 364 | Account Executive Public Sector; AI Tool Admin; Analytics Engineer, HR Analytics |
| greenhouse | cockroachlabs | live | Cockroach Labs | 7 | Account Executive, UK; Deal Desk Manager, AMER; Director, Strategic Finance |
| greenhouse | singlestore | live | SingleStore | 39 | Business Development Representative; Business Development Representative; Director, AI Infrastructure & Strategic Partnerships |
| greenhouse | yugabyte | live | YugabyteDB | 19 | Developer Advocate; Director, HR; Director of Engineering, Core Database |
| greenhouse | starburst | live | Starburst | 34 | Account Executive; AI Agent Engineer; AI Platform Engineer |
| greenhouse | imply | live | Imply | 2 | Enterprise Account Executive (Remote); Staff Software Engineer (Remote) |
| greenhouse | fivetran | live | Fivetran | 186 | Account Executive, Commercial (Austin); Account Executive, Commercial (Denver); Account Executive, Commercial (Oakland) |
| greenhouse | mixpanel | live | Mixpanel | 36 | Business Development Associate; Customer Value Architect; Deal Desk Analyst (Eastern Time Zone Preferred) |
| greenhouse | newrelic | live | New Relic | 42 | Account Executive - Commercial Sales; Account Executive - Enterprise Sales; Account Executive - Enterprise Sales |
| greenhouse | datadog | live | Datadog | 392 | AI Research Engineer - Datadog AI Research; AI Research Scientist - Datadog AI Research; AI Research Scientist – Datadog AI Research |
| greenhouse | sumologic | live | Sumo Logic | 28 | Account Executive; Account Executive III; Backend Software Engineer II Backend - Cloud SIEM, CyberSecurity |
| greenhouse | pagerduty | live | PagerDuty | 51 | Account Manager - Boston; Account Manager (US); Business Development Representative - ATL |
| greenhouse | grafanalabs | live | Grafana Labs | 137 | Analyst Relations Manager / United States / Remote; Commercial Account Executive, Growth / Remote / Germany; Commercial  Solutions Engineer / UK / Remote |
| greenhouse | honeycomb | live | Honeycomb.io | 17 | Enterprise Account Executive - Central; Enterprise Account Executive - East; Enterprise Account Executive - West |
| greenhouse | wizinc | live | Wiz, Inc. | 96 | Accounts Receivable Specialist; Applied Data Scientist Expert; Applied Security Researcher |
| greenhouse | orcasecurity | live | Orca Security | 13 | Account Executive; AI Design Technologist; APAC Lead, CSM |
| greenhouse | sentinellabs | live | SentinelOne | 228 | Account Executive - Canada; Account Executive, SMB (Midwest); Account Executive, SMB (Mountain) |
| greenhouse | cloudflare | live | Cloudflare | 539 | Account Executive Public Sector UKI Central Government; Account Executive, Start Ups; AI Security Research & Red Team Engineer |
| greenhouse | fastly | live | Fastly | 50 | Assistant General Counsel, Commercial; Brand Marketing Manager; Corporate FP&A Manager |
| greenhouse | vercel | live | Vercel | 81 | Account Executive, Commercial; Account Executive, Majors; Account Executive, Majors (APAC) |
| greenhouse | netlify | live | Netlify | 5 | Senior Demand Generation Marketing Manager; Senior Staff Data Scientist; Senior Strategic Finance Manager (Corporate Finance) |
| greenhouse | gitlab | live | GitLab | 231 | Backend Engineer, GitLab Orbit; Backend Engineer (Go), Primitives: Workflow Engine; Backend Engineer (Python),AI Engineering: Agent Foundations |
| greenhouse | circleci | live | CircleCI | 14 | Executive Business Partner, GTM; Lead Product Designer; Senior Brand Marketing Manager |
| greenhouse | jfrog | live | JFrog | 85 | Account Executive; Assistant Controller, Revenues; Associate Account Manager, Revenue Retention |
| greenhouse | launchdarkly | live | LaunchDarkly | 36 | Chief of Staff; Corporate Account Executive - EMEA; EMEA Partner & Alliances Lead |
| greenhouse | coreweave | live | CoreWeave | 332 | Accountant, JV & VIE; Account Executive - Greenfield; Account Executive - Greenfield - Toronto |
| greenhouse | anthropic | live | Anthropic | 668 | 3P Revenue Accounting & Reporting; Account Executive, AI Native; Account Executive, Beneficial Deployments |
| greenhouse | scaleai | live | Scale AI | 160 | Account Executive, Air Force; Account Executive, Army; Account Executive, Defense Intelligence Agency (DIA) |
| greenhouse | togetherai | live | Together AI | 82 | AI Infrastructure System Engineer; AI Infrastructure Systems Engineer; AI Infrastructure Systems Engineer |
| greenhouse | inflectionai | live | Inflection AI | 4 | Principal Engineer, Agentic AI Systems; Principal Research & Engineering, Realtime Voice AI; Principal Research Engineer, Model Training & Post-Training |
| greenhouse | stabilityai | live | Stability AI | 5 | Creative Technologist, Audio; Senior Backend Engineer, Platform & API; Senior Counsel, Product & Privacy |
| greenhouse | assemblyai | live | AssemblyAI | 17 | Applied AI Engineer; Business Development Representative; Digital Native AI Account Executive |
| greenhouse | gleanwork | live | Glean | 116 | Accountant; Accounting Apprentice (4PM to 1AM IST Shift); AI Data Analyst |
| greenhouse | typeface | live | Typeface | 16 | Engagement Manager; Enterprise Account Executive; Enterprise Account Executive |
| greenhouse | brex | live | Brex | 262 | Account Executive, Small Business; Account Executive, Small Business; Accounting Partnerships Manager |
| greenhouse | mercury | live | Mercury | 67 | Account Executive - Startups; Art Director - Stories; Corporate Development Lead |
| greenhouse | affirm | live | Affirm | 225 | Accounting Manager; Affirm Bank Accounting Lead; Affirm Bank Strategic Finance Lead |
| greenhouse | chime | live | Chime Financial, Inc | 77 | AI/ML Engineer; Associate, Assurance & Testing; Director, Data Engineering |
| greenhouse | sofi | live | SoFi | 58 | AML UAT Data Monitoring Specialist; Business Operations Director, Member; Controls Testing IT Senior Analyst |
| greenhouse | robinhood | live | Robinhood | 182 | Accounts Receivable Operations Analyst; AML Investigator; Android Engineer, Government Products |
| greenhouse | coinbase | live | Coinbase | 259 | Acceleration Programs Intern; Accounting Intern; Analyst II, Treasury Operations |
| greenhouse | gemini | live | Gemini | 9 | Lead, Operations & Growth; Lead, Technical Compliance; Product Design Intern (Winter 2027) |
| greenhouse | ripple | live | Ripple | 106 | Account Executive; Account Executive, Ripple Treasury; Account Executive, Ripple Treasury (German Speaking) |
| greenhouse | fireblocks | live | Fireblocks | 36 | DevOps Team Leader; Director of Operations, Payments EMEA; Director, Security Engineering |
| greenhouse | blockchain | live | Blockchain.com | 37 | Back-End Engineer, Trading; Business Analyst; Business Lead |
| greenhouse | okx | live | OKX | 402 | Ad Creative Strategist (AIGC Creative Producer); Ad Creative Strategist (AIGC Creative Producer); Administration Expert, Global Strategic & Digitalization COE |
| greenhouse | bitgo | live | BitGo | 60 | Associate, Customer Success Manager; Associate General Counsel; Associate - Listings & Ecosystem Development |
| greenhouse | alloy | live | Alloy | 32 | Account Executive, Banking & Credit Unions; Account Executive, Enterprise; Channel Operations Manager |
| greenhouse | checkr | live | Checkr | 36 | Administrative Business Partner; AV & Event Specialist II; Commercial Account Executive |
| greenhouse | gusto | live | Gusto, Inc. | 84 | Anti Money Laundering Investigations Manager; Channel Partnerships Manager, Investor Ecosystems (VC & PE); Compensation Partner |
| greenhouse | justworks | live | Justworks | 95 | Account Executive - In-Territory  (Austin, TX); Account Executive - In-Territory (Chicago); Account Executive - In-Territory (Dallas, TX) |
| greenhouse | lattice | live | Lattice | 6 | Account Executive; Account Executive, Upmarket; Engineering Manager, Integrations |
| greenhouse | cultureamp | live | Culture Amp | 22 | Account Executive, Commercial; Account Executive, Commercial; Account Executive, Commercial |
| greenhouse | greenhouse | live | Greenhouse | 18 | Enterprise Account Manager; Enterprise Sales Development Representative; Manager, Enterprise Sales |
| greenhouse | seekout | live | SeekOut | 4 | Join Our Talent Community!; Senior Product Designer (Remote); Senior Product Marketing Manager |
| greenhouse | karat | live | Karat | 11 | Community Engineer (SWE3), Brilliant Black Minds (United States); Principal Client Advisor - FinServ (United States); Principal Client Advisor - Tech (United States) |
| greenhouse | hackerrank | live | HackerRank Careers | 31 | Account Executive - Enterprise - East; Account Executive - Enterprise - West; Account Executive - Strategic |
| greenhouse | turing | live | Turing | 31 | AI Engagement Lead; Associate Research Partner, Frontier AI; Client Director, Financial Services (BFSI) |
| greenhouse | upwork | live | Upwork | 4 | Executive Assistant to Chief Operating and Legal Officer; General Upwork Application; Lead, Lifecycle Marketing - Growth & Acquisition |
| greenhouse | lyft | live | Lyft | 147 | Accountant, Lease & Fleet; Accountant, Lease & Fleet; Account Manager, Lyft Ads |
| greenhouse | instacart | live | Instacart | 104 | Account Manager; Account Manager; Activation Sales Development Representative I |
| greenhouse | doordashusa | live | DoorDash USA | 401 | Account Executive; Account Executive, Emerging Markets; Account Executive, New Verticals |
| greenhouse | pinterest | live | Pinterest | 145 | Business Development, AI Product Partnerships; Client Account Manager II, Travel; Compliance Lead |
| greenhouse | reddit | live | Reddit | 171 | Account Executive, Mid-Market (DACH); Agency Partner Manager; Agency Partner Manager |
| greenhouse | discord | live | Discord | 32 | Account Executive, Media & Entertainment; Account Executive, Mobile Gaming & Apps; Associate Commercial Counsel |
| greenhouse | twitch | live | Twitch | 53 | Applied Scientist; Applied Scientist II, Community; Data Scientist, Discovery & Recommendations |
| greenhouse | roblox | live | Roblox | 257 | [2027] Applied Scientist - PhD Intern; [2027] Data Scientist - PhD Early Career - Safety; [2027] Data Scientist - PhD Intern |
| greenhouse | epicgames | live | Epic Games | 119 | AI Programmer Intern; Counsel (Regulatory); Counsel (Regulatory) |
| greenhouse | riotgames | live | Riot Games | 193 | 3D Character Artist (Contract); 3D Character Artist - Unpublished R&D Product; 3D Environment Artist - Unpublished R&D Product (Contract) |
| greenhouse | scopely | live | Scopely | 162 | 3D Animator - Marvel Strike Force; AI  Artist (2D Generalist ) - Bingo Bash; AI & Automation Partner, Scopely Explore |
| greenhouse | bungie | live | Bungie | 2 | Marketing Manager, Marathon (Contract); Senior Investment Designer (Rewards and Commerce) |
| greenhouse | duolingo | live | Duolingo | 58 | Ad Sales Lead, Programmatic; AI Research Engineer, New PhD Graduate; AI Research Intern (PhD) |
| greenhouse | coursera | live | Coursera | 34 | Account Development Representative; Account Director, Government; Account Director, K-12 Education |
| greenhouse | udacity | live | Udacity | 13 | AI Mentor (Independent Contractor) - Business Leader Programs; AI Technical Mentor - Independent Contractor (US Canada, Europe, MENA, India & APAC Timezones); Claude AI Engineer Technical Mentor - Independent Contractor (US Canada, Europe, MENA, India & APAC Timezones) |
| greenhouse | khanacademy | live | Khan Academy | 6 | Khan Kids: Senior Consumer Marketing Manager (12 month contract, 40 hours/week, $62/hour); Senior Efficacy Research and Psychometrics Analyst, Khan Kids (24 months fixed-term); Senior Product Manager, Khan Kids (12 month contract, 40 hours/week, $69/hour) |
| greenhouse | dropbox | live | Dropbox | 78 | APJ Communications Lead; Application Security Engineer; Application Security Engineer |
| greenhouse | asana | live | Asana | 111 | Administrative Business Partner; AI GTM Account Executive; Analytical Engineer |
| greenhouse | smartsheet | live | Smartsheet | 85 | AI ML Ops- Senior Engineer I; AI ML Ops Software Engineer (Bangalore Hybrid); Benefits and Leave Partner |
| greenhouse | airtable | live | Airtable | 9 | Account Executive, Corporate; Business Development Representative; Customer Success Manager |
| greenhouse | squarespace | live | Squarespace | 21 | Accountant; Associate Creative Director- Copy; Director, Corporate Communications |
| greenhouse | typeform | live | Typeform | 6 | AI Product Operations Lead; Senior Account Executive; Senior Account Executive |
| greenhouse | calendly | live | Calendly | 4 | Director, Customer Support; Senior Manager, Product Security; Staff Product Manager, AI Assistant |
| greenhouse | dialpad | live | Dialpad | 20 | Account Executive, Commercial; Account Executive, Commercial; Account Executive, Mid-Market |
| greenhouse | intercom | live | Fin | 127 | Account Executive, Commercial; Account Executive, Commercial; Account Executive, Commercial (Arabic) |
| greenhouse | braze | live | Braze | 389 | Account Executive, Emerging Enterprise; Account Executive, Enterprise; Account Executive, Enterprise |
| greenhouse | klaviyo | live | Klaviyo | 131 | Account Executive - Commercial; Account Executive Commercial, Italian Speaker; Account Executive, Large Enterprise |
| greenhouse | attentive | live | Attentive | 31 | Accounts Payable Manager; Analyst, GTM FP&A; Chief of Staff, CEO |
| greenhouse | yotpo | live | Yotpo | 12 | LTD Controller; Product Builder; Product Designer |
| greenhouse | salesloft | live | Salesloft | 18 | Customer Success Manager; Don’t see the perfect fit?; Enterprise Account Director |
| greenhouse | gongio | live | Gong.io | 76 | AI Enterprise Architect; Commercial Account Executive; Commercial Account Executive |
| greenhouse | showpad | live | Showpad | 26 | Accountant; Account Executive, Commercial; Account Executive Mid Market |
| greenhouse | toast | live | Toast | 293 | Albuquerque, NM Strategic Cuisines Account Executive - Spanish; Android Software Engineer; Android Software Engineer |
| greenhouse | block | live | Block | 178 | Account Executive Manager; Account Manager, SMB; Account Manager, SMB |
| greenhouse | faire | live | Faire | 73 | Account Executive; Applied AI/ML Scientist, Intern - Winter 2027; Brand Operations, Process Area Supervisor |
| greenhouse | flexport | live | Flexport | 214 | Account Executive; Account Executive; Account Executive, Enterprise |
| greenhouse | project44 | live | project44 | 13 | Enterprise Account Executive; Enterprise Account Executive; Integration Consultant |
| greenhouse | fourkites | live | FourKites | 9 | Associate Product Manager; Cloud Alliances Manager; Customer Success Manager |
| greenhouse | verkada | live | Verkada | 341 | Account Executive, Benelux; Account Executive, EMEA; Account Executive, France |
| greenhouse | andurilindustries | live | Anduril Industries | 2603 | 2026 Early Career Test & Evaluation Engineer; 2027 Brand Marketing Intern; 2027 Business Operations Engineer Intern |
| greenhouse | spacex | live | SpaceX | 3361 | Accountant; Accountant (LATAM); Accountant, SI Operations |
| greenhouse | relativity | live | Relativity Space | 412 | Additive Manufacturing Engineer II, PBF; Additive Post Processing Technician I, First Shift; Additive Post Processing Technician I, Second Shift |
| greenhouse | rocketlab | live | Rocket Lab Corporation | 544 | Accounts Payable Specialist; Additive Manufacturing Intern Summer 2027; Aerodynamics Analyst - Neutron |
| greenhouse | planetlabs | live | Planet | 111 | Account Executive, Defence & Intelligence; Account Executive, Texas; Customer Success Manager |
| greenhouse | astranis | live | Astranis | 164 | Aerospace Fabricator; AI Enablement & Learning and Development Partner; Antenna Associate (Winter 2027) |
| greenhouse | capellaspace | live | Capella Space | 8 | Senior Flight Software Engineer; Senior Harness Engineer; Senior Manager, Electrical Engineering |
| greenhouse | waymo | live | Waymo | 333 | 2027 Summer Intern, BS/MS/PhD, Software Engineer, Eval Data Infra; 2027 Summer Intern, BS/MS, Software Engineer, Multiverse; 2027 Summer Intern, BS/MS, Software Engineer, RO Performance team, Release Evaluation (Simulation) |
| greenhouse | nuro | live | Nuro | 99 | Assistant General Counsel, Employment; Autonomous Driving System Safety Lead; Autonomous Vehicle Operator |
| greenhouse | motional | live | Motional | 76 | Autonomous Vehicle Testing Operator II; AV Test Engineer; Data Annotation Manager |
| greenhouse | lucidmotors | live | Lucid Motors | 522 | Accounting Intern; ADAS/AD Simulation Engineer - Tools; Airbag Engineer II |
| greenhouse | oscar | live | Oscar Health | 181 | 1099 Bilingual NP/PA - Virtual Urgent Care; 1099 Supervising Physician - APP Supervision; Account Executive |
| greenhouse | cloverhealth | live | Clover Health | 54 | Associate; Associate Counsel, Vendor and Provider Contracting; Associate General Counsel, SEC & Corporate Governance |
| greenhouse | swordhealth | live | Sword | 18 | Alabama Remote Licensed Therapist, Headspace (1099 Contractor); California Remote Licensed Therapist, Headspace (W2 Part Time); Deal Desk & Contracts Manager |
| greenhouse | omadahealth | live | Omada Health | 29 | Associate Product Manager, Data Governance; Chief Revenue Officer; Clinical Research Scientist |
| greenhouse | modernhealth | live | Modern Health | 6 | Consultant Relations Manager; Don't see what you are looking for?; Don’t see what you’re looking for? |
| greenhouse | zocdoc | live | Zocdoc | 65 | Account Executive, Enterprise; Account Executive, Mid-Market; Analyst, Quality Assurance |
| greenhouse | doximity | live | Doximity | 13 | Client Success Manager, Enterprise; Clinical Product Manager, AI; Commercial Counsel, Advertising and Partnerships |
| greenhouse | komodohealth | live | Komodo Health | 19 | Account Executive - AVP, Sales (Emerging); Account Executive - AVP, Sales (Tech Partnerships); Business Operations Manager, Revenue |
| greenhouse | flatironhealth | live | Flatiron Health | 25 | Associate, Abstraction Training - Instructional Designer; Associate, Life Sciences Partnerships; Associate Research Scientist, Statistical Programming (Contractor) |
| greenhouse | ginkgobioworks | live | Ginkgo Bioworks Inc. | 16 | Associate Director, Commercial Growth, Reagents; Automation Scientist Graduate Intern, RAC Operations; Automation Scientist Intern, RAC Operations |
| greenhouse | offerup | live | OfferUp | 6 | Backend Software Development Engineer II (Remote @ Colombia); Engineering Manager, Quality (Hybrid @ Bellevue or Remote @ Florida); Manager, IT and Internal Tools (Hybrid @Bellevue) |
| greenhouse | stockx | live | StockX | 19 | Asset Protection Associate; Director, AI/ML Engineering; Don’t See the Right Role? Join Our Talent Community! |
| greenhouse | glossier | live | Glossier | 14 | Creative Director; Director of Co-Manufacturing & Procurement; Director, Product Development |
| greenhouse | sweetgreen | live | sweetgreen | 65 | Assistant Coach; Assistant Coach; Assistant General Manager |
| greenhouse | peloton | live | Peloton | 48 | Associate Creative Director, Design; Associate Production Director; Category Manager |
| greenhouse | oura | live | ŌURA | 98 | AI Productivity Senior Data Analyst; AI Security Engineer, Detection and Response; Compliance Engineer |
| greenhouse | calm | live | Calm.com | 1 | Senior Product Designer |
| greenhouse | betterment | live | Betterment | 20 | Business Development Representative; Capital Markets Associate; Compliance Associate |
| greenhouse | carta | live | Carta | 81 | Account Executive, Emerging; Account Executive, Legal Services; Account Executive, Legal Services |
| greenhouse | tripactions | live | Navan | 233 | Account Executive  - Dutch speaking; Account Executive, Netherlands; Account Executive, UK&I |
| greenhouse | billcom | live | BILL | 42 | Business Continuity, Incident Management & Internal Audit Manager; Business Development Representative; Credit Risk Strategy Data Scientist |
| greenhouse | zuora | live | Zuora | 41 | AI Product Manager, Enterprise AI; Billing Implementation Consultant; Customer Solution Engineer (Costa Rica) |
| greenhouse | adyen | live | Adyen | 247 | Account Manager; Account Manager; Account Manager |
| greenhouse | payoneer | live | Payoneer | 102 | AI-Native Pod Leader — Payoneer R&D; AI Platform Engineer, VibeOps; AML Manager |
| greenhouse | sigmacomputing | live | Sigma Computing | 82 | AI/ML PhD Intern (Summer 2027); AI/ML PhD Intern (Summer 2027); AVP, Commercial and Scale Customer Success |
| greenhouse | monzo | live | Monzo | 66 | Anaplan Support Analyst; Android Engineer; Backend Engineer III |
| greenhouse | n26 | live | N26 | 27 | AFC Operations Team Lead (Italian Speaker); AFC Senior Associate / SAR Delegate; Business Audit Manager |
| greenhouse | sumup | live | SumUp | 356 | Account Executive; Account Manager (HVM) - English; Account Manager (HVM) - French |
| greenhouse | gocardless | live | GoCardless | 21 | Analytics Engineer; Analytics Engineer; Assistant Management Accountant |
| greenhouse | tide | live | Careers at Tide | 96 | Account Executive; AML & Prohibited Activities (Investigations) Analyst (6 months contract); Analyst, Enforcement and Reporting (Fraud Reporting) - 6 month contract |
| greenhouse | celonis | live | Celonis | 234 | Account Executive - Cross Industries; Account Executive - Cross Industries; Account Executive - Energy |
| greenhouse | contentful | live | Contentful | 48 | Customer Success Manager; Customer Success Manager; Customer Success Manager, LATAM |
| greenhouse | hellofresh | live | HelloFresh | 356 | Accounts Payable Specialist; AI Video Creative (All Genders); AM II, Production |
| greenhouse | agoda | live | Agoda | 329 | 2026 Support Associate - Korean&English(Seoul); Account Executive-Seoul; Account Executive (Tokyo) - New Partner Acquisition |
| greenhouse | samsungsemiconductor | live | Samsung Semiconductor | 76 | Account Manager, Memory Sales; Associate Manager, Public Relations; Compensation Partner |
| greenhouse | purestorage | live | Everpure | 437 | パートナーセールスマネージャー; Account Executive, AI/HPC, Neo / Sovereign Cloud (EMEA); Account Executive, Air Force |
| greenhouse | a16z | live | a16z | 21 | Business Development Partner, GTM Technology Network, Japan; Contractor, Administrative Assistant; Contractor, Workplace Experience Coordinator, New York City |
| greenhouse | mozilla | live | Mozilla | 166 | AI Policy Manager; Certificate Authority Program Steward; Certificate Authority Program Steward |
| greenhouse | wikimedia | live | Wikimedia Foundation | 15 | Communications Lead, Wikimedia Enterprise (Contract); Group Product Manager, Data Platforms; Legal Fellow (Summer 2027) |
| greenhouse | canonical | live | Canonical | 318 | Accountant; Accounts Payable Clerk; Accounts Receivable Clerk |
| greenhouse | tailscale | live | Tailscale | 90 | ABM Campaign Manager; ABM Campaign Manager; ABM Campaign Manager |
| greenhouse | planetscale | live | PlanetScale | 6 | Compliance Program Manager; Customer Support Engineer; Senior Product and Commercial Counsel |
| greenhouse | neo4j | live | Neo4j | 63 | Cloud Operations Engineer; Consulting Engineer; Corporate Account Executive |
| greenhouse | inmobi | live | InMobi | 64 | Account Manager - Microsoft Ads - Cairo - Egypt; Account Manager - Performance Marketing - Search Ads; AI Engineer |
| greenhouse | glance | live | Glance | 21 | Applied Scientist III - Recommendation Systems; Applied Scientist II - Recommendation; Growth Lead (User Acquisition/ Performance / CRM) – Tokyo, Japan |
| greenhouse | pubmatic | live | PubMatic | 84 | Account Executive, Advertiser Solutions - Agencies (Dentsu); Account Executive, Advertiser Solutions (Independent Agencies); Account Executive, Advertiser Solutions (Independent Agencies) |
| greenhouse | yext | live | Yext | 28 | AI Transformation Engineer; Associate Demo Engineer; Director, Enterprise Sales |
| greenhouse | appian | live | Appian Corporation | 155 | Account Executive; Account Executive; Account Executive |
| greenhouse | towerresearchcapital | live | Tower Research Capital | 90 | Agentic System Developer; AI Enablement Lead; Analyst, Business Management |
| greenhouse | janestreet | live | Jane Street | 223 | Accounting Coordinator; AML Onboarding Analyst; Architect |
| greenhouse | imc | live | IMC | 142 | 2027 ANZ Chess Academy Interest Form; 2027 EU Campus Programme Talent Community; 2027 EU Chess Academy Interest Form |
| greenhouse | coupang | live | Coupang | 665 | [쿠팡] 임원 비서 - 쿠팡플레이; [쿠팡] 이츠 영업 팀장; [쿠팡] 광고 영업 팀장 (중소형 광고주) |
| greenhouse | 6sense | live | 6sense | 38 | Advertising Account Executive; Agency Partnerships Director; Business Development Representative |
| greenhouse | moloco | live | Moloco | 52 | Data Scientist II, Product - Moloco Commerce Media; Director, FP&A; Director, Global Equity Operations |
| greenhouse | taboola | live | Taboola | 30 | Account Manager, Mobile Carriers & OEMs; Accounts Payable Specialist; Advertising Account Manager |
| greenhouse | similarweb | live | Similarweb | 51 | Account Executive, Mid-Market & Enterprise; Account Executive, Mid-Market & Enterprise (ANZ); Account Executive, SMB |
| greenhouse | xendit | live | Xendit | 19 | Customer Success Manager (Greater China); Customer Success Manager (ID/MY); Customer Success Manager (TH) |
| greenhouse | mattermost | live | Mattermost | 11 | Account Manager - Federal; Forward Deployed Engineer; GRC Manager |
| greenhouse | netradyne | live | Netradyne | 36 | Account Executive, Mid-Market; Assistant Manager – Financial Reporting, Inventory and Intercompany Accounting; Associate Director of Business Process & Operations |
| greenhouse | anaplan | live | Anaplan | 129 | Account Executive, New Business; Account Executive, Sweden; Anaplan Solution Architect |
| greenhouse | pendo | live | Pendo | 19 | Account Director Commercial Sales (Mid-Market); Associate Security Engineer; Creative Director, Narrative |
| greenhouse | applovin | live | AppLovin | 39 | Account Executive - New Business; Agency Development Lead - Independent Agencies; Agency Development Lead - Independent Agencies |
| greenhouse | zenoti | live | Zenoti | 51 | Account Manager - Expansion Sales(B2B SaaS, Chicago); Account Manager - Expansion Sales(B2B SaaS, Dallas); Customer Training Specialist (French Speaking) |
| greenhouse | bloomreach | live | Bloomreach | 55 | Academy Content Consultant; Customer Success Manager; Deliverability Procurement Manager |
| greenhouse | highradius | live | HighRadius | 66 | Account Executive - Enterprise Net-New; Account Manager; Account Manager - Mid-Market Expansion |
| greenhouse | sigmoid | live | Sigmoid | 44 | Accounts Director; Associate Director - Delivery; Associate Director - SCM |
| greenhouse | squarepointcapital | live | Squarepoint Capital | 87 | Assistant Controller — CLO Products; Assistant Controller - Management Company; Campus Recruitment Specialist |
| greenhouse | worldquant | live | WorldQuant | 81 | AI Scientist; AI Software Developer; AI Software Developer |
| greenhouse | point72 | live | Point72 | 206 | 2026 Boston Career Forum - 2029 Graduate Opportunities; 2027 Asia Economist (NUS Event); 2027 Asia Summer Internship - Investment Services |
| greenhouse | gelbergroup | live | Gelber Group | 15 | Associate Software Engineer / Software Engineer - Trading Applications Team; Associate Software Engineer / Software Engineer - Trading Integrations Team; Discretionary Trading Internship - Summer 2027 |
| greenhouse | akunacapital | live | Akuna Capital | 29 | Akuna Capital's Talent Community; Assistant Controller; D1 Quantitative Researcher |
| greenhouse | drweng | live | DRW | 148 | AI Enablement Engineer; AI Enablement Engineer; AI Inference Platform Engineer |
| greenhouse | jumptrading | live | Jump Trading | 80 | Campus AI/ML Researcher (Intern); Campus AI Research Engineer – Deep Learning (Full-Time); Campus AI Research Engineer - Deep Learning (Intern) |
| greenhouse | flowtraders | live | Flow Traders | 45 | AI Engineering Manager; Business Analyst; Core Data Engineer |
| greenhouse | mangroup | live | Man Group | 63 | Allocations, Reconciliations and Calculations Associate; Analyst, Corporate Actions; Analyst, Fund Regulatory Reporting |
| lever | palantir | live | Palantir | 302 | Administrative: Administrative Business Partner; Administrative: Administrative Business Partner; Business Development: American Tech Fellowship |
| lever | meesho | live | Meesho | 60 | Financial Services: AM/ Manager - Risk & Decision Science; Financial Services: AM/M - Risk Analytics - User Lending; Business Finance: Assistant Manager - Business Finance / CA pass -out 2026 |
| lever | cred | live | Cred | 11 | collections: area collections manager chennai- flows; collections: area collections manager hyderabad -flows; collections: area collections manager, pune (recoveries) |
| lever | paytm | live | Paytm | 184 | Paytm Ads: Account Manager -Manager/ Senior Manager - Paytm Ads; Paytm Ads: Ad Sales (KAM) -Manager/ Senior Manager - Paytm Ads - Bangalore; Paytm Ads: Ad Sales (KAM) -Manager/ Senior Manager - Paytm Ads - Noida |
| lever | zeta | live | Zeta | 37 | Cloud & Product Security: Analyst II - SIEM/SecOps; Legal: Associate Director - Legal; Cloud & Product Security: DevSecOps Engineer II |
| lever | mindtickle | live | Mindtickle | 17 | Product Operations: AI Product Engineer; Support: Customer Success Engineer - II; Product Management: Group Product Manager (Manager Effectiveness) |
| lever | fampay | live | Fampay | 10 | Product: Data Analyst; Data: Data Engineer (SDE 2); People: People and Culture Manager |
| lever | hevodata | live | Hevodata | 42 | Account Executive  - Mid Market: Account Executive; Sales Management: Associate Account Executive (SMB - US); TAM: Associate Director - Technical Account Management |
| lever | pocketfm | live | Pocketfm | 14 | Overall: Audio Engineer; Overall: Content Lead; Overall: Director - Analytics |
| lever | spotify | live | Spotify | 110 | Students: 2027 Summer Internship, Research Scientist - PhD, Content Platform (London); Students: 2027 Summer Internship, Research Scientist - PhD, Content Platform (New York City); Students: 2027 Summer Internship, Research Scientist - PhD, Personalization (London) |
| lever | binance | live | Binance | 4 | Compliance: Business Compliance Manager - Payments; Compliance: Law Enforcement Specialist – UAE; Compliance: MLRO - Pakistan |
| lever | ro | live | Ro | 56 | Data: Analytics Engineer, Conversational Analytics; Growth: Associate Manager, Offline Marketing; Pharmacy: Compounding Pharmacist -  Romeoville, IL |
| lever | outreach | live | Outreach | 18 | Accounting: Accounting Manager (Shift Hours); Accounting: AR Specialist (Shift Hours); Accounting: Billing Supervisor (Shift Hours) |
| lever | veeva | live | Veeva | 884 | Digital Events: Account Director; Quality - NA: Account Manager - LearnGxP; Quality - NA: Account Manager - LearnGxP |
| lever | matchgroup | live | Matchgroup | 74 | Engineering: Android Engineer III; Engineering: Android Engineer Intern; Marketing: Associate Social Media Manager |
| lever | gohighlevel | live | Gohighlevel | 92 | Affiliates: Affiliate Manager; Customer Support: Customer Support Representative I; Acquisition - Demo: Demo Specialist I |
| lever | swile | live | Swile | 23 | Legal-Corporate-Mngt: Advogado Senior - Foco em contratos; Compliance: AML Compliance Senior Officer; Legal-Corporate-Mngt: Analista Pleno de Riscos e Controles Internos |
| lever | voltus | live | Voltus | 12 | Partnerships: Battery Sales Director; Marketing: Director of Product Marketing; Energy Markets: Energy Markets Analyst |
| lever | wealthfront | live | Wealthfront | 17 | Compliance: Anti-Money Laundering Monitoring Analyst; Engineering - Backend: Backend Engineer; Product Support: Client Services Representative |
| lever | sysdig | live | Sysdig | 38 | INFRASTRUCTURE: Director of Infrastructure; BUSINESS OPERATIONS: Director, Sales Operations; CISO Security & Compliance: Director, Security Research |
| lever | metabase | live | Metabase | 21 | Engineering: Analytics Engineer; Operations: Business Operations Manager (Finance & Analytics); Engineering: CI Engineer |
| lever | cyderes | live | Cyderes | 12 | 305 - Identity Services: Consultant I, CyberArk; 305 - Identity Services: Manager, SailPoint; 115 - Managed Platforms: Operations Engineer, Google SecOps |
| lever | nium | live | Nium | 39 | Business Development: Analyst - Sales Operation; Business Development: Associate - Business Development & GTM; Business Development: Associate - Business Development & GTM |
| lever | toptal | live | Toptal | 24 | SLT: Chief Technology Officer; SLT: Chief Technology Officer - US-Based; SMB Sales: Client Advisor |
| lever | xsolla | live | Xsolla | 185 | Integrations / Customer-Facing Developers: (Senior) Android Developer; Integrations / Customer-Facing Developers: (Senior)Backend Engineer (Golang); Xsolla Ads: Account Executive - Gaming/AdTech Sales |
| lever | zoox | live | Zoox | 247 | Safety Policy and Strategy: AI Engineering Intern, Operational Safety [Summer 2027]; Software Systems: Automation Engineer - Compute Software Performance; Body, Closures and Chassis: Body Structures Engineer |
| lever | acceldata | live | Acceldata | 42 | Finance: Accountant / Senior Accountant - US Accounting; Enterprise Sales: Enterprise Account Executive - Central; Enterprise Sales: Enterprise Account Executive - NY Metro |
| ashby | Ashby | live | Ashby | 72 | Engineering Manager - EU; Mid Market Account Executive - EMEA (French Speaking); Senior Product Designer |
| ashby | openai | live | openai | 884 | Technical Program Manager, Compute Infrastructure; Research Engineer; Researcher, Safety Training |
| ashby | notion | live | notion | 177 | Head of Global Security Assurance; Software Engineer, AI Connections (Developer Platform); Business Development Representative, New York |
| ashby | linear | live | linear | 30 | Senior / Staff Fullstack Engineer; Senior / Staff Fullstack Engineer; Senior / Staff Product Engineer |
| ashby | ramp | live | ramp | 185 | Software Engineer, Security, Cloud; Software Engineer, Android; Account Executive / Strategic |
| ashby | vanta | live | vanta | 56 | Account Executive, Early Stage - UK&I; Senior Software Engineer, Frameworks Experience; Senior Software Engineer, Identity |
| ashby | posthog | live | posthog | 10 | Technical Support Engineer; Technical Customer Success Manager - EMEA; Talent Partner - North America |
| ashby | supabase | live | supabase | 83 | Head of Ecosystem; Senior Accountant; AI Platform Engineer |
| ashby | replit | live | replit | 38 | Senior Software Engineer, Compute Platform; Engineering Manager, Mobile; Senior/Product Marketing Manager |
| ashby | perplexity | live | perplexity | 143 | Product Marketing Manager, Partnerships; Engineering Manager (Security); Member of Technical Staff (Software Engineer, Monetization) |
| ashby | cohere | live | cohere | 113 | Member of Technical Staff, Modeling; Member of Technical Staff, Multimodal AI; Data Annotation Specialist - German Writer/Translator |
| ashby | elevenlabs | live | elevenlabs | 95 | Full-Stack Engineer (Backend Leaning); Forward Deployed Engineer - Software Engineer - USA; Full-Stack Engineer |
| ashby | harvey | live | harvey | 367 | Customer Success Manager, Mid Market, EMEA; Enterprise Customer Success Manager; Legal Product Architect |
| ashby | decagon | live | decagon | 90 | Enterprise Account Executive; Director of Sales, Enterprise; Senior Research Engineer |
| ashby | sierra | live | sierra | 203 | Enterprise Sales Engineer; High Growth Enterprise Account Executive; Enterprise Sales Director - Majors |
| ashby | langchain | live | langchain | 103 | Web Lead; Enterprise Account Executive (San Francisco Bay Area); Senior Frontend Engineer, AI Observability & Evals Platform |
| ashby | llamaindex | live | llamaindex | 5 | Don’t See Your Role?; Member of Technical Staff, Applied Research; Business Development Representative (BDR) |
| ashby | modal | live | modal | 54 | Member of Technical Staff - Systems; Forward Deployed Engineer - ML; Business Operations Manager |
| ashby | baseten | live | baseten | 113 | Software Engineer - Dedicated Inference; Account Executive - AI Native; Forward Deployed Engineer |
| ashby | pinecone | live | pinecone | 9 | Senior/Staff Software Engineer, Database Team; Staff Developer Advocate; Senior/Staff Software Engineer, Search & Retrieval Infrastructure |
| ashby | weaviate | live | weaviate | 2 | Technical Sales Specialist - TSS (US - West); Enterprise Sales Engineer |
| ashby | neon | live | neon | 1 | Forward Deployed Engineer |
| ashby | railway | live | railway | 7 | Senior Full-Stack Engineer - Product; Infrastructure Engineer; Infra Engineer - Datacenters |
| ashby | render | live | render | 39 | Software Engineer, Product (all levels); Software Engineer, Security (all levels); Software Engineer, Expansion (all levels) |
| ashby | resend | live | resend | 8 | Security Engineer, Platform; Security Engineer, Platform; Backend Engineer |
| ashby | clerk | live | clerk | 2 | Web Designer; Product Designer |
| ashby | workos | live | workos | 26 | Infrastructure Engineer - SRE; Engineering Leadership; Product Engineer - Enterprise |
| ashby | infisical | live | infisical | 12 | Enterprise Account Executive; Commercial Account Executive; Solutions Engineer |
| ashby | doppler | live | doppler | 5 | General Application; Sr. Growth Product Manager; Sr. Account Manager - Renewals/Expansion |
| ashby | zapier | live | zapier | 6 | Sales Assist Representative; Account Executive, Mid Market; Sr. Technical Account Manager |
| ashby | n8n | live | n8n | 87 | Senior Solutions Engineer (Remote Europe); Sr Security Engineer / Remote / Europe; Leadership roles (Talent Pool) |
| ashby | airbyte | live | airbyte | 11 | Senior Backend Engineer, Agent Infrastructure; Senior Software Engineer, Platform Fullstack; Senior Site Reliability Engineer |
| ashby | hightouch | live | hightouch | 1 | Backend Engineer, Platform |
| ashby | mintlify | live | mintlify | 4 | Customer Success Manager; Account Manager; Senior Forward Deployed Engineer |
| ashby | speakeasy | live | speakeasy | 5 | Forward Deployed Engineer; Account Executive; Product Engineer (Security) - AI Control Plane |
| ashby | gitbook | live | gitbook | 3 | Global Field Marketing Manager; Technical Support Specialist; Enterprise Account Executive |
| ashby | sentry | live | sentry | 39 | Staff Software Engineer, AI Platform; Senior Software Engineer, AI Platform; Staff Developer Experience Engineer |
| ashby | quo | live | quo | 18 | Senior Product Designer, Mobile; Staff Backend Engineer, AI Agent Platform; Technical Support Representative |
| ashby | plain | live | plain | 4 | Senior Product Engineer; Senior Product Engineer (AI); Product Engineer (Full Stack) |
| ashby | attio | live | attio | 23 | Senior Product Engineer [Backend]; Senior Product Engineer [Backend]; Solutions Engineer [Pre and Post-Sales] - Mid-Market |
| ashby | apollo | live | apollo | 36 | GTM Solutions Consultant II (Presales); GTM Senior Solutions Consultant (Presales); Senior Software Engineer, Builder Studio |
| ashby | unify | live | unify | 13 | Applied AI Engineer; BDR Manager; Senior Product Engineer, Product |
| ashby | artisan | live | artisan | 4 | Forward Deployed GTM Architect; Founding Growth Marketer; Builder |
| ashby | nooks | live | nooks | 66 | Senior Technical Recruiter; Account Executive, Enterprise; Senior Sales Development Representative, Enterprise (Hybrid) |
| ashby | orum | live | orum | 3 | Senior Software Engineer - Product Platform Team; Senior Software Engineer - Coaching + Analytics Team; Staff Applied AI Engineer |
| ashby | mercor | live | mercor | 102 | Strategic Project Lead; Strategic Projects Lead, Deeptune; Administrative Generalist |
| ashby | braintrust | live | braintrust | 37 | Commercial Account Executive (West Region); Software Engineer, Systems; Software Engineer, Product |
| ashby | oyster | live | oyster | 12 | Oyster Talent Community Sign Up; Customer Success Manager (Americas); Business Development Representative (Americas) |
| ashby | plane | live | plane | 35 | Senior Designer (Brand and Marketing); Software Engineer, Backend (Node.js); Account Executive, Enterprise |
| ashby | column | live | column | 23 | I don't fit into any of these roles!; Software Engineer; Growth |
| ashby | unit | live | unit | 1 | Senior Backend Engineer |
| ashby | moderntreasury | live | moderntreasury | 5 | Software Engineer; Account Executive; Product Manager, Payments |
| ashby | finch | live | finch | 4 | Product Designer; Product Engineer; Senior Animator |
| ashby | merge | live | merge | 19 | Technical Program Manager; Senior Software Engineer; Software Engineer |
| ashby | vesta | live | vesta | 11 | Product Manager; Software Engineer - Backend; Software Engineer - Fullstack |
| ashby | writer | live | writer | 47 | Sales development representative (UK); Software engineer, agents (UK); Staff security engineer, application security |
| ashby | notable | live | notable | 9 | Staff Fullstack Software Engineer; Senior Software Engineer; Staff Software Engineer - Cloud Infrastructure and Applications |
| ashby | abridge | live | abridge | 35 | Member of Technical Staff, Machine Learning; Member of Data Science Staff; Member of Technical Staff, Machine Learning Platform |
| ashby | ambiencehealthcare | live | ambiencehealthcare | 18 | Staff Software Engineer, Product; Senior Software Engineer, Product; Strategic Growth Executive |
| ashby | nabla | live | nabla | 9 | Enterprise Sales Director; Partnership Director; Growth Marketing Director |
| ashby | lovable | live | lovable | 75 | Data Platform Engineer; Research Engineering Lead; Brand Designer, Web |
| ashby | poolside | live | poolside | 4 | Member of Engineering (Infrastructure); Member of Engineering (Inference Infrastructure); Workplace & People Experience Manager |
| ashby | magic | live | magic | 9 | Forward Deployed Strategist; Senior Software Engineer, Full Stack; Senior Software Engineer, Infra |
| ashby | cognition | live | cognition | 127 | Technical Recruiter - Japan; General Application - Cognition; Talent Operations Coordinator - APJ |
| ashby | factory | live | factory | 71 | Software Engineer, AI; Software Engineer, Fullstack; Solutions Engineer, Enterprise, West |
| ashby | runway | live | runway | 3 | ⚙️ Senior/Staff Platform Engineer; ⚙️ Senior/Staff Product Engineer; ⚙️ Engineering Manager |
| ashby | suno | live | suno | 49 | Senior / Staff Software Engineer, Frontend; Staff / Senior Software Engineer, Platform Teams; Staff / Senior Software Engineer, Product Teams |
| ashby | pika | live | pika | 17 | Product Designer (AI Native); Research Scientist, Post-Training — Video Generation; ML Engineer, Inference & Optimization |
| ashby | ideogram | live | ideogram | 2 | Design Engineer, Brand & Marketing; Business Development Representative |
| ashby | krea | live | krea | 14 | Machine Learning Engineer; ML Engineer - Personalization & Recommendation Systems; Influencer Marketing Lead |
| ashby | synthesia | live | synthesia | 21 | Staff SecOps Security Engineer; Enterprise Account Executive; Enterprise Account Executive DACH |
| ashby | snowflake | live | snowflake | 398 | Staff Software Engineer - Compiler & Spark Runtime; Software Engineer - Database Engineering; Software Engineer - Backend |
| ashby | docker | live | docker | 45 | Director, Partner Solution Engineer; Senior Software Engineer, Tooling (West Coast Preferred); Staff Backend Engineer, Hub (East Coast) |
| ashby | temporal | live | temporal | 96 | Technical Executive Communications, Senior Manager; Staff Product Manager, Self-Hosted and Connected Temporal; Staff Solutions Architect, Banking |
| ashby | inngest | live | inngest | 3 | Developer Success Engineer; Systems Engineer - Distributed Systems (Golang); Product Engineer |
| ashby | triggerdev | live | triggerdev | 5 | Senior Backend Engineer (Europe); DevRel (SF Events); Design Engineer |
| ashby | materialize | live | materialize | 5 | Senior / Staff Software Engineer (Database); Product Manager, Developer Experience; Forward Deployed Engineer |
| ashby | motherduck | live | motherduck | 5 | Business Development Representative; Software Engineer - Database; Product Marketing Manager |
| ashby | clickhouse | live | clickhouse | 215 | Langfuse - Senior Product Designer; Training Operations Specialist - EMEA; Senior Software Engineer - Integrations - AI/ML |
| ashby | watershed | live | watershed | 44 | Account executive enterprise, central europe; Staff software engineer, AI product; Sustainability data advisor |
| ashby | crusoe | live | crusoe | 296 | Staff Product Security Engineer; Wiring Technician; Assembly Technician |
| ashby | lambda | live | lambda | 106 | Senior HPC Platform Hardware Engineer; Senior Software Engineer - Fleet Engineering; Senior Network Engineer |
| ashby | fireworks | live | fireworks | 104 | Senior Manager, Customer Marketing; Member of Technical Staff, Nexus; GRC Specialist |
| ashby | cerebras | live | cerebras | 111 | Software Supply Chain Security Engineer; Senior Staff Security Engineer, Distributed Systems; Head of Technical Product Marketing |
| ashby | etched | live | etched | 119 | Design Verification Engineer - Internal IP; Infrastructure Software Engineer; Technical Recruiter (Inference) |
| ashby | quora | live | quora | 8 | Detection & CorpSec Engineer (Remote); Senior Software Engineer - Infrastructure Security (Remote); Senior Machine Learning Engineer, Ads - Quora (Remote) |
| ashby | substack | live | substack | 21 | Product Analyst; Full Stack Software Engineer - Payments; Full Stack Software Engineer - Sponsorships |
| ashby | patreon | live | patreon | 18 | Porto Site Lead; Staff Software Engineer, Data Infrastructure; Staff Software Engineer, Backend Platform |
| ashby | kit | live | kit | 9 | Video Editor - Contractor; Senior Product Marketing Manager - Scaling Creators; Senior Product Marketing Manager - Upmarket |
| ashby | circle | live | circle | 3 | Creative Director; Director of Strategic Partnerships; Lead Engineer, Member Growth |
| ashby | sarvam | live | sarvam | 47 | Engagement Manager, Chanakya; Backend Engineer - API Team; Data Scientist - Evaluations, Chanakya |
| ashby | composio | live | composio | 31 | Deployed Systems Engineer; Member of Technical Staff - Enterprise Platform; Member of Technical Staff - Platform Eng |
| ashby | spotdraft | live | spotdraft | 12 | Software Development Engineer III / Backend; Account Executive- US; Product Manager |
| ashby | smallest | live | smallest | 2 | Manager - Finance and Accounts; Software Engineer - Systems and Reliablity |
| ashby | gigaml | live | gigaml | 32 | Social Content Manager; Software Engineer I / II; Member of Design Staff |
| ashby | ema | live | ema | 39 | Solutions Architect; Devops Engineer; Software Engineer, Machine Learning |
| ashby | atlan | live | atlan | 9 | AI Native Builder/Architect; Enterprise Account Executive - SF/Bay Area; Senior Sales Engineer |
| ashby | tekion | live | tekion | 82 | Manager, Engineering - BE; Manager / Sr. Manager AI; Associate Principal Graphic Designer |
| ashby | signoz | live | signoz | 15 | ex-Founders; Staff Software Engineer - Frontend; AI GTM Engineer |
| ashby | interface | live | interface | 3 | Sales Development Representative; Founding Engineer; Forward Deployed Engineer |
