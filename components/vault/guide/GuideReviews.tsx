"use client";

import { LocalDate } from "@/components/vault/LocalDate";
import { useState } from "react";
import { Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { iconClass } from "@/lib/icon-styles";
import type { VaultReview } from "@/lib/vault";
import {
  VAULT_REVIEW_REPORT_REASON_LABELS,
  VAULT_REVIEW_REPORT_REASONS,
  type VaultReviewReportReason,
} from "@/lib/vault/reports";
import { VAULT_VERIFIED_PURCHASER_EXPLAINER } from "@/lib/vault/reviews";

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

type Props = {
  experienceId: string;
  initialReviews: VaultReview[];
  storedRating: number | null;
  canReview: boolean;
  isLoggedIn: boolean;
};

/** Verified-purchaser reviews: read, write, edit, delete and report. */
export function GuideReviews({ experienceId, initialReviews, storedRating, canReview, isLoggedIn }: Props) {
  const [reviews, setReviews] = useState(initialReviews);
  // The buyer's own review is in the form from the start, ready to edit.
  const [rating, setRating] = useState(() => initialReviews.find((r) => r.is_own)?.rating ?? 5);
  const [comment, setComment] = useState(() => initialReviews.find((r) => r.is_own)?.comment ?? "");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");

  async function submitReview() {
    setSubmittingReview(true);
    setReviewStatus("");
    try {
      const res = await fetch(`/api/vault/experiences/${experienceId}/reviews`, {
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
      const res = await fetch(`/api/vault/experiences/${experienceId}/reviews`, {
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
        `/api/vault/experiences/${experienceId}/reviews?reviewId=${encodeURIComponent(reviewId)}`,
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
      window.location.href = `/login?next=/interview-vault/${experienceId}`;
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

  const avgRating = reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : storedRating;
  const ownReview = reviews.find((r) => r.is_own) ?? null;

  return (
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
                      <LocalDate iso={review.created_at} />
                      {review.updated_at && review.updated_at !== review.created_at ? (
                        <>
                          {" · Updated "}
                          <LocalDate iso={review.updated_at} />
                        </>
                      ) : null}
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
  );
}
