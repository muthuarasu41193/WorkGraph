import type { AccessDb, Read } from "../../db.ts";
import type { AccessGrant, StaffRole } from "../../types.ts";

export type FakeDbOptions = {
  role?: Read<StaffRole | null>;
  founders?: Read<number>;
  identity?: Read<{ email: string | null; emailConfirmed: boolean } | null>;
  suspended?: Read<boolean>;
  enabled?: Read<boolean | null>;
  grants?: Read<AccessGrant[]>;
};

const MISSING = { kind: "missing" } as const;

/** Defaults to "nothing migrated yet": every table missing. */
export function fakeDb(options: FakeDbOptions = {}): AccessDb {
  return {
    readStaffRole: async () => options.role ?? MISSING,
    countFounders: async () => options.founders ?? MISSING,
    readAuthIdentity: async () => options.identity ?? { kind: "ok", value: null },
    readSuspended: async () => options.suspended ?? MISSING,
    readFeatureEnabled: async () => options.enabled ?? MISSING,
    readGrants: async () => options.grants ?? MISSING,
  };
}

export const ok = <T>(value: T): Read<T> => ({ kind: "ok", value });
export const ERROR = { kind: "error" } as const;
