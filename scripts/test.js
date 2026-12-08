const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const User = require('../models/User.model');
const OTP = require('../models/OTP.model');
const Order = require('../models/Order.model');
const Product = require('../models/Product.model');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth.middleware');
const { adminOnly } = require('../middleware/role.middleware');
const {
  updateProfileSchema,
  changePasswordSchema,
} = require('../validation/user.validation');
const {
  reviewSchema,
  searchProductsQuerySchema,
} = require('../validation/product.validation');
const authSchemas = require('../validation/auth.validation');
const { updateProfile, changePassword } = require('../controllers/user.controller');
const { generateOTP } = require('../utils/generateOTP');

const tests = [];
const test = (name, run) => tests.push({ name, run });
const apiBaseUrl = (process.env.API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');

const requestApi = async (path, options) => {
  let response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, options);
  } catch (error) {
    throw new Error(
      `Cannot reach the API at ${apiBaseUrl}. Start the server with "npm run dev" or set API_BASE_URL.`,
      { cause: error }
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('json')
    ? await response.json()
    : await response.text();
  return { response, body };
};

const createResponse = () => ({
  statusCode: undefined,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const createRequest = ({ body = {}, headers = {}, user } = {}) => ({
  body,
  headers,
  params: {},
  query: {},
  user,
});

const runValidation = (schema, body) => {
  const req = createRequest({ body });
  const res = createResponse();
  let continued = false;

  validate(schema)(req, res, () => {
    continued = true;
  });

  return { req, res, continued };
};

const withOverrides = async (target, overrides, run) => {
  const originals = new Map(
    Object.keys(overrides).map((key) => [key, target[key]])
  );
  Object.assign(target, overrides);

  try {
    return await run();
  } finally {
    for (const [key, value] of originals) target[key] = value;
  }
};

function loadSendEmailWithMock({ onConstruct = () => {}, send }) {
  const mailtrapPath = require.resolve('mailtrap');
  const mailtrapConfigPath = require.resolve('../config/mailtrap');
  const originalModules = new Map(
    [mailtrapPath, mailtrapConfigPath, emailPath]
      .map((path) => [path, require.cache[path]])
  );
  const originalMailtrapEnv = {
    MAILTRAP_API_TOKEN: process.env.MAILTRAP_API_TOKEN,
    MAILTRAP_SENDER_EMAIL: process.env.MAILTRAP_SENDER_EMAIL,
    MAILTRAP_SENDER_NAME: process.env.MAILTRAP_SENDER_NAME,
  };

  process.env.MAILTRAP_API_TOKEN = 'test-mailtrap-token';
  process.env.MAILTRAP_SENDER_EMAIL = 'sender@example.test';
  process.env.MAILTRAP_SENDER_NAME = 'Test Sender';
  require.cache[mailtrapPath] = {
    id: mailtrapPath,
    filename: mailtrapPath,
    loaded: true,
    exports: {
      MailtrapClient: class {
        constructor(options) {
          onConstruct(options);
          this.send = send;
        }
      },
    },
  };
  delete require.cache[mailtrapConfigPath];
  delete require.cache[emailPath];

  try {
    return require(emailPath);
  } finally {
    for (const [path, cachedModule] of originalModules) {
      if (cachedModule) require.cache[path] = cachedModule;
      else delete require.cache[path];
    }
    for (const [key, value] of Object.entries(originalMailtrapEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

const callMiddleware = async (middleware, req) => {
  const res = createResponse();
  let continued = false;
  let error;

  await middleware(req, res, (nextError) => {
    if (nextError) error = nextError;
    else continued = true;
  });

  return { req, res, continued, error };
};

const originalEnv = {
  JWT_SECRET: process.env.JWT_SECRET,
  MAILTRAP_API_TOKEN: process.env.MAILTRAP_API_TOKEN,
  MAILTRAP_SENDER_EMAIL: process.env.MAILTRAP_SENDER_EMAIL,
  MAILTRAP_SENDER_NAME: process.env.MAILTRAP_SENDER_NAME,
};
process.env.JWT_SECRET = 'local-test-secret';
process.env.MAILTRAP_API_TOKEN = 'test-mailtrap-token';
process.env.MAILTRAP_SENDER_EMAIL = 'sender@example.test';
process.env.MAILTRAP_SENDER_NAME = 'Test Sender';

test('running API responds to its health route', async () => {
  const { response, body } = await requestApi('/');
  assert.equal(response.status, 200);
  assert.match(body, /SEF Commerce API/);
});

test('running API rejects invalid auth payloads before database or email work', async () => {
  for (const [path, body] of [
    ['/auth/register/send-otp', {}],
    ['/auth/verify-otp', {}],
    ['/auth/login', {}],
  ]) {
    const { response } = await requestApi(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400, `${path} should reject an empty body`);
  }
});

test('running API protects the auth and user profile routes without a token', async () => {
  for (const [path, method, body] of [
    ['/auth/me', 'GET'],
    ['/users/profile', 'PATCH', {}],
    ['/users/change-password', 'PATCH', {}],
  ]) {
    const { response } = await requestApi(path, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    assert.equal(response.status, 401, `${method} ${path} should require authentication`);
  }
});

const userId = '507f1f77bcf86cd799439011';
const validAuthBodies = {
  registerSchema: {
    username: 'Test User',
    email: 'test@example.com',
    password: 'password123',
  },
  verifyOtpSchema: { email: 'test@example.com', otp: '123456' },
  loginSchema: { email: 'test@example.com', password: 'password123' },
  forgotPasswordSendOtpSchema: { email: 'test@example.com' },
  forgotPasswordVerifyOtpSchema: {
    email: 'test@example.com',
    otp: '123456',
    newPassword: 'newpassword123',
  },
};

const otpPath = require.resolve('../utils/generateOTP');
const emailPath = require.resolve('../utils/sendEmail');
const authControllerPath = require.resolve('../controllers/auth.controller');
const originalOtpModule = require.cache[otpPath];
const originalEmailModule = require.cache[emailPath];
const originalAuthControllerModule = require.cache[authControllerPath];

let sentEmail;
let generatedOtp = '042681';
require.cache[otpPath] = {
  id: otpPath,
  filename: otpPath,
  loaded: true,
  exports: { generateOTP: () => generatedOtp },
};
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: {
    sendEmail: async (message) => {
      sentEmail = message;
    },
  },
};
delete require.cache[authControllerPath];
const authController = require('../controllers/auth.controller');

if (originalOtpModule) require.cache[otpPath] = originalOtpModule;
else delete require.cache[otpPath];
if (originalEmailModule) require.cache[emailPath] = originalEmailModule;
else delete require.cache[emailPath];
if (originalAuthControllerModule) {
  require.cache[authControllerPath] = originalAuthControllerModule;
}

test('generateOTP returns six numeric characters', () => {
  for (let index = 0; index < 1000; index += 1) {
    assert.match(generateOTP(), /^\d{6}$/);
  }
});

test('sendEmail uses the configured Mailtrap sender and forwards message fields', async () => {
  let config;
  let message;
  const { sendEmail } = loadSendEmailWithMock({
    onConstruct: (options) => {
      config = options;
    },
    send: async (payload) => {
      message = payload;
      return { success: true };
    },
  });

  await sendEmail({
    to: ['recipient@example.test', 'second@example.test'],
    subject: 'Test',
    text: 'Plain text',
    html: '<p>Test</p>',
  });

  assert.deepEqual(config, { token: 'test-mailtrap-token' });
  assert.deepEqual(message.from, {
    email: 'sender@example.test',
    name: 'Test Sender',
  });
  assert.deepEqual(message.to, [
    { email: 'recipient@example.test' },
    { email: 'second@example.test' },
  ]);
  assert.equal(message.subject, 'Test');
  assert.equal(message.text, 'Plain text');
  assert.equal(message.html, '<p>Test</p>');
  assert.equal(message.category, 'SEF Commerce');
});

test('sendEmail propagates Mailtrap delivery failures', async () => {
  const deliveryError = new Error('Mailtrap API delivery failed');
  const { sendEmail } = loadSendEmailWithMock({
    send: async () => {
      throw deliveryError;
    },
  });

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(
      sendEmail({ to: 'recipient@example.test', subject: 'Test', html: '<p>Test</p>' }),
      deliveryError
    );
  } finally {
    console.error = originalConsoleError;
  }
});

test('all auth schemas accept valid payloads and reject invalid payloads', () => {
  for (const [name, schema] of Object.entries(authSchemas)) {
    assert.equal(typeof schema.validate, 'function', `${name} must be a Joi schema`);
    assert.equal(schema.validate(validAuthBodies[name]).error, undefined, name);
    assert.ok(schema.validate({}).error, `${name} must reject an empty body`);
  }

  assert.ok(authSchemas.verifyOtpSchema.validate({
    email: 'test@example.com',
    otp: '12x456',
  }).error);
  assert.ok(authSchemas.registerSchema.validate({
    ...validAuthBodies.registerSchema,
    password: 'short',
  }).error);
});

test('validate supports direct Joi schemas and section-based schemas', () => {
  const direct = runValidation(updateProfileSchema, { username: 'Valid User' });
  assert.equal(direct.continued, true);

  const sectionBased = runValidation(
    { body: authSchemas.verifyOtpSchema },
    validAuthBodies.verifyOtpSchema
  );
  assert.equal(sectionBased.continued, true);

  const invalid = runValidation(authSchemas.verifyOtpSchema, {
    email: 'test@example.com',
    otp: '123',
  });
  assert.equal(invalid.continued, false);
  assert.equal(invalid.res.statusCode, 400);
});

test('protect accepts a valid token and excludes the password', async () => {
  const { protect } = require('../middleware/auth.middleware');
  const user = { _id: userId, role: 'customer' };
  await withOverrides(User, {
    findById: () => ({
      select: async (fields) => {
        assert.equal(fields, '-password');
        return user;
      }
    }),
  }, async () => {
    const token = jwt.sign({ id: userId, role: 'customer' }, process.env.JWT_SECRET);
    const result = await callMiddleware(protect, createRequest({
      headers: { authorization: `Bearer ${token}` },
    }));

    assert.equal(result.continued, true);
    assert.equal(result.req.user, user);
    assert.equal(Object.hasOwn(result.req.user, 'password'), false);
  });
});

test('protect rejects missing, malformed, expired, invalid, and deleted-user tokens', async () => {
  const { protect } = require('../middleware/auth.middleware');
  const findById = (id) => ({
    select: async () => (id === userId ? { _id: userId } : null),
  });

  await withOverrides(User, { findById }, async () => {
    const cases = [
      [undefined, 'Not authorized, no token'],
      ['Bearer not-a-token', 'Invalid token'],
      [
        `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: -1 })}`,
        'Token has expired',
      ],
      [
        `Bearer ${jwt.sign({ id: 'invalid-id' }, process.env.JWT_SECRET)}`,
        'Invalid token',
      ],
      [
        `Bearer ${jwt.sign({ id: '507f191e810c19729de860ea' }, process.env.JWT_SECRET)}`,
        'The user belonging to this token no longer exists',
      ],
    ];

    for (const [authorization, message] of cases) {
      const result = await callMiddleware(
        protect,
        createRequest({ headers: authorization ? { authorization } : {} })
      );
      assert.equal(result.continued, false);
      assert.equal(result.res.statusCode, 401);
      assert.equal(result.res.body.message, message);
    }
  });
});

test('adminOnly denies customers and allows admins', () => {
  const customerResponse = createResponse();
  let customerContinued = false;
  adminOnly({ user: { role: 'customer' } }, customerResponse, () => {
    customerContinued = true;
  });
  assert.equal(customerResponse.statusCode, 403);
  assert.equal(customerContinued, false);

  let adminContinued = false;
  adminOnly({ user: { role: 'admin' } }, createResponse(), () => {
    adminContinued = true;
  });
  assert.equal(adminContinued, true);
});

test('registration stores a hashed OTP, sends it, and returns no secrets', async () => {
  let savedOtp;
  let emailSent;
  await withOverrides(User, {
    findOne: async () => null,
  }, async () => withOverrides(OTP, {
    deleteMany: async ({ email }) => assert.equal(email, 'test@example.com'),
    create: async (document) => {
      savedOtp = document;
      return { _id: 'otp-register' };
    },
  }, async () => {
    sentEmail = undefined;
    const result = await invokeController(authController.sendRegisterOTP, {
      email: ' Test@Example.com ',
      username: 'Test User',
      password: 'plain-registration-password',
      phone: '123456',
    });
    emailSent = sentEmail;

    assert.equal(result.res.statusCode, 200);
    assert.equal(savedOtp.email, 'test@example.com');
    assert.equal(savedOtp.userData.email, 'test@example.com');
    assert.equal(savedOtp.userData.password, 'plain-registration-password');
    assert.notEqual(savedOtp.otp, generatedOtp);
    assert.equal(await bcrypt.compare(generatedOtp, savedOtp.otp), true);
    assert.match(emailSent.html, new RegExp(generatedOtp));
    assert.equal(JSON.stringify(result.res.body).includes(generatedOtp), false);
    assert.equal(JSON.stringify(result.res.body).includes('plain-registration-password'), false);
  }));
});

test('registration rejects an existing email and removes OTP if email sending fails', async () => {
  await withOverrides(User, {
    findOne: async () => ({ _id: userId }),
  }, async () => {
    let otpCreated = false;
    await withOverrides(OTP, {
      deleteMany: async () => { },
      create: async () => {
        otpCreated = true;
        return { _id: 'should-not-exist' };
      },
    }, async () => {
      const result = await invokeController(authController.sendRegisterOTP, {
        email: 'test@example.com',
        username: 'Test User',
        password: 'password123',
      });
      assert.equal(result.res.statusCode, 409);
      assert.equal(otpCreated, false);
    });
  });

  await withOverrides(User, { findOne: async () => null }, async () => {
    let deletedId;
    let nextError;
    await withOverrides(OTP, {
      deleteMany: async () => { },
      create: async () => ({ _id: 'otp-failed-email' }),
      deleteOne: async ({ _id }) => {
        deletedId = _id;
      },
    }, async () => withAuthEmail(async (controller) => {
      await controller.sendRegisterOTP(
        createRequest({
          body: {
            email: 'test@example.com',
            username: 'Test User',
            password: 'password123',
          }
        }),
        createResponse(),
        (error) => { nextError = error; }
      );
    }));
    assert.equal(deletedId, 'otp-failed-email');
    assert.equal(nextError.message, 'mail failure');
  });
});

test('OTP verification creates a verified user and deletes the OTP', async () => {
  const otpHash = await bcrypt.hash('123456', 4);
  let createdUserData;
  let deletedId;

  await withOverrides(OTP, {
    findOne: async () => ({
      _id: 'otp-verified',
      email: 'test@example.com',
      otp: otpHash,
      expiresAt: new Date(Date.now() + 60_000),
      userData: { username: 'Test User', email: 'test@example.com', password: 'plain-password' },
    }),
    deleteOne: async ({ _id }) => { deletedId = _id; },
  }, async () => withOverrides(User, {
    findOne: async () => null,
    create: async (userData) => {
      createdUserData = userData;
      return {
        toObject: () => ({ ...userData, _id: userId, password: 'hashed-password' }),
      };
    },
  }, async () => {
    const result = await invokeController(authController.verifyRegisterOTP, {
      email: ' TEST@example.com ',
      otp: '123456',
    });

    assert.equal(result.res.statusCode, 201);
    assert.equal(createdUserData.isVerified, true);
    assert.equal(createdUserData.password, 'plain-password');
    assert.equal(deletedId, 'otp-verified');
    assert.equal(Object.hasOwn(result.res.body.user, 'password'), false);
  }));
});

test('OTP verification rejects missing, expired, and incorrect codes', async () => {
  const validOtpHash = await bcrypt.hash('123456', 4);
  const cases = [
    [null, '123456'],
    [{
      _id: 'expired',
      otp: validOtpHash,
      expiresAt: new Date(Date.now() - 1000),
      userData: { email: 'test@example.com' },
    }, '123456'],
    [{
      _id: 'wrong-code',
      otp: validOtpHash,
      expiresAt: new Date(Date.now() + 60_000),
      userData: { email: 'test@example.com' },
    }, '000000'],
  ];

  for (const [otpDocument, code] of cases) {
    await withOverrides(OTP, {
      findOne: async () => otpDocument,
      deleteOne: async () => { },
    }, async () => {
      const result = await invokeController(authController.verifyRegisterOTP, {
        email: 'test@example.com',
        otp: code,
      });
      assert.equal(result.res.statusCode, 400);
      assert.equal(result.res.body.message, 'Invalid or expired OTP');
    });
  }
});

test('OTP verification rejects an email registered during verification', async () => {
  const otpHash = await bcrypt.hash('123456', 4);
  await withOverrides(OTP, {
    findOne: async () => ({
      _id: 'otp-race',
      otp: otpHash,
      expiresAt: new Date(Date.now() + 60_000),
      userData: { email: 'test@example.com' },
    }),
  }, async () => withOverrides(User, {
    findOne: async () => ({ _id: userId }),
    create: async () => {
      throw new Error('Should not create a duplicate user');
    },
  }, async () => {
    const result = await invokeController(authController.verifyRegisterOTP, {
      email: 'test@example.com',
      otp: '123456',
    });
    assert.equal(result.res.statusCode, 409);
  }));
});

test('login returns a token without password and rejects invalid credentials', async () => {
  const safeUser = {
    _id: userId,
    role: 'customer',
    isVerified: true,
    toObject: () => ({ _id: userId, email: 'test@example.com', password: 'hash' }),
    comparePassword: async (password) => password === 'password123',
  };

  await withOverrides(User, {
    findOne: () => ({ select: async () => safeUser }),
  }, async () => {
    const success = await invokeController(authController.login, {
      email: ' TEST@example.com ',
      password: 'password123',
    });
    assert.equal(success.res.statusCode, 200);
    assert.ok(success.res.body.token);
    assert.equal(Object.hasOwn(success.res.body.user, 'password'), false);

    const rejected = await invokeController(authController.login, {
      email: 'test@example.com',
      password: 'wrong-password',
    });
    assert.equal(rejected.res.statusCode, 401);
  });
});

test('forgot-password OTP response does not disclose whether email exists', async () => {
  const responseMessages = [];
  for (const user of [null, { _id: userId }]) {
    await withOverrides(User, {
      findOne: async () => user,
    }, async () => withOverrides(OTP, {
      deleteMany: async () => { },
      create: async (document) => {
        assert.equal(typeof document.otp, 'string');
        assert.notEqual(document.otp, generatedOtp);
        return { _id: 'forgot-otp' };
      },
      deleteOne: async () => { },
    }, async () => {
      sentEmail = undefined;
      const result = await invokeController(authController.forgotPasswordSendOtp, {
        email: 'test@example.com',
      });
      assert.equal(result.res.statusCode, 200);
      responseMessages.push(result.res.body.message);
    }));
  }

  assert.equal(responseMessages[0], responseMessages[1]);
});

test('getMe and logout return safe successful responses', async () => {
  const currentUser = {
    toObject: () => ({
      _id: userId,
      email: 'test@example.com',
      password: 'hashed-password',
      resetPasswordToken: 'reset-token',
      resetPasswordExpire: new Date(),
    }),
  };
  const me = await invokeController(authController.getMe, {}, currentUser);
  assert.equal(me.res.statusCode, 200);
  assert.equal(Object.hasOwn(me.res.body.user, 'password'), false);
  assert.equal(Object.hasOwn(me.res.body.user, 'resetPasswordToken'), false);

  const logout = await invokeController(authController.logout, {});
  assert.equal(logout.res.statusCode, 200);
});

test('profile update rejects empty bodies, ignores protected fields, and omits password', async () => {
  const empty = runValidation(updateProfileSchema, {});
  assert.equal(empty.continued, false);
  assert.equal(empty.res.statusCode, 400);

  const validated = runValidation(updateProfileSchema, {
    username: 'Updated User',
    role: 'admin',
    email: 'attacker@example.com',
    password: 'attacker-password',
    isVerified: true,
  });
  assert.equal(validated.continued, true);
  assert.deepEqual(validated.req.body, { username: 'Updated User' });

  let update;
  let selectedFields;
  await withOverrides(User, {
    findByIdAndUpdate: (id, changes, options) => {
      update = { id, changes, options };
      return {
        select: async (fields) => {
          selectedFields = fields;
          return {
            _id: id,
            username: changes.$set.username,
            role: 'customer',
          };
        },
      };
    },
  }, async () => {
    const result = await invokeController(
      updateProfile,
      validated.req.body,
      { id: userId }
    );

    assert.equal(result.res.statusCode, 200);
    assert.equal(update.id, userId);
    assert.deepEqual(update.changes, { $set: { username: 'Updated User' } });
    assert.deepEqual(update.options, { new: true, runValidators: true });
    assert.equal(selectedFields, '-password');
    assert.equal(Object.hasOwn(result.res.body.data, 'password'), false);
  });
});

test('profile schema rejects non-URL avatars and invalid phone numbers', () => {
  assert.ok(updateProfileSchema.validate({ avatar: 'not-a-url' }).error);
  assert.ok(updateProfileSchema.validate({ phone: 'abc' }).error);
});

test('change-password validates input and handles incorrect, repeated, and successful changes', async () => {
  assert.ok(changePasswordSchema.validate({ currentPassword: 'old-password' }).error);
  assert.ok(changePasswordSchema.validate({
    currentPassword: 'old-password',
    newPassword: 'short',
  }).error);
  assert.equal(changePasswordSchema.validate({
    currentPassword: 'old-password',
    newPassword: 'new-password',
  }).error, undefined);

  const makeUser = (matchesCurrentPassword) => ({
    password: 'stored-hash',
    comparePassword: async (password) => (
      password === 'old-password' && matchesCurrentPassword
    ),
    save: async function () {
      this.saved = true;
    },
  });

  await withOverrides(User, {
    findById: (id) => ({
      select: async (fields) => {
        assert.equal(id, userId);
        assert.equal(fields, '+password');
        return makeUser(false);
      },
    }),
  }, async () => {
    const result = await invokeController(changePassword, {
      currentPassword: 'wrong-password',
      newPassword: 'new-password',
    }, { _id: userId });
    assert.equal(result.res.statusCode, 400);
    assert.equal(result.res.body.message, 'Current password is incorrect');
  });

  await withOverrides(User, {
    findById: () => ({
      select: async () => makeUser(true),
    }),
  }, async () => {
    const result = await invokeController(changePassword, {
      currentPassword: 'old-password',
      newPassword: 'old-password',
    }, { _id: userId });
    assert.equal(result.res.statusCode, 400);
  });

  const user = new User({
    _id: userId,
    username: 'Test User',
    email: 'test@example.com',
    password: 'old-password',
    role: 'customer',
    isVerified: true,
  });
  user.save = async function () {
    await User.schema.s.hooks.execPre('save', this);
    this.saved = true;
  };
  await user.save();

  await withOverrides(User, {
    findById: () => ({ select: async () => user }),
    findOne: () => ({ select: async () => user }),
  }, async () => {
    const result = await invokeController(changePassword, {
      currentPassword: 'old-password',
      newPassword: 'new-password',
    }, { _id: userId });
    assert.equal(result.res.statusCode, 200);
    assert.equal(result.res.body.message, 'Password changed successfully');
    assert.equal(user.saved, true);
    assert.equal(await bcrypt.compare('new-password', user.password), true);
    assert.equal(await bcrypt.compare('old-password', user.password), false);

    const login = await invokeController(authController.login, {
      email: 'test@example.com',
      password: 'new-password',
    });
    assert.equal(login.res.statusCode, 200);
    assert.ok(login.res.body.token);

    const oldPasswordLogin = await invokeController(authController.login, {
      email: 'test@example.com',
      password: 'old-password',
    });
    assert.equal(oldPasswordLogin.res.statusCode, 401);
  });
});

test('customer order list filters to the owner, status, and newest-first pagination', async () => {
  const orderController = loadOrderController(async () => { });
  const orders = [{ _id: 'order-1' }];
  const calls = {};
  const query = {
    sort(value) {
      calls.sort = value;
      return this;
    },
    skip(value) {
      calls.skip = value;
      return this;
    },
    limit(value) {
      calls.limit = value;
      return this;
    },
    lean: async () => orders,
  };

  await withOverrides(Order, {
    find: (filter) => {
      calls.filter = filter;
      return query;
    },
    countDocuments: async (filter) => {
      calls.countFilter = filter;
      return 21;
    },
  }, async () => {
    const result = await invokeRequestHandler(orderController.getMyOrders, {
      query: { page: '2', limit: '10', status: 'pending' },
      user: { _id: userId },
    });

    assert.equal(result.res.statusCode, 200);
    assert.deepEqual(result.res.body, { orders, page: 2, pages: 3, total: 21 });
    assert.deepEqual(calls.filter, { user: userId, status: 'pending' });
    assert.deepEqual(calls.countFilter, calls.filter);
    assert.deepEqual(calls.sort, { createdAt: -1 });
    assert.equal(calls.skip, 10);
    assert.equal(calls.limit, 10);
  });
});

test('customer order detail returns 404 for another owner and 400 for invalid ids', async () => {
  const orderController = loadOrderController(async () => { });
  await withOverrides(Order, {
    findOne: (filter) => ({
      lean: async () => {
        assert.deepEqual(filter, {
          _id: '507f1f77bcf86cd799439012',
          user: userId,
        });
        return null;
      },
    }),
  }, async () => {
    await assert.rejects(
      invokeRequestHandler(orderController.getMyOrderById, {
        params: { id: '507f1f77bcf86cd799439012' },
        user: { _id: userId },
      }),
      (error) => error.statusCode === 404
    );
    await assert.rejects(
      invokeRequestHandler(orderController.getMyOrderById, {
        params: { id: 'invalid-id' },
        user: { _id: userId },
      }),
      (error) => error.statusCode === 400
    );
  });
});

test('customer cancellation restores stock and commits status before sending email', async () => {
  let committed = false;
  let emailSent = false;
  let savedOptions;
  let stockOperations;
  const session = {
    withTransaction: async (callback) => {
      await callback();
      committed = true;
    },
    endSession: async () => { },
  };
  const order = {
    user: userId,
    status: 'pending',
    items: [
      { product: 'product-1', quantity: 2 },
      { product: 'product-2', quantity: 1 },
    ],
    save: async (options) => {
      savedOptions = options;
    },
  };
  const orderController = loadOrderController(async (emailedOrder, emailedUser) => {
    assert.equal(committed, true);
    assert.equal(emailedOrder, order);
    assert.equal(emailedUser._id, userId);
    emailSent = true;
  });

  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Order, {
    findOne: (filter) => ({
      session: (providedSession) => {
        assert.equal(providedSession, session);
        assert.deepEqual(filter, {
          _id: '507f1f77bcf86cd799439012',
          user: userId,
        });
        return Promise.resolve(order);
      },
    }),
  }, async () => withOverrides(Product, {
    bulkWrite: async (operations, options) => {
      stockOperations = operations;
      assert.equal(options.session, session);
    },
  }, async () => {
    const result = await invokeRequestHandler(orderController.cancelMyOrder, {
      params: { id: '507f1f77bcf86cd799439012' },
      user: { _id: userId },
    });

    assert.equal(result.res.statusCode, 200);
    assert.equal(order.status, 'cancelled');
    assert.ok(order.cancelledAt instanceof Date);
    assert.equal(savedOptions.session, session);
    assert.deepEqual(stockOperations.map((operation) => operation.updateOne.update), [
      { $inc: { stock: 2 } },
      { $inc: { stock: 1 } },
    ]);
    assert.equal(emailSent, true);
  })));
});

test('customer cannot cancel an order outside pending or confirmed status', async () => {
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => { },
  };
  const orderController = loadOrderController(async () => { });
  const order = {
    status: 'shipped',
    items: [{ product: 'product-1', quantity: 1 }],
    save: async () => {
      throw new Error('Shipped order must not be saved');
    },
  };

  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Order, {
    findOne: () => ({ session: async () => order }),
  }, async () => withOverrides(Product, {
    bulkWrite: async () => {
      throw new Error('Shipped order stock must not be restored');
    },
  }, async () => {
    await assert.rejects(
      invokeRequestHandler(orderController.cancelMyOrder, {
        params: { id: '507f1f77bcf86cd799439012' },
        user: { _id: userId },
      }),
      (error) => error.statusCode === 400
    );
    assert.equal(order.status, 'shipped');
  })));
});

test('product search combines active, text, category, tag, and price filters', async () => {
  const productController = require('../controllers/product.controller');
  const products = [{ _id: 'product-1' }];
  const calls = {};
  const query = {
    sort(value) {
      calls.sort = value;
      return this;
    },
    skip(value) {
      calls.skip = value;
      return this;
    },
    limit(value) {
      calls.limit = value;
      return Promise.resolve(products);
    },
  };

  await withOverrides(Product, {
    find: (filter, projection) => {
      calls.filter = filter;
      calls.projection = projection;
      return query;
    },
    countDocuments: async (filter) => {
      calls.countFilter = filter;
      return 1;
    },
  }, async () => {
    const result = await invokeRequestHandler(productController.searchProducts, {
      query: {
        q: 'shoe',
        category: 'footwear',
        brand: 'Acme',
        tags: 'sale,new',
        minPrice: 20,
        maxPrice: 80,
        page: 2,
        limit: 5,
      },
    });

    assert.equal(result.res.statusCode, 200);
    assert.deepEqual(result.res.body, { products, page: 2, pages: 1, total: 1 });
    assert.equal(calls.filter.isActive, true);
    assert.deepEqual(calls.filter.$text, { $search: 'shoe' });
    assert.equal(calls.filter.category, 'footwear');
    assert.equal(calls.filter.price.$gte, 20);
    assert.equal(calls.filter.price.$lte, 80);
    assert.equal(calls.filter.brand.test('acme'), true);
    assert.equal(calls.filter.tags.$in.length, 2);
    assert.deepEqual(calls.sort, { score: { $meta: 'textScore' }, _id: 1 });
    assert.equal(calls.skip, 5);
    assert.deepEqual(calls.countFilter, calls.filter);
  });
});

test('product review validation requires an integer rating from 1 to 5', () => {
  assert.equal(reviewSchema.validate({ rating: 5, comment: 'Good' }).error, undefined);
  assert.ok(reviewSchema.validate({ rating: 0 }).error);
  assert.ok(reviewSchema.validate({ rating: 6 }).error);
  assert.ok(reviewSchema.validate({ rating: 2.5 }).error);

  const validatedQuery = runValidation(searchProductsQuerySchema, {});
  assert.equal(validatedQuery.continued, true);
  assert.equal(validatedQuery.req.query.page, 1);
  assert.equal(validatedQuery.req.query.limit, 10);
});

test('adding a product review recalculates and saves the rating within a transaction', async () => {
  const productController = require('../controllers/product.controller');
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => { },
  };
  const product = makeReviewProduct();
  let savedSession;

  product.save = async ({ session: saveSession }) => {
    savedSession = saveSession;
  };

  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Product, {
    findById: () => ({ session: async () => product }),
  }, async () => {
    const result = await invokeRequestHandler(productController.addReview, {
      params: { id: '507f1f77bcf86cd799439012' },
      body: { rating: 4, comment: 'Works well' },
      user: { _id: userId },
    });

    assert.equal(result.res.statusCode, 201);
    assert.equal(product.reviews.length, 1);
    assert.equal(product.reviews[0].user, userId);
    assert.equal(product.averageRating, 4);
    assert.equal(product.numReviews, 1);
    assert.equal(savedSession, session);
  }));
});

test('duplicate product reviews return 400 without saving', async () => {
  const productController = require('../controllers/product.controller');
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => { },
  };
  const product = makeReviewProduct([{ user: userId, rating: 4 }]);

  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Product, {
    findById: () => ({ session: async () => product }),
  }, async () => {
    await assert.rejects(
      invokeRequestHandler(productController.addReview, {
        params: { id: '507f1f77bcf86cd799439012' },
        body: { rating: 5 },
        user: { _id: userId },
      }),
      (error) => error.statusCode === 400
    );
    assert.equal(product.reviews.length, 1);
  }));
});

test('review owner restrictions and product review listing are enforced', async () => {
  const productController = require('../controllers/product.controller');
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => { },
  };
  const product = makeReviewProduct([{ _id: 'review-1', user: 'another-user', rating: 3 }]);
  product.reviews.id = (id) => product.reviews.find((review) => review._id === id);
  product.reviews.pull = (id) => {
    product.reviews = product.reviews.filter((review) => review._id !== id);
  };

  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Product, {
    findById: () => ({ session: async () => product }),
  }, async () => {
    await assert.rejects(
      invokeRequestHandler(productController.deleteReview, {
        params: { id: 'product-1', rid: 'review-1' },
        user: { _id: userId, role: 'customer' },
      }),
      (error) => error.statusCode === 403
    );
  }));

  let savedSession;
  const adminProduct = makeReviewProduct([{ _id: 'review-2', user: 'another-user', rating: 3 }]);
  adminProduct.reviews.id = (id) => adminProduct.reviews.find((review) => review._id === id);
  adminProduct.reviews.pull = (id) => {
    adminProduct.reviews = adminProduct.reviews.filter((review) => review._id !== id);
  };
  adminProduct.save = async ({ session: saveSession }) => {
    savedSession = saveSession;
  };
  await withOverrides(mongoose, {
    startSession: async () => session,
  }, async () => withOverrides(Product, {
    findById: () => ({ session: async () => adminProduct }),
  }, async () => {
    const result = await invokeRequestHandler(productController.deleteReview, {
      params: { id: 'product-1', rid: 'review-2' },
      user: { _id: userId, role: 'admin' },
    });
    assert.equal(result.res.statusCode, 200);
    assert.equal(adminProduct.averageRating, 0);
    assert.equal(adminProduct.numReviews, 0);
    assert.equal(savedSession, session);
  }));

  const newestFirst = [
    { _id: 'new', createdAt: new Date('2026-01-02') },
    { _id: 'old', createdAt: new Date('2026-01-01') },
  ];
  let populatedFields;
  await withOverrides(Product, {
    findOne: (filter) => {
      assert.deepEqual(filter, { _id: 'product-1', isActive: true });
      return {
        select() {
          return this;
        },
        populate(path, fields) {
          populatedFields = { path, fields };
          return Promise.resolve({
            reviews: [...newestFirst].reverse(),
            averageRating: 4,
            numReviews: 2,
          });
        },
      };
    },
  }, async () => {
    const result = await invokeRequestHandler(productController.getProductReviews, {
      params: { id: 'product-1' },
    });
    assert.equal(result.res.statusCode, 200);
    assert.deepEqual(result.res.body.reviews.map((review) => review._id), ['new', 'old']);
    assert.deepEqual(populatedFields, { path: 'reviews.user', fields: 'username avatar' });
  });
});

test('routes load and expose the protected profile and auth endpoints', () => {
  const userRouter = require('../routes/user.routes');
  const productRouter = require('../routes/product.routes');
  const orderRouter = require('../routes/order.routes');
  const authRouter = require('../routes/auth.routes');
  const userPaths = userRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => layer.route.path);
  const authPaths = authRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => layer.route.path);
  const orderRoutes = orderRouter.stack.filter((layer) => layer.route);
  const orderPaths = orderRoutes.map((layer) => layer.route.path);
  const productRoutes = productRouter.stack.filter((layer) => layer.route);
  const productPaths = productRoutes.map((layer) => layer.route.path);

  assert.ok(userPaths.includes('/profile'));
  assert.ok(userPaths.includes('/change-password'));
  assert.ok(
    userPaths.indexOf('/change-password') < userPaths.indexOf('/:id'),
    'change-password should be registered before dynamic user-id routes'
  );
  const changePasswordRoute = userRouter.stack.find(
    (layer) => layer.route?.path === '/change-password'
  );
  assert.ok(changePasswordRoute.route.stack.some((layer) => layer.handle === protect));
  assert.ok(userPaths.indexOf('/profile') < userPaths.indexOf('/:id/role'));
  assert.ok(orderPaths.includes('/my'));
  assert.ok(orderPaths.includes('/my/:id'));
  assert.ok(orderPaths.includes('/my/:id/cancel'));
  const dynamicOrderPathIndex = orderPaths.indexOf('/:id');
  if (dynamicOrderPathIndex !== -1) {
    assert.ok(orderPaths.indexOf('/my') < dynamicOrderPathIndex);
  }
  for (const path of ['/my', '/my/:id', '/my/:id/cancel']) {
    const route = orderRoutes.find((layer) => layer.route.path === path);
    assert.ok(route.route.stack.some((layer) => layer.handle === protect));
  }
  assert.ok(productPaths.includes('/search'));
  assert.ok(productPaths.includes('/:id/reviews'));
  assert.ok(productPaths.includes('/:id/reviews/:rid'));
  assert.ok(productPaths.indexOf('/search') < productPaths.indexOf('/:id/reviews'));
  assert.ok(productPaths.indexOf('/search') < productPaths.indexOf('/:id'));
  for (const path of ['/:id/reviews', '/:id/reviews/:rid']) {
    const route = productRoutes.find((layer) => layer.route.path === path);
    if (path.includes('rid')) assert.ok(route.route.stack.some((layer) => layer.handle === protect));
  }
  const addReviewRoute = productRoutes.find(
    (layer) => layer.route.path === '/:id/reviews' && layer.route.methods.post
  );
  assert.ok(addReviewRoute.route.stack.some((layer) => layer.handle === protect));
  assert.ok(authPaths.includes('/register/send-otp'));
  assert.ok(authPaths.includes('/verify-otp'));
  assert.ok(authPaths.includes('/me'));
});

async function invokeController(controller, body, user) {
  return invokeRequestHandler(controller, { body, user });
}

async function invokeRequestHandler(controller, {
  body = {},
  params = {},
  query = {},
  user,
} = {}) {
  const req = { body, params, query, user };
  const res = createResponse();
  let nextError;
  await controller(req, res, (error) => {
    nextError = error;
  });
  if (nextError) throw nextError;
  return { req, res };
}

function loadOrderController(sendOrderStatusEmail) {
  const controllerPath = require.resolve('../controllers/order.controller');
  const emailModulePath = require.resolve('../utils/sendEmail');
  const originalControllerModule = require.cache[controllerPath];
  const originalEmailModule = require.cache[emailModulePath];

  require.cache[emailModulePath] = {
    id: emailModulePath,
    filename: emailModulePath,
    loaded: true,
    exports: { sendOrderStatusEmail },
  };
  delete require.cache[controllerPath];

  const controller = require('../controllers/order.controller');

  if (originalEmailModule) require.cache[emailModulePath] = originalEmailModule;
  else delete require.cache[emailModulePath];
  if (originalControllerModule) require.cache[controllerPath] = originalControllerModule;
  else delete require.cache[controllerPath];

  return controller;
}

function makeReviewProduct(reviews = []) {
  return {
    reviews: [...reviews],
    averageRating: 0,
    numReviews: 0,
    calcAverageRating() {
      Product.schema.methods.calcAverageRating.call(this);
    },
    save: async () => { },
  };
}

async function withAuthEmail(run) {
  const currentEmail = require.cache[emailPath];
  require.cache[emailPath] = {
    id: emailPath,
    filename: emailPath,
    loaded: true,
    exports: {
      sendEmail: async () => {
        throw new Error('mail failure');
      },
    },
  };

  const controllerCache = require.cache[authControllerPath];
  delete require.cache[authControllerPath];
  const testController = require('../controllers/auth.controller');

  try {
    await run(testController);
  } finally {
    require.cache[emailPath] = currentEmail;
    if (controllerCache) require.cache[authControllerPath] = controllerCache;
    else delete require.cache[authControllerPath];
  }
}

async function main() {
  let failures = 0;

  try {
    for (const { name, run } of tests) {
      try {
        await run();
        console.log(`PASS ${name}`);
      } catch (error) {
        failures += 1;
        console.error(`FAIL ${name}`);
        console.error(error);
      }
    }
  } finally {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }

  console.log(`\n${tests.length - failures}/${tests.length} tests passed.`);
  if (failures) process.exitCode = 1;
}

main();
