import { NextResponse } from "next/server";
import { VaultApiError, createDraftExperience, searchPublishedExperiences } from "@/lib/vault-server";
import { logRouteError } from "@/lib/security/log";
import { parseBrowseParams } from "@/lib/vault/browse";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const { filters, page } = parseBrowseParams(Object.fromEntries(searchParams));
    const result = await searchPublishedExperiences(filters, { page });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof VaultApiError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    logRouteError("vault/experiences", err);
    return NextResponse.json({ ok: false, error: "Could not load experiences." }, { status: 500 });
  }
}

export async function POST() {
  try {
    const experience = await createDraftExperience();
    return NextResponse.json({ ok: true, experience }, { status: 201 });
  } catch (err) {
    if (err instanceof VaultApiError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    logRouteError("vault/experiences", err);
    return NextResponse.json({ ok: false, error: "Could not create a draft." }, { status: 500 });
  }
}
