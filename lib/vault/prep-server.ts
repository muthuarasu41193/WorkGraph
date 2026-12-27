/**
 * Server-only wiring for My preparation. Rows are written with the service role after the
 * access check, and every query is filtered by the session's user id.
 * Missing table (SQL not run yet) reads as "feature off".
 */
import { cache } from "react";
import { cookies } from "next/headers";

import { isMissingRelationError } from "@/lib/db/missing-relation";
import { viewQuestion } from "@/lib/questions/access";
import { openQuestion } from "@/lib/questions/open-source/data";
import { isFreeToRead } from "@/lib/questions/open-source/sources";
import { loadQuestionBank, supabaseQuestionAccessDb } from "@/lib/questions/server";
import { hasVaultEntitlement } from "@/lib/security/vault-entitlement";
import { logRouteError } from "@/lib/security/log";
import { createServerSupabaseClient } from "@/lib/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import type { VaultExperience } from "@/lib/vault";
import { getExperienceById, getVaultPurchase } from "@/lib/vault-server";

import { buyerKeepsAccess } from "./listing";
import {
  buildPreparation,
  canOpenPrepTarget,
  prepKey,
  type Preparation,
  type PrepCatalogEntry,
  type PrepChanges,
  type PrepItem,
  type PrepState,
  type PrepStore,
  type PrepTarget,
} from "./prep";
import { QUESTION_CATEGORY_LABELS, type VaultQuestion } from "./rounds";

const TABLE = "vault_prep_items";
const COLUMNS = "kind,experience_id,question_id,bookmarked,status,note,last_seen_at,updated_at";
const MAX_ITEMS = 1000;

let tableSeen = false;

/** The feature shows only once its SQL has been run. */
export const prepAvailable = cache(async (): Promise<boolean> => {
  if (tableSeen) return true;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.from(TABLE).select("id").limit(1);
  if (error) {
    if (!isMissingRelationError(error)) logRouteError("vault/prep-available", error);
    return false;
  }
  tableSeen = true;
  return true;
});

function toColumns(changes: PrepChanges) {
  return {
    ...(changes.bookmarked === undefined ? {} : { bookmarked: changes.bookmarked }),
    ...(changes.status === undefined ? {} : { status: changes.status }),
    ...(changes.note === undefined ? {} : { note: changes.note }),
    ...(changes.lastSeenAt === undefined ? {} : { last_seen_at: changes.lastSeenAt }),
  };
}

export function supabasePrepStore(): PrepStore | null {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  return {
    async save(userId, target, changes) {
      // Looking at a question is not a change, so it does not reorder the lists.
      const marked = Object.keys(changes).some((key) => key !== "lastSeenAt");
      const { error } = await admin.from(TABLE).upsert(
        {
          user_id: userId,
          kind: target.kind,
          experience_id: target.experienceId ?? null,
          question_id: target.questionId,
          ...toColumns(changes),
          ...(marked ? { updated_at: new Date().toISOString() } : {}),
        },
        { onConflict: "user_id,kind,experience_id,question_id" },
      );
      if (error) throw error;
    },
    async clear(userId, target, changes) {
      const query = admin
        .from(TABLE)
        .update({ ...toColumns(changes), updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("kind", target.kind)
        .eq("question_id", target.questionId);
      const { error } = await (target.experienceId
        ? query.eq("experience_id", target.experienceId)
        : query.is("experience_id", null));
      if (error) throw error;
    },
  };
}

type Row = {
  kind: "bank" | "guide";
  experience_id: string | null;
  question_id: string;
  bookmarked: boolean;
  status: PrepItem["status"];
  note: string;
  last_seen_at: string | null;
  updated_at: string;
};

function toItem(row: Row): PrepItem {
  return {
    ...(row.kind === "guide"
      ? { kind: "guide", experienceId: String(row.experience_id), questionId: row.question_id }
      : { kind: "bank", questionId: row.question_id }),
    bookmarked: row.bookmarked,
    status: row.status,
    note: row.note,
    lastSeenAt: row.last_seen_at,
    updatedAt: row.updated_at,
  };
}

/** `userId` must be the signed-in user. */
async function listItems(userId: string, experienceId?: string): Promise<PrepItem[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  let query = admin.from(TABLE).select(COLUMNS).eq("user_id", userId);
  if (experienceId) query = query.eq("experience_id", experienceId);
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(MAX_ITEMS);
  if (error) throw error;
  return (data as unknown as Row[]).map(toItem);
}

/**
 * The person's marks on one guide or one bank question, by question id.
 * Null hides the controls: the feature is off or the read failed.
 */
export async function loadPrepStates(
  userId: string,
  where: { experienceId: string } | { questionId: string },
): Promise<Record<string, PrepState> | null> {
  if (!(await prepAvailable())) return null;
  try {
    const items =
      "experienceId" in where
        ? await listItems(userId, where.experienceId)
        : (await listItems(userId)).filter((item) => item.kind === "bank" && item.questionId === where.questionId);
    return Object.fromEntries(
      items.map(({ questionId, bookmarked, status, note, lastSeenAt }) => [
        questionId,
        { bookmarked, status, note, lastSeenAt },
      ]),
    );
  } catch (error) {
    logRouteError("vault/prep-states", error);
    return null;
  }
}

const questionsOf = (guide: VaultExperience): VaultQuestion[] =>
  guide.rounds_data.flatMap((round) => round.questions ?? []);

/** The guide as this person may see it. Reading it here does not count as a view. */
async function guideFor(userId: string, experienceId: string) {
  const guide = await getExperienceById(experienceId);
  if (!guide) return null;
  const unlocked = hasVaultEntitlement({
    viewerId: userId,
    sellerId: guide.seller_id,
    priceInr: guide.price_inr,
    purchase: await getVaultPurchase(experienceId, userId),
  });
  return { guide, unlocked };
}

async function canOpenBank(userId: string, questionId: string): Promise<boolean> {
  const bank = await loadQuestionBank();
  if (!bank.questions.some((question) => question.id === questionId)) return false;
  const open = openQuestion(questionId);
  if (open && isFreeToRead(open)) return true;
  const view = await viewQuestion(userId, questionId, { db: supabaseQuestionAccessDb });
  return view.state === "open";
}

export function canOpenForUser(userId: string, target: PrepTarget): Promise<boolean> {
  return canOpenPrepTarget(userId, target, {
    bank: canOpenBank,
    async guide(viewerId, experienceId) {
      const found = await guideFor(viewerId, experienceId);
      return found && { unlocked: found.unlocked, questionIds: questionsOf(found.guide).map((q) => q.id) };
    },
  });
}

async function bankEntries(items: PrepItem[], catalog: Map<string, PrepCatalogEntry>) {
  if (!items.some((item) => item.kind === "bank")) return;
  const bank = await loadQuestionBank();
  const questions = new Map(bank.questions.map((question) => [question.id, question]));
  const companies = new Map(bank.companies.map((company) => [company.slug, company.name]));
  for (const item of items) {
    const question = item.kind === "bank" ? questions.get(item.questionId) : undefined;
    if (!question) continue;
    catalog.set(prepKey(item), {
      // Bank titles are public.
      title: question.title,
      context: companies.get(question.companySlug) ?? "Practice question",
      href: `/interview-vault/questions/${question.id}`,
      topic: question.topic,
      locked: false,
    });
  }
}

async function guideEntries(userId: string, items: PrepItem[], catalog: Map<string, PrepCatalogEntry>) {
  const ids = [...new Set(items.flatMap((item) => (item.kind === "guide" ? [item.experienceId] : [])))];
  await Promise.all(
    ids.map(async (experienceId) => {
      const found = await guideFor(userId, experienceId).catch((error) => {
        logRouteError("vault/prep-guide", error);
        return null;
      });
      if (!found) return;
      const { guide, unlocked } = found;
      const context = `${guide.company} · ${guide.role}`;
      const questions = new Map(questionsOf(guide).map((question) => [question.id, question]));
      for (const item of items) {
        if (item.kind !== "guide" || item.experienceId !== experienceId) continue;
        const question = questions.get(item.questionId);
        if (unlocked && !question) continue;
        // Question text and skill are paid fields: only for someone the guide is open to.
        catalog.set(prepKey(item), {
          title: unlocked && question ? question.question : null,
          context,
          href: `/interview-vault/${experienceId}${unlocked ? `#${item.questionId}` : ""}`,
          topic: unlocked && question ? (question.skill ?? QUESTION_CATEGORY_LABELS[question.category]) : "",
          locked: !unlocked,
        });
      }
    }),
  );
}

export async function loadPreparation(userId: string): Promise<Preparation> {
  const items = await listItems(userId);
  const catalog = new Map<string, PrepCatalogEntry>();
  await Promise.all([bankEntries(items, catalog), guideEntries(userId, items, catalog)]);
  return buildPreparation(items, catalog);
}

export type PurchasedGuide = { id: string; company: string; role: string };

/** Guides this person paid for and can still read. */
export async function listPurchasedGuides(userId: string): Promise<PurchasedGuide[]> {
  const viewer = createServerSupabaseClient(await cookies());
  const { data: purchases, error } = await viewer
    .from("vault_purchases")
    .select("experience_id")
    .eq("buyer_id", userId)
    .eq("payment_status", "verified")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const ids = (purchases ?? []).map((row) => String(row.experience_id));
  if (ids.length === 0) return [];

  // Hidden guides are visible to their buyers, which row-level security does not allow for.
  const { data, error: guideError } = await (createSupabaseAdminClient() ?? viewer)
    .from("vault_experiences")
    .select("id,company,role,status,published_at")
    .in("id", ids);
  if (guideError) throw new Error(guideError.message);
  const guides = new Map(
    (data ?? [])
      .filter((row) => row.status === "published" || buyerKeepsAccess(row, "verified"))
      .map((row) => [String(row.id), { id: String(row.id), company: String(row.company), role: String(row.role) }]),
  );
  return ids.flatMap((id) => guides.get(id) ?? []);
}
