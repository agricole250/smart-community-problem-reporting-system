import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../lib/http-error.js';
import { success } from '../lib/response.js';
import { createdTimestamps, updatedTimestamp } from '../lib/timestamps.js';
import { userResource } from '../serializers/resources.js';

const userInclude = {
  role: true,
  department: { select: { id: true, name: true } },
};

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createAccessToken(prisma, user) {
  const token = randomBytes(40).toString('hex');
  const expiresAt = new Date(Date.now() + env.TOKEN_EXPIRATION_MINUTES * 60 * 1000);

  await prisma.personalAccessToken.create({
    data: {
      tokenableType: 'App\\Models\\User',
      tokenableId: user.id,
      name: 'scrs-client',
      token: hashToken(token),
      abilities: '["*"]',
      expiresAt,
      ...createdTimestamps(),
    },
  });

  return token;
}

function authPayload(user, token) {
  return {
    user: userResource(user),
    token,
    token_type: 'Bearer',
  };
}

export function createAuthController(prisma) {
  return {
    async register(req, res) {
      const { password, password_confirmation: _confirmation, ...data } = req.body;
      const citizenRole = await prisma.role.findUnique({ where: { slug: 'citizen' } });

      if (!citizenRole) {
        throw notFound('The citizen role is not configured.');
      }

      const user = await prisma.user.create({
        data: {
          fullName: data.full_name,
          email: data.email,
          phone: data.phone ?? null,
          password: await bcrypt.hash(password, 12),
          roleId: citizenRole.id,
          isActive: true,
          ...createdTimestamps(),
        },
        include: userInclude,
      });
      const token = await createAccessToken(prisma, user);

      return success(res, authPayload(user, token), 'Account registered successfully.', 201);
    },

    async login(req, res) {
      const user = await prisma.user.findUnique({
        where: { email: req.body.email },
        include: userInclude,
      });

      if (!user || !user.isActive || !(await bcrypt.compare(req.body.password, user.password))) {
        return res.status(401).json({
          success: false,
          message: 'The supplied credentials are invalid.',
        });
      }

      const token = await createAccessToken(prisma, user);

      return success(res, authPayload(user, token), 'Login successful.');
    },

    async logout(req, res) {
      await prisma.personalAccessToken.delete({ where: { id: req.accessToken.id } });

      return success(res, null, 'Current access token revoked.');
    },

    async profile(req, res) {
      return success(res, userResource(req.user), 'Profile retrieved successfully.');
    },

    async updateProfile(req, res) {
      const data = {};

      if (Object.hasOwn(req.body, 'full_name')) data.fullName = req.body.full_name;
      if (Object.hasOwn(req.body, 'email')) {
        data.email = req.body.email;
        if (req.body.email !== req.user.email) data.emailVerifiedAt = null;
      }
      if (Object.hasOwn(req.body, 'phone')) data.phone = req.body.phone;

      const user = await prisma.user.update({
        where: { id: req.user.id },
        data: { ...data, ...updatedTimestamp() },
        include: userInclude,
      });

      return success(res, userResource(user), 'Profile updated successfully.');
    },

    async changePassword(req, res) {
      if (!(await bcrypt.compare(req.body.current_password, req.user.password))) {
        throw badRequest('The current password is incorrect.', {
          current_password: ['The current password is incorrect.'],
        });
      }

      if (req.body.current_password === req.body.password) {
        throw badRequest('The new password must be different from the current password.', {
          password: ['The new password must be different from the current password.'],
        });
      }

      await prisma.$transaction([
        prisma.user.update({
          where: { id: req.user.id },
          data: { password: await bcrypt.hash(req.body.password, 12), ...updatedTimestamp() },
        }),
        prisma.personalAccessToken.deleteMany({
          where: {
            tokenableType: 'App\\Models\\User',
            tokenableId: req.user.id,
          },
        }),
      ]);

      return success(res, null, 'Password changed. Sign in again with your new password.');
    },
  };
}
