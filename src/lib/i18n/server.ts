import "server-only";
import { cookies } from "next/headers";
import { createTranslator, languageCookie, parseLocale } from "./messages";

export async function getI18n() {
  const locale = parseLocale((await cookies()).get(languageCookie)?.value);
  return { locale, t: createTranslator(locale) };
}
