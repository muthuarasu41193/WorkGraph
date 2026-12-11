import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DashboardView } from "@/components/dashboard/vault-home/DashboardView";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Dashboard preview", robots: { index: false, follow: false } };

const guide = (id: string, company: string, role: string, level: string, age: string, skills: string[], helpfulCount: number) =>
  ({ id, company, role, level, age, skills, helpfulCount, bookmarked: false, helpful: false });

/** Sample data for checking the layout on a developer's machine. Not served in production. */
export default function DashboardPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <Suspense>
      <AppShell userId="preview" email="muthu@example.com" name="Muthu Arasu" headline="Chief Executive Officer">
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 lg:px-12">
          <DashboardView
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
        </div>
      </AppShell>
    </Suspense>
  );
}
