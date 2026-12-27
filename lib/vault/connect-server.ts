/**
 * Server-only reads behind the connections on My preparation. Every read is the signed-in
 * person's own rows or public guide and question facts. Nothing is written and no AI is called.
 */
import { listApplicationsForUser } from "@/lib/applications-server";
import type { Application } from "@/lib/applications";
import { loadUserProfile } from "@/lib/load-profile";
import { indiaToday } from "@/lib/prep-pack/countdown";
import { loadApplicationSubject } from "@/lib/prep-pack/countdown-server";
import { listPublishedGuidesForPrep } from "@/lib/prep-pack/server";
import { toBankQuestions } from "@/lib/questions/match/match";
import { openQuestion } from "@/lib/questions/open-source/data";
import { loadQuestionBank } from "@/lib/questions/server";
import { logRouteError } from "@/lib/security/log";

import {
  buildJobPrep,
  pickJobs,
  resumeTopics,
  type JobPrepBank,
  type JobPrepView,
  type Resume,
  type ResumeTopic,
} from "./connect";

export type Connections = {
  applications: Application[];
  resume: Resume;
  bank: JobPrepBank;
  topics: ResumeTopic[];
};

async function orElse<T>(scope: string, work: Promise<T>, fallback: T): Promise<T> {
  try {
    return await work;
  } catch (error) {
    logRouteError(scope, error);
    return fallback;
  }
}

/** `userId` must be the signed-in user. A read that fails only drops its own suggestions. */
export async function loadConnections(userId: string): Promise<Connections> {
  const [applications, profile, bank] = await Promise.all([
    orElse("vault/connect-applications", listApplicationsForUser(), []),
    orElse("vault/connect-profile", loadUserProfile(userId), null),
    orElse("vault/connect-bank", loadQuestionBank(), null),
  ]);
  const resume = { skills: profile?.skills ?? [], text: profile?.resume_raw_text ?? null };
  const questions = bank?.questions ?? [];
  const matchable = toBankQuestions(questions, openQuestion);
  return {
    applications,
    resume,
    bank: { companies: bank?.companies ?? [], questions, matchable },
    topics: resumeTopics(resume, matchable),
  };
}

export async function loadJobPreps(userId: string, from: Connections): Promise<JobPrepView[]> {
  const picked = pickJobs(from.applications, indiaToday());
  if (picked.length === 0) return [];
  const guides = await orElse("vault/connect-guides", listPublishedGuidesForPrep(), []);
  const jobs = await Promise.all(
    picked.map(async ({ application, why }) => {
      const subject = await orElse("vault/connect-job", loadApplicationSubject(userId, application.id), null);
      if (!subject) return null;
      return buildJobPrep({ application, why, target: subject.target, guides, bank: from.bank, resume: from.resume });
    }),
  );
  return jobs.filter((job): job is JobPrepView => job !== null);
}
