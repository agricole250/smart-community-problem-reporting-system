import { Prisma } from '@prisma/client';

export function toJsonValue(value) {
  return JSON.parse(JSON.stringify(value, (_key, nestedValue) => {
    if (typeof nestedValue === 'bigint') {
      return Number(nestedValue);
    }

    if (nestedValue instanceof Prisma.Decimal) {
      return nestedValue.toNumber();
    }

    return nestedValue;
  }));
}

export function success(res, data = null, message = 'Request completed successfully.', status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data: toJsonValue(data),
  });
}

export function paginated(res, rows, page, perPage, total, message) {
  return res.json({
    success: true,
    message,
    data: toJsonValue(rows),
    meta: {
      current_page: page,
      last_page: Math.max(1, Math.ceil(total / perPage)),
      per_page: perPage,
      total,
    },
  });
}
