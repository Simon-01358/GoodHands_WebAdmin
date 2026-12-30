import lao from "./lo.json" with { type: "json" };

export type Locale = "en" | "lo";
export const languageCookie = "goodhands_language";

export function parseLocale(value: unknown): Locale {
  return value === "lo" ? "lo" : "en";
}

const templates = Object.keys(lao)
  .filter((key) => /\{\w+\}/.test(key))
  .map((key) => {
    const names: string[] = [];
    const pattern = key
      .split(/(\{\w+\})/)
      .map((part) => {
        if (/^\{\w+\}$/.test(part)) {
          names.push(part.slice(1, -1));
          return "(.+?)";
        }
        return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("");
    return { key, names, pattern: new RegExp("^" + pattern + "$") };
  });

export function createTranslator(locale: Locale) {
  return (
    message: string | null | undefined,
    values: Record<string, unknown> = {},
  ): string => {
    if (!message) return "";
    const key = message.trim();
    let translated: string | undefined;
    let parameters = values;
    if (locale === "lo") {
      if (Object.hasOwn(lao, key))
        translated = (lao as Record<string, string>)[key];
      else {
        for (const template of templates) {
          const matched = template.pattern.exec(key);
          if (!matched) continue;
          translated = (lao as Record<string, string>)[template.key];
          parameters = Object.fromEntries(
            template.names.map((name, index) => [name, matched[index + 1]]),
          );
          break;
        }
      }
    }
    const text =
      translated === undefined
        ? message
        : message.replace(key, () => translated!);
    return text.replace(/\{(\w+)\}/g, (token, name: string) =>
      Object.hasOwn(parameters, name) ? String(parameters[name]) : token,
    );
  };
}
