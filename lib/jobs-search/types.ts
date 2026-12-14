/** Shapes shared by the search code and the jobs page. Safe to import from the browser. */
import type { JobType, Level, WorkMode } from "./filters";

export type JobSalary = { min: number; max: number; currency: string; period: "year" | "hour" };

export type JobItem = {
  id: string;
  title: string;
  company: string;
  companyKey: string;
  location: string;
  city: string | null;
  countries: string[];
  workMode: WorkMode | null;
  jobType: JobType | null;
  level: Level | null;
  /** The fewest years of experience the posting asks for. */
  years: number | null;
  salary: JobSalary | null;
  visa: boolean;
  direct: boolean;
  applyUrl: string;
  postedAt: string | null;
  source: string;
  /** Null when the list left it out; the job pane then asks for it. */
  description: string | null;
  companyDomain: string | null;
  logoUrl: string | null;
  /** What Wikidata says the company does; absent when unmatched. */
  companyIndustries?: string[];
  /** Null when the viewer has no skills on file. */
  matchPercent: number | null;
  matchedSkills: string[];
  missingSkills: string[];
};

export type CompanyFacet = { key: string; name: string; count: number; domain: string | null; logo_url: string | null };

export type JobFacets = {
  work_mode: Record<string, number>;
  job_type: Record<string, number>;
  experience: Record<string, number>;
  /** Absent until the years migration has run. */
  years?: Record<string, number>;
  /** Absent until the company profiles migration has run. */
  industry?: Record<string, number>;
  country: Record<string, number>;
  currency: Record<string, number>;
  posted: Record<"1" | "7" | "30", number>;
  pay_stated: number;
  direct: number;
  visa: number;
  company: CompanyFacet[];
};

export type SearchResult =
  | { ok: true; jobs: JobItem[]; total: number; facets: JobFacets; page: number; pageSize: number }
  | { ok: false; reason: "not_ready" | "failed" };

export type CompanyProfile = {
  wikidataId: string;
  /** The website domain the company was matched on. */
  website: string | null;
  founded: number | null;
  headquarters: string | null;
  employees: number | null;
  employeesYear: number | null;
  industries: string[];
};

export type CompanyInfo = {
  profile: CompanyProfile | null;
  roles: { id: string; title: string; location: string; postedAt: string | null }[];
  /** Open roles besides the one being read. */
  openRoles: number;
};
