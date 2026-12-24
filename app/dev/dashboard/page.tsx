import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DashboardView } from "@/components/dashboard/vault-home/DashboardView";
import { PageContainer } from "@/components/ui/page-container";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Dashboard preview", robots: { index: false, follow: false } };

const guide = (id: string, company: string, role: string, level: string, age: string, skills: string[], helpfulCount: number) =>
  ({ id, company, role, level, age, skills, helpfulCount, bookmarked: false, helpful: false });

/** Sample data for checking the layout on a developer's machine. Not served in production. */
export default function DashboardPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <Suspense>
      <AppShell userId="preview" email="muthu@example.com" name="Muthu Arasu" headline="Chief Executive Officer" showQuestions>
        <PageContainer gap="none" className="py-6">
          <DashboardView
            plan={{
              headline: "No active WorkGraph Pass. You are on the free plan.",
              isFree: true,
              usage: [
                { feature: "cover_letter", label: "Cover letters", usage: "1 of 3 used this month", used: 1, limit: 3, resetsAt: null },
                { feature: "tailoring", label: "Resume tailoring", usage: "2 of 2 used this month", used: 2, limit: 2, resetsAt: null },
              ],
              passes: [
                { id: "pass_30", label: "30-day Pass", price: "₹499", days: 30 },
                { id: "pass_90", label: "90-day Pass", price: "₹999", days: 90 },
              ],
              priceNote: "Sample prices for the layout preview.",
            }}
            pipeline={{
              stages: [
                { status: "saved", label: "Saved", count: 2 },
                { status: "applied", label: "Applied", count: 5 },
                { status: "screening", label: "Screening", count: 1 },
                { status: "interview", label: "Interview", count: 1 },
                { status: "offer", label: "Offer", count: 0 },
              ],
              followUps: 2,
            }}
            greeting="Good morning"
            firstName="Muthu"
            experienceCount={2480}
            contributions="5 contributions"
            sales="$37.50"
            guides={[
              guide("1", "Amazon", "Software Engineer", "L5", "3 days ago", ["Coding", "System Design", "Behavioral"], 312),
              guide("2", "Meta", "Product Manager", "L6", "5 days ago", ["Product Sense", "Case Study", "Leadership"], 268),
              guide("3", "Google", "Engineering Manager", "L7", "1 week ago", ["System Design", "People Leadership", "Execution"], 198),
            ]}
            jobs={[
              { id: "a", title: "Senior Software Engineer", company: "Amazon", location: "Remote" },
              { id: "b", title: "Product Manager", company: "Meta", location: "Remote" },
              { id: "c", title: "Engineering Manager", company: "Google", location: "Remote" },
            ]}
          />
        </PageContainer>
      </AppShell>
    </Suspense>
  );
}
