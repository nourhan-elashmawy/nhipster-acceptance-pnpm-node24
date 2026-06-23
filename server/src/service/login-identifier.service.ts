import { Injectable } from '@nestjs/common';
import { config } from '../config';
import { DEFAULT_LOGIN_IDENTIFIER_MODE, LOGIN_IDENTIFIER_MODE_CONFIG_KEY, LoginIdentifierMode } from '../security/login-identifier-mode';

@Injectable()
export class LoginIdentifierService {
  getMode(): LoginIdentifierMode {
    const raw = String(config.get(LOGIN_IDENTIFIER_MODE_CONFIG_KEY) ?? DEFAULT_LOGIN_IDENTIFIER_MODE);
    const allModes: string[] = Object.values(LoginIdentifierMode);
    const idx = allModes.indexOf(raw);
    return idx >= 0 ? (allModes[idx] as LoginIdentifierMode) : DEFAULT_LOGIN_IDENTIFIER_MODE;
  }

  /**
   * Normalizes an identifier before lookup or storage:
   *   - trims surrounding whitespace
   *   - lowercases email addresses
   *   - leaves mobile numbers and usernames otherwise unchanged
   */
  normalize(identifier: string): string {
    if (!identifier) return identifier;
    const trimmed = identifier.trim();
    if (this.looksLikeEmail(trimmed)) {
      return trimmed.toLowerCase();
    }
    return trimmed;
  }

  looksLikeEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  looksLikeMobile(value: string): boolean {
    // Accepts international formats: +1234567890, 00441234567890, or plain digits
    return /^\+?[0-9\s\-().]{6,20}$/.test(value) && !this.looksLikeEmail(value);
  }

  /**
   * Returns the TypeORM `where` array for an OR query based on the configured mode.
   * Returns an empty array when the mode doesn't recognise the identifier type.
   */
  buildWhereConditions(identifier: string): Record<string, string>[] {
    const mode = this.getMode();
    const normalized = this.normalize(identifier);

    switch (mode) {
      case LoginIdentifierMode.USERNAME:
        return [{ login: normalized }];

      case LoginIdentifierMode.EMAIL:
        return [{ email: normalized.toLowerCase() }];

      case LoginIdentifierMode.MOBILE:
        return [{ mobileNumber: normalized }];

      case LoginIdentifierMode.EMAIL_MOBILE:
        return [{ email: normalized.toLowerCase() }, { mobileNumber: normalized }];

      case LoginIdentifierMode.USERNAME_EMAIL_MOBILE:
      default:
        return [{ login: normalized }, { email: normalized.toLowerCase() }, { mobileNumber: normalized }];
    }
  }
}
