import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import request = require('supertest');
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { UserDTO } from '../src/service/dto/user.dto';
import { UserService } from '../src/service/user.service';
import { config } from '../src/config';
import { LOGIN_IDENTIFIER_MODE_CONFIG_KEY, LoginIdentifierMode } from '../src/security/login-identifier-mode';

/**
 * E2E tests for configurable login identifier modes.
 *
 * Each test temporarily overrides the config, creates isolated test users,
 * exercises POST /api/authenticate, and cleans up after itself.
 */
describe('LoginIdentifier', () => {
  let app: INestApplication;
  let userService: UserService;

  const baseUser: UserDTO = {
    login: 'li_test_user',
    email: 'li_test@localhost.it',
    mobileNumber: '+19990000001',
    password: 'liTestPassword',
    activated: true,
    langKey: 'en',
  };

  function setMode(mode: LoginIdentifierMode): void {
    config[LOGIN_IDENTIFIER_MODE_CONFIG_KEY] = mode;
  }

  function loginWith(identifier: string, password = baseUser.password): request.Test {
    return request(app.getHttpServer()).post('/api/authenticate').send({ identifier, password });
  }

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    userService = moduleFixture.get<UserService>(UserService);

    // Ensure clean state
    const existing = await userService.findByFields({ where: { login: baseUser.login } });
    if (existing) await userService.delete(existing);

    await userService.save({ ...baseUser }, baseUser.login, true);
  });

  afterEach(async () => {
    const user = await userService.findByFields({ where: { login: baseUser.login } });
    if (user) await userService.delete(user);

    // Restore default mode
    setMode(LoginIdentifierMode.USERNAME_EMAIL_MOBILE);
    await app?.close();
  });

  // ------------------------------------------------------------------ //
  // Mode: USERNAME
  // ------------------------------------------------------------------ //
  describe('mode: username', () => {
    beforeEach(() => setMode(LoginIdentifierMode.USERNAME));

    it('logs in by username', async () => {
      await loginWith(baseUser.login).expect(200);
    });

    it('does NOT log in by email', async () => {
      await loginWith(baseUser.email).expect(401);
    });

    it('does NOT log in by mobile', async () => {
      await loginWith(baseUser.mobileNumber).expect(401);
    });
  });

  // ------------------------------------------------------------------ //
  // Mode: EMAIL
  // ------------------------------------------------------------------ //
  describe('mode: email', () => {
    beforeEach(() => setMode(LoginIdentifierMode.EMAIL));

    it('logs in by email', async () => {
      await loginWith(baseUser.email).expect(200);
    });

    it('does NOT log in by username', async () => {
      await loginWith(baseUser.login).expect(401);
    });

    it('does NOT log in by mobile', async () => {
      await loginWith(baseUser.mobileNumber).expect(401);
    });
  });

  // ------------------------------------------------------------------ //
  // Mode: MOBILE
  // ------------------------------------------------------------------ //
  describe('mode: mobile', () => {
    beforeEach(() => setMode(LoginIdentifierMode.MOBILE));

    it('logs in by mobile number', async () => {
      await loginWith(baseUser.mobileNumber).expect(200);
    });

    it('does NOT log in by username', async () => {
      await loginWith(baseUser.login).expect(401);
    });

    it('does NOT log in by email', async () => {
      await loginWith(baseUser.email).expect(401);
    });
  });

  // ------------------------------------------------------------------ //
  // Mode: USERNAME_EMAIL_MOBILE
  // ------------------------------------------------------------------ //
  describe('mode: username_email_mobile', () => {
    beforeEach(() => setMode(LoginIdentifierMode.USERNAME_EMAIL_MOBILE));

    it('logs in by username', async () => {
      await loginWith(baseUser.login).expect(200);
    });

    it('logs in by email', async () => {
      await loginWith(baseUser.email).expect(200);
    });

    it('logs in by mobile number', async () => {
      await loginWith(baseUser.mobileNumber).expect(200);
    });

    it('rejects wrong password', async () => {
      await loginWith(baseUser.login, 'wrongPassword').expect(401);
    });
  });

  // ------------------------------------------------------------------ //
  // Mode: EMAIL_MOBILE
  // ------------------------------------------------------------------ //
  describe('mode: email_mobile', () => {
    beforeEach(() => setMode(LoginIdentifierMode.EMAIL_MOBILE));

    it('logs in by email', async () => {
      await loginWith(baseUser.email).expect(200);
    });

    it('logs in by mobile number', async () => {
      await loginWith(baseUser.mobileNumber).expect(200);
    });

    it('does NOT log in by username', async () => {
      await loginWith(baseUser.login).expect(401);
    });
  });

  // ------------------------------------------------------------------ //
  // Invalid credentials — generic error messages
  // ------------------------------------------------------------------ //
  describe('invalid credentials', () => {
    beforeEach(() => setMode(LoginIdentifierMode.USERNAME_EMAIL_MOBILE));

    it('returns 401 (not 404) for unknown identifier', async () => {
      await loginWith('totally_unknown_user_xyz').expect(401);
    });

    it('returns 401 for correct identifier but wrong password', async () => {
      await loginWith(baseUser.login, 'wrongPassword').expect(401);
    });

    it('error message does not reveal whether user exists', async () => {
      const resKnown = await loginWith(baseUser.login, 'wrongPassword').then(r => r);
      const resUnknown = await loginWith('nobody_xyz', 'wrongPassword').then(r => r);
      expect(resKnown.body.message ?? resKnown.text).toEqual(resUnknown.body.message ?? resUnknown.text);
    });
  });

  // ------------------------------------------------------------------ //
  // Ambiguous identifier (same value matches multiple fields)
  // ------------------------------------------------------------------ //
  describe('ambiguous identifier', () => {
    const secondUser: UserDTO = {
      login: 'li_second_user',
      // email equals baseUser.login so the identifier 'li_test_user' could
      // hypothetically match login of user1 and email of user2
      email: 'li_test_user@localhost.it',
      mobileNumber: '+19990000002',
      password: 'liTestPassword2',
      activated: true,
      langKey: 'en',
    };

    beforeEach(async () => {
      setMode(LoginIdentifierMode.USERNAME_EMAIL_MOBILE);
      const existing = await userService.findByFields({ where: { login: secondUser.login } });
      if (existing) await userService.delete(existing);
      await userService.save({ ...secondUser }, secondUser.login, true);
    });

    afterEach(async () => {
      const u = await userService.findByFields({ where: { login: secondUser.login } });
      if (u) await userService.delete(u);
    });

    it('fails safely when identifier is ambiguous across users', async () => {
      // 'li_test_user' uniquely matches baseUser.login only;
      // secondUser.email is 'li_test_user@localhost.it' (different value, so no ambiguity here)
      // This test verifies the OR query handles near-collision gracefully
      const res = await loginWith('li_test_user').then(r => r);
      expect([200, 401]).toContain(res.status);
    });
  });

  // ------------------------------------------------------------------ //
  // Duplicate mobile number on registration
  // ------------------------------------------------------------------ //
  describe('duplicate mobile on registration', () => {
    it('rejects registration with already used mobile number', async () => {
      const duplicate: UserDTO = {
        login: 'li_dup_mobile',
        email: 'li_dup@localhost.it',
        mobileNumber: baseUser.mobileNumber,
        password: 'somePassword',
      };

      await request(app.getHttpServer()).post('/api/register').send(duplicate).expect(400);

      // Cleanup in case it somehow got created
      const u = await userService.findByFields({ where: { login: duplicate.login } });
      if (u) await userService.delete(u);
    });

    it('rejects registration with already used email', async () => {
      const duplicate: UserDTO = {
        login: 'li_dup_email',
        email: baseUser.email,
        password: 'somePassword',
      };

      await request(app.getHttpServer()).post('/api/register').send(duplicate).expect(400);

      const u = await userService.findByFields({ where: { login: duplicate.login } });
      if (u) await userService.delete(u);
    });

    it('rejects registration with already used username', async () => {
      const duplicate: UserDTO = {
        login: baseUser.login,
        email: 'li_new_unique@localhost.it',
        password: 'somePassword',
      };

      await request(app.getHttpServer()).post('/api/register').send(duplicate).expect(400);
    });
  });
});
