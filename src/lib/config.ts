type Environment = Record<string, string | undefined>;

export function readPublicConfig(source: Environment) {
  const schoolName = source.NEXT_PUBLIC_SCHOOL_NAME?.trim() || "GoodHands";
  const schoolTimezone =
    source.NEXT_PUBLIC_SCHOOL_TZ?.trim() || "Asia/Vientiane";
  try {
    new Intl.DateTimeFormat("en", { timeZone: schoolTimezone }).format();
  } catch {
    throw new Error("NEXT_PUBLIC_SCHOOL_TZ must be a valid IANA timezone.");
  }
  if (schoolName.length > 80) {
    throw new Error("NEXT_PUBLIC_SCHOOL_NAME must be at most 80 characters.");
  }
  return { schoolName, schoolTimezone, language: "en" as const };
}

// Enumerate public variables explicitly so server configuration cannot leak.
export const publicConfig = readPublicConfig({
  NEXT_PUBLIC_SCHOOL_NAME: process.env.NEXT_PUBLIC_SCHOOL_NAME,
  NEXT_PUBLIC_SCHOOL_TZ: process.env.NEXT_PUBLIC_SCHOOL_TZ,
});
