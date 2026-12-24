import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { sortedCounts, summarizeInventory } from "@/lib/inventory/counts";
import { loadInventoryRows } from "@/lib/inventory/load";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Job inventory",
  robots: { index: false, follow: false },
};

export default async function AdminInventoryPage() {
  await requireStaffPage("admin");

  const { status, rows } = await loadInventoryRows(createSupabaseAdminClient());
  const summary = summarizeInventory(rows);
  const countries = sortedCounts(summary.byCountry).map(([country]) => country);

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <div className="mb-8">
          <p className="text-role-caption text-fg-secondary">Admin · first-party only</p>
          <PageHeader
            title="Job inventory"
            description={
              <>
                Live means posted in the last 30 days, or undated. Country and title family are read from
                the posting text, so treat them as estimates. Community posts are left out.
              </>
            }
          />
        </div>

        {status === "unavailable" ? (
          <p role="alert" className="text-role-body text-fg-primary">
            Counts unavailable. The jobs table could not be read.
          </p>
        ) : (
          <>
            <p className="mb-8 text-role-body text-fg-primary">
              {summary.live} live of {summary.total} jobs ({summary.stale} stale).
              {status === "partial" ? ` Partial: only the first ${rows.length} rows were counted.` : ""}
            </p>

            <CountTable title="By source" label="Source" counts={summary.bySource} />
            <CountTable title="By country" label="Country" counts={summary.byCountry} />

            <section className="space-y-3" aria-labelledby="family-heading">
              <h2 id="family-heading" className="text-role-title text-fg-primary">
                By title family and country
              </h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Family</TableHead>
                    <TableHead>All</TableHead>
                    {countries.map((country) => (
                      <TableHead key={country}>{country}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedCounts(summary.byFamily).map(([family, count]) => (
                    <TableRow key={family}>
                      <TableCell className="font-medium text-fg-primary">{family}</TableCell>
                      <TableCell>{count}</TableCell>
                      {countries.map((country) => (
                        <TableCell key={country}>{summary.familyByCountry[family]?.[country] ?? 0}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          </>
        )}
      </PageContainer>
    </main>
  );
}

function CountTable({ title, label, counts }: { title: string; label: string; counts: Record<string, number> }) {
  return (
    <section className="mb-10 space-y-3">
      <h2 className="text-role-title text-fg-primary">{title}</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{label}</TableHead>
            <TableHead>Live jobs</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedCounts(counts).map(([key, count]) => (
            <TableRow key={key}>
              <TableCell className="font-medium text-fg-primary">{key}</TableCell>
              <TableCell>{count}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
