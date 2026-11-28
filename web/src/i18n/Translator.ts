import type { LanguageCode } from './languages.ts';
import type { MessageKey, Messages } from './Messages.ts';
import type { PluralMessage } from './PluralMessage.ts';

/** Placeholder values; numbers are formatted in the UI language. `count` also picks the plural form. */
export type MessageParams = Readonly<Record<string, string | number>>;

/**
 * The in-house `t()`: one language's messages with `{name}` placeholders, plurals via
 * `Intl.PluralRules` and numbers via `Intl.NumberFormat`. No i18n library.
 */
export class Translator {
  private readonly plurals: Intl.PluralRules;
  private readonly integers: Intl.NumberFormat;

  constructor(
    readonly language: LanguageCode,
    private readonly messages: Messages,
  ) {
    this.plurals = new Intl.PluralRules(language);
    this.integers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  }

  t(key: MessageKey, params: MessageParams = {}): string {
    const message: string | PluralMessage = this.messages[key];
    const template = typeof message === 'string' ? message : this.pluralForm(message, params['count']);
    return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const value = params[name];
      if (value === undefined) {
        return whole;
      }
      return typeof value === 'number' ? this.integers.format(value) : value;
    });
  }

  /** A number with exactly `fractionDigits` decimals, e.g. "4.00" or "4,00". */
  number(value: number, fractionDigits: number): string {
    return new Intl.NumberFormat(this.language, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(value);
  }

  /**
   * An API code (`no-cassette`, `busy`, …) in words. A code this build doesn't know is never shown raw.
   * API codes are kebab-case keys without a dot; UI keys (`footer.print`) never match.
   */
  code(code: string): string {
    if (!code.includes('.') && Object.hasOwn(this.messages, code) && typeof this.messages[code as MessageKey] === 'string') {
      return this.t(code as MessageKey);
    }
    return this.t('unknown-error');
  }

  private pluralForm(message: PluralMessage, count: string | number | undefined): string {
    if (typeof count !== 'number') {
      return message.other;
    }
    return message[this.plurals.select(count)] ?? message.other;
  }
}
