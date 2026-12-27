/**
 * What a viewer is sent of a guide's paid part. Everything paid goes through
 * here, so a locked response can be tested as a whole.
 */
import { buildFullContent, redactVaultExperience, type VaultExperience, type VaultRound } from "@/lib/vault";
import { buildVaultGuideOutline } from "./outline";
import { buildLockedContents } from "./reading";
import { sanitizeGuideHtml } from "./safe-html";

export type GuideRoundContent = VaultRound & {
  /** Set for older descriptions written in the editor. Already cleaned. */
  descriptionHtml?: string;
};

export type GuideContent = { rounds: GuideRoundContent[]; questionsHtml: string; tipsHtml: string };

const EDITOR_HTML = /^\s*<(p|h\d|ul|ol|blockquote|pre)\b/i;

function roundContent(round: VaultRound): GuideRoundContent {
  if (!EDITOR_HTML.test(round.description)) return round;
  return { ...round, description: "", descriptionHtml: sanitizeGuideHtml(round.description) };
}

export function buildGuideAccess(experience: VaultExperience, unlocked: boolean) {
  const content: GuideContent | null = unlocked
    ? {
        rounds: experience.rounds_data.map(roundContent),
        questionsHtml: sanitizeGuideHtml(experience.questions_html),
        tipsHtml: sanitizeGuideHtml(experience.tips_html),
      }
    : null;
  return {
    experience: unlocked ? experience : redactVaultExperience(experience),
    full_content: unlocked ? sanitizeGuideHtml(buildFullContent(experience)) : "",
    content,
    /** Round names, counts and section labels. Safe to show anyone. */
    contents: buildLockedContents(experience),
    outline: buildVaultGuideOutline(experience),
  };
}
