"use client";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { chargeBreakdownFromRupees, formatChargeLine, formatInr } from "@/lib/billing/inr";
import { CHECKOUT_CLOSED_MESSAGE } from "@/lib/billing/region";
import { useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { Lock, Star, Unlock } from "lucide-react";
import CopyShareLink from "@/components/vault/CopyShareLink";
import { GuideResources } from "@/components/vault/GuideResources";
import { guidePath } from "@/lib/vault/share-links";
import type { ResourceLink } from "@/lib/vault/resources";
import { factLabels, type GuideFacts } from "@/lib/vault/required-fields";
import { GUIDE_TYPE_LABELS, type GuideType } from "@/lib/vault/price-bands";
import { iconClass } from "@/lib/icon-styles";
import VaultExperienceCard from "@/components/vault/VaultExperienceCard";
import { VaultEvidenceLabelChips } from "@/components/vault/VaultEvidenceLabels";
import VaultFreshness from "@/components/vault/VaultFreshness";
import VaultRefundForm from "@/components/vault/VaultRefundForm";
import VaultReportForm from "@/components/vault/VaultReportForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  VAULT_DIFFICULTY_LABELS,
  VAULT_RESULT_LABELS,
  type VaultExperience,
  type VaultExperienceListItem,
  type VaultReview,
} from "@/lib/vault";
import type { VaultEvidenceLabelPublic } from "@/lib/vault-evidence-labels";
import { formatInterviewMonthYear, type VaultFreshnessDisplay } from "@/lib/vault/freshness";
import type { VaultGuideOutlineSection } from "@/lib/vault/outline";
import { VAULT_VERIFIED_PURCHASER_EXPLAINER } from "@/lib/vault/reviews";
import { VAULT_EVIDENCE_LABELS_DISCLAIMER } from "@/lib/vault-evidence-labels";
import {
  VAULT_REVIEW_REPORT_REASON_LABELS,
  VAULT_REVIEW_REPORT_REASONS,
  type VaultReviewReportReason,
} from "@/lib/vault/reports";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const REFUND_TERMS_HREF = "/legal/terms#payments-and-refunds";

type Props = {
  experience: VaultExperience;
  preview: string;
  fullContent: string;
  /** The first part of round one, for guides with a free summary. */
  previewOpening?: string;
  guideType?: GuideType | null;
  facts?: GuideFacts | null;
  /** Empty unless the viewer has access. */
  resources?: ResourceLink[];
  /** How many seller links a locked guide holds. */
  resourceCount?: number;
  unlocked: boolean;
  isOwner: boolean;
  buyingOpen?: boolean;
  initialReviews: VaultReview[];
  related: VaultExperienceListItem[];
  isLoggedIn: boolean;
  evidenceLabels: VaultEvidenceLabelPublic[];
  outline: VaultGuideOutlineSection[];
  freshness: VaultFreshnessDisplay;
  canReview: boolean;
  canRequestRefund: boolean;
  refundWindowDays: number;
};

type CheckoutPayload = {
  kind?: string;
  experienceId?: string;
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
};

type RazorpaySuccess = {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: () => void) => void;
};

type RazorpayCheckout = {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
};

function checkoutCtor(): RazorpayCheckout["Razorpay"] | undefined {
  return (window as Window & RazorpayCheckout).Razorpay;
}

async function waitForCheckout(timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (checkoutCtor()) return true;
    await new Promise((resolve) => {
      window.setTimeout(resolve, 50);
    });
  }
  return Boolean(checkoutCtor());
}

function StarRating({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(star)}
          className="disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${star} star${star > 1 ? "s" : ""}`}
        >
          <Star
            className={`h-5 w-5 ${star <= value ? "fill-caution text-caution" : "text-muted-foreground"}`}
          />
        </button>
      ))}
    </div>
  );
}

export default function VaultExperienceDetail({
  experience,
  preview,
  fullContent,
  previewOpening = "",
  guideType = null,
  facts = null,
  resources = [],
  resourceCount = 0,
  unlocked: initialUnlocked,
  isOwner,
  buyingOpen = true,
  initialReviews,
  related,
  isLoggedIn,
  evidenceLabels,
  outline,
  freshness,
  canReview,
  canRequestRefund,
  refundWindowDays,
}: Props) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [purchasing, setPurchasing] = useState(false);
  const [loadScript, setLoadScript] = useState(false);
  const [reviews, setReviews] = useState(initialReviews);
  // The buyer's own review is in the form from the start, ready to edit.
  const [rating, setRating] = useState(() => initialReviews.find((r) => r.is_own)?.rating ?? 5);
  const [comment, setComment] = useState(() => initialReviews.find((r) => r.is_own)?.comment ?? "");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");

  const interviewMonthYear = formatInterviewMonthYear(experience.interview_date);

  async function verifyPayment(response: RazorpaySuccess) {
    const res = await fetch("/api/billing/razorpay/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; unlocked?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      throw new Error(typeof data.error === "string" ? data.error : "Payment could not be verified.");
    }
    setUnlocked(true);
    toast({
      title: "Unlocked!",
      description: "You now have full access to this experience.",
      variant: "success",
    });
    window.location.reload();
  }

  function openCheckout(checkout: CheckoutPayload) {
    const Ctor = checkoutCtor();
    if (!Ctor || !checkout.orderId || !checkout.keyId || checkout.amount == null || !checkout.currency) {
      throw new Error("Checkout could not load. Try again.");
    }
    const expectedPaise = chargeBreakdownFromRupees(experience.price_inr).totalPaise;
    if (checkout.amount !== expectedPaise || checkout.currency !== "INR") {
      throw new Error("Checkout could not be started.");
    }
    const instance = new Ctor({
      key: checkout.keyId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: "WorkGraph",
      description: `${experience.company} — ${experience.role}`,
      order_id: checkout.orderId,
      handler: (response: RazorpaySuccess) => {
        void verifyPayment(response).finally(() => setPurchasing(false));
      },
      modal: {
        ondismiss: () => setPurchasing(false),
      },
    });
    instance.on("payment.failed", () => {
      toast({
        title: "Could not unlock",
        description: "Payment was not completed.",
        variant: "error",
      });
      setPurchasing(false);
    });
    instance.open();
  }

  async function handleUnlock() {
    if (!isLoggedIn) {
      window.location.href = `/login?next=/interview-vault/${experience.id}`;
      return;
    }
    setPurchasing(true);
    setLoadScript(true);
    try {
      const [res] = await Promise.all([
        fetch(`/api/vault/experiences/${experience.id}/purchase`, { method: "POST" }),
        waitForCheckout(8000),
      ]);
      const data = (await res.json()) as {
        ok?: boolean;
        unlocked?: boolean;
        error?: string;
        checkout?: CheckoutPayload;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not start checkout.");
      }
      if (data.unlocked) {
        setUnlocked(true);
        toast({
          title: "Unlocked!",
          description: "You now have full access to this experience.",
          variant: "success",
        });
        window.location.reload();
        return;
      }
      if (!data.checkout) {
        throw new Error(data.error ?? "Payment verification is required before this content can be unlocked.");
      }
      openCheckout(data.checkout);
    } catch (err) {
      toast({
        title: "Could not unlock",
        description: err instanceof Error ? err.message : "Purchase failed",
        variant: "error",
      });
      setPurchasing(false);
    }
  }

  async function submitReview() {
    setSubmittingReview(true);
    setReviewStatus("");
    try {
      const res = await fetch(`/api/vault/experiences/${experience.id}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Review failed");
      setReviews((prev) => [data.review, ...prev.filter((r) => !r.is_own && r.id !== data.review.id)]);
      setReviewStatus("Review saved.");
      toast({ title: "Review saved", variant: "success" });
    } catch (err) {
      toast({
        title: "Review failed",
        description: err instanceof Error ? err.message : "Could not submit review",
        variant: "error",
      });
    } finally {
      setSubmittingReview(false);
    }
  }

  async function saveEditedReview(reviewId: string) {
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/vault/experiences/${experience.id}/reviews`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, rating, comment }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Update failed");
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? data.review : r)));
      setReviewStatus("Review updated.");
      toast({ title: "Review updated", variant: "success" });
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update review",
        variant: "error",
      });
    } finally {
      setSubmittingReview(false);
    }
  }

  async function deleteReview(reviewId: string) {
    if (!window.confirm("Delete your review?")) return;
    setSubmittingReview(true);
    try {
      const res = await fetch(
        `/api/vault/experiences/${experience.id}/reviews?reviewId=${encodeURIComponent(reviewId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Delete failed");
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setRating(5);
      setComment("");
      setReviewStatus("Review deleted.");
      toast({ title: "Review deleted", variant: "success" });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete review",
        variant: "error",
      });
    } finally {
      setSubmittingReview(false);
    }
  }

  async function reportReview(reviewId: string) {
    if (!isLoggedIn) {
      window.location.href = `/login?next=/interview-vault/${experience.id}`;
      return;
    }
    if (!reportReason) {
      toast({ title: "Choose a reason", variant: "error" });
      return;
    }
    try {
      const res = await fetch(`/api/vault/reviews/${reviewId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Report failed");
      setReportingId(null);
      setReportReason("");
      toast({ title: "Review reported", description: data.message, variant: "success" });
    } catch (err) {
      toast({
        title: "Report failed",
        description: err instanceof Error ? err.message : "Could not report review",
        variant: "error",
      });
    }
  }

  const avgRating =
    reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : experience.avg_rating;
  const ownReview = reviews.find((r) => r.is_own) ?? null;

  return (
    <div className="space-y-8">
      {loadScript ? <Script src={CHECKOUT_SRC} strategy="afterInteractive" /> : null}
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-4">
              <CompanyLogo company={experience.company} size="lg" />
              <h1 className="text-role-title text-ink">{experience.company}</h1>
            </div>
            <p className="text-lg text-muted-foreground">{experience.role}</p>
            {experience.level ? <p className="text-sm text-muted-foreground">{experience.level}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && experience.status === "published" && !experience.removed_at ? (
              <CopyShareLink path={guidePath(experience.id)} />
            ) : null}
            <Badge className="px-3 py-1 text-base">{formatInr(experience.price_inr)} + GST</Badge>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {guideType ? <Badge variant="outline">{GUIDE_TYPE_LABELS[guideType]}</Badge> : null}
          {experience.interview_round ? (
            <Badge variant="outline">{experience.interview_round}</Badge>
          ) : null}
          {experience.level ? <Badge variant="outline">{experience.level}</Badge> : null}
          {experience.difficulty ? (
            <Badge variant="outline">{VAULT_DIFFICULTY_LABELS[experience.difficulty]}</Badge>
          ) : null}
          {experience.rounds != null ? (
            <Badge variant="outline">{experience.rounds} rounds</Badge>
          ) : null}
          {experience.result ? <Badge variant="outline">{VAULT_RESULT_LABELS[experience.result]}</Badge> : null}
          {interviewMonthYear ? <Badge variant="outline">Interview {interviewMonthYear}</Badge> : null}
          {factLabels(facts, { all: true }).map((label) => (
            <Badge key={label} variant="outline">
              {label}
            </Badge>
          ))}
          {experience.skills.map((skill) => (
            <Badge key={skill} variant="outline">
              {skill}
            </Badge>
          ))}
        </div>

        <VaultFreshness
          lastConfirmedLabel={freshness.lastConfirmedLabel ?? "Confirmation date not available"}
          stale={freshness.stale}
          staleLabel={freshness.staleLabel}
        />

        {experience.status !== "published" && experience.published_at && !experience.removed_at ? (
          <p className="text-sm text-caution" role="status">
            This guide is no longer on sale. People who bought it can still read it.
          </p>
        ) : null}
        <VaultEvidenceLabelChips labels={evidenceLabels} />
        <p className="text-xs text-muted-foreground">{VAULT_EVIDENCE_LABELS_DISCLAIMER}</p>
        {experience.removed_at ? (
          <p className="text-sm text-caution" role="status">
            This guide was removed from the marketplace. Existing purchaser access is under review. Refund requests are
            available separately when eligible.
          </p>
        ) : null}
      </header>

      {outline.length > 0 ? (
        <section aria-labelledby="outline-heading" className="space-y-2">
          <h2 id="outline-heading" className="text-lg font-semibold">
            What&apos;s inside
          </h2>
          <p className="text-xs text-muted-foreground">
            Section titles only. Locked guide content is not shown in this outline.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {outline.map((section) => (
              <li key={section.title}>{section.title}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            Preview
            {!unlocked ? (
              <Lock className={iconClass("inline", "text-muted-foreground")} />
            ) : (
              <Unlock className={iconClass("inline", "text-positive")} />
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">{preview || "No preview available."}</p>
          {previewOpening && !unlocked ? (
            <div className="space-y-1">
              <h3 className="text-sm font-medium">How round one starts</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{previewOpening}</p>
            </div>
          ) : null}

          {!unlocked && !isOwner ? (
            <p role="note" className="rounded-card border border-accent bg-accent-wash p-4 text-role-body text-ink">
              For the detailed interview guide, please purchase this guide.
              {resourceCount > 0
                ? ` It includes ${resourceCount} ${resourceCount === 1 ? "link" : "links"} to the seller's videos and files.`
                : null}
            </p>
          ) : null}

          {unlocked ? (
            <>
              <div
                className="prose prose-sm dark:prose-invert max-w-none border-t pt-4"
                dangerouslySetInnerHTML={{ __html: fullContent }}
              />
              <GuideResources links={resources} />
            </>
          ) : (
            <div className="rounded-lg border bg-muted/30 p-6">
              <div className="flex flex-col items-center justify-center gap-3">
                <Lock className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">Premium content locked</p>
                {!isOwner && !buyingOpen ? (
                  <p className="text-xs text-muted-foreground">{CHECKOUT_CLOSED_MESSAGE}</p>
                ) : !isOwner ? (
                  <>
                    <Button onClick={() => void handleUnlock()} disabled={purchasing}>
                      {purchasing ? "Processing…" : `Unlock for ${formatInr(experience.price_inr)} + GST`}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      You will be charged {formatChargeLine(experience.price_inr * 100)}.
                    </p>
                    <p className="max-w-xs text-center text-xs text-muted-foreground">
                      Refunds follow the{" "}
                      <Link href={REFUND_TERMS_HREF} className="underline underline-offset-2 hover:text-foreground">
                        Terms payments section
                      </Link>
                      .
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">You own this listing</p>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="reviews-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="reviews-heading" className="text-lg font-semibold">
            Verified-purchaser reviews
          </h2>
          {avgRating != null ? (
            <span className="flex items-center gap-1 text-sm">
              <Star className={iconClass("inline", "fill-caution text-caution")} />
              {avgRating.toFixed(1)} ({reviews.length})
            </span>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{VAULT_VERIFIED_PURCHASER_EXPLAINER}</p>
        {reviewStatus ? (
          <p className="text-sm text-positive" role="status" aria-live="polite">
            {reviewStatus}
          </p>
        ) : null}

        {canReview ? (
          <Card>
            <CardContent className="space-y-3 p-4">
              <Label htmlFor="review-comment">{ownReview ? "Edit your review" : "Write a review"}</Label>
              <StarRating value={rating} onChange={setRating} />
              <Textarea
                id="review-comment"
                placeholder="Share what was helpful. Do not discuss job-offer outcomes."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={2000}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() =>
                    void (ownReview ? saveEditedReview(ownReview.id) : submitReview())
                  }
                  disabled={submittingReview}
                >
                  {submittingReview
                    ? "Saving review…"
                    : ownReview
                      ? "Save review changes"
                      : "Submit review"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {reviews.length > 0 ? (
          <ul className="space-y-3">
            {reviews.map((review) => (
              <li key={review.id}>
                <Card>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating value={review.rating} />
                      {review.verified_purchaser ? (
                        <Badge variant="outline">Verified purchaser</Badge>
                      ) : null}
                      {review.hidden && review.is_own ? (
                        <Badge variant="outline">Hidden from public</Badge>
                      ) : null}
                    </div>
                    {review.comment ? <p className="text-sm text-muted-foreground">{review.comment}</p> : null}
                    <p className="text-xs text-muted-foreground">
                      {new Date(review.created_at).toLocaleDateString()}
                      {review.updated_at && review.updated_at !== review.created_at
                        ? ` · Updated ${new Date(review.updated_at).toLocaleDateString()}`
                        : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {review.is_own ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={submittingReview}
                          onClick={() => void deleteReview(review.id)}
                        >
                          Delete my review
                        </Button>
                      ) : isLoggedIn ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setReportingId(reportingId === review.id ? null : review.id)}
                        >
                          {reportingId === review.id ? "Cancel report" : "Report review"}
                        </Button>
                      ) : null}
                    </div>
                    {reportingId === review.id ? (
                      <div className="space-y-2 rounded-lg border p-3">
                        <Label htmlFor={`review-report-${review.id}`}>Report reason</Label>
                        <Select value={reportReason} onValueChange={setReportReason}>
                          <SelectTrigger id={`review-report-${review.id}`}>
                            <SelectValue placeholder="Select a reason" />
                          </SelectTrigger>
                          <SelectContent>
                            {VAULT_REVIEW_REPORT_REASONS.map((value) => (
                              <SelectItem key={value} value={value}>
                                {VAULT_REVIEW_REPORT_REASON_LABELS[value as VaultReviewReportReason]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button type="button" size="sm" onClick={() => void reportReview(review.id)}>
                          Submit review report
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            No reviews yet.
          </p>
        )}
      </section>

      <VaultRefundForm
        experienceId={experience.id}
        isLoggedIn={isLoggedIn}
        canRequest={canRequestRefund}
        windowDays={refundWindowDays}
      />

      {related.length > 0 ? (
        <section aria-labelledby="related-heading" className="space-y-4">
          <h2 id="related-heading" className="text-lg font-semibold">
            Related experiences
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {related.map((exp) => (
              <li key={exp.id}>
                <VaultExperienceCard experience={exp} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <VaultReportForm experienceId={experience.id} isLoggedIn={isLoggedIn} />

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/interview-vault" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">
          ← Back to marketplace
        </Link>
      </p>
    </div>
  );
}
