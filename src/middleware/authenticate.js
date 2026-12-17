import { createHash } from 'node:crypto';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../lib/http-error.js';
import { updatedTimestamp } from '../lib/timestamps.js';

const tokenableType = 'App\\Models\\User';

export function authenticate(prisma) {
  return async (req, _res, next) => {
    const authorization = req.get('authorization');
    const match = authorization?.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      throw unauthorized();
    }

    const token = match[1].trim();
    const separator = token.indexOf('|');
    const tokenId = separator > 0 ? token.slice(0, separator) : null;
    if (tokenId && !/^[1-9]\d*$/.test(tokenId)) {
      throw unauthorized();
    }
    const secret = separator > 0 ? token.slice(separator + 1) : token;
    const tokenHash = createHash('sha256').update(secret).digest('hex');
    const accessToken = await prisma.personalAccessToken.findFirst({
      where: {
        token: tokenHash,
        tokenableType,
        ...(tokenId ? { id: BigInt(tokenId) } : {}),
      },
    });

    const now = new Date();
    const ageExpiry = accessToken?.createdAt
      ? new Date(accessToken.createdAt.getTime() + env.TOKEN_EXPIRATION_MINUTES * 60 * 1000)
      : null;
    if (
      !accessToken
      || (accessToken.expiresAt && accessToken.expiresAt <= now)
      || (ageExpiry && ageExpiry <= now)
    ) {
      throw unauthorized();
    }

    const user = await prisma.user.findUnique({
      where: { id: accessToken.tokenableId },
      include: { role: true, department: true },
    });

    if (!user) {
      throw unauthorized();
    }
    if (!user.isActive) {
      throw forbidden('This account is inactive.');
    }

    req.user = user;
    req.accessToken = accessToken;
    await prisma.personalAccessToken.update({
      where: { id: accessToken.id },
      data: { lastUsedAt: new Date(), ...updatedTimestamp() },
    });
    next();
  };
}

export function optionalAuthenticate(prisma) {
  const requiredAuthentication = authenticate(prisma);

  return (req, res, next) => {
    if (!req.get('authorization')) {
      next();
      return;
    }

    return requiredAuthentication(req, res, next);
  };
}
