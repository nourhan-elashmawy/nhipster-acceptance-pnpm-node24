export enum LoginIdentifierMode {
  USERNAME = 'username',
  EMAIL = 'email',
  MOBILE = 'mobile',
  USERNAME_EMAIL_MOBILE = 'username_email_mobile',
  EMAIL_MOBILE = 'email_mobile',
}

export const DEFAULT_LOGIN_IDENTIFIER_MODE = LoginIdentifierMode.USERNAME_EMAIL_MOBILE;

export const LOGIN_IDENTIFIER_MODE_CONFIG_KEY = 'jhipster.security.authentication.login-identifier-mode';
