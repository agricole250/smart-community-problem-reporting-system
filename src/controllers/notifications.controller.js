import { notFound } from '../lib/http-error.js';
import { notificationResource } from '../serializers/resources.js';
import { paginated, success } from '../lib/response.js';
import { updatedTimestamp } from '../lib/timestamps.js';

function notificationId(value) {
  if (!/^[1-9]\d*$/.test(String(value))) {
    throw notFound('Notification not found.');
  }
  return BigInt(value);
}

export function createNotificationsController(prisma) {
  return {
    async list(req, res) {
      const query = req.validatedQuery ?? req.query;
      const page = query.page ?? 1;
      const perPage = query.per_page ?? 20;
      const skip = (page - 1) * perPage;
      const where = { userId: req.user.id };
      const [notifications, total] = await prisma.$transaction([
        prisma.userNotification.findMany({
          where,
          include: { report: { select: { id: true, reportCode: true } } },
          orderBy: { createdAt: 'desc' },
          skip,
          take: perPage,
        }),
        prisma.userNotification.count({ where }),
      ]);

      return paginated(
        res,
        notifications.map(notificationResource),
        page,
        perPage,
        total,
        'Notifications retrieved successfully.',
      );
    },

    async markRead(req, res) {
      const notification = await prisma.userNotification.findFirst({
        where: { id: notificationId(req.params.notification), userId: req.user.id },
      });
      if (!notification) throw notFound('Notification not found.');

      const updated = await prisma.userNotification.update({
        where: { id: notification.id },
        data: { readAt: notification.readAt ?? new Date(), ...updatedTimestamp() },
        include: { report: { select: { id: true, reportCode: true } } },
      });

      return success(res, notificationResource(updated), 'Notification marked as read.');
    },

    async markAllRead(req, res) {
      const result = await prisma.userNotification.updateMany({
        where: { userId: req.user.id, readAt: null },
        data: { readAt: new Date(), ...updatedTimestamp() },
      });

      return success(res, { updated: result.count }, 'All notifications marked as read.');
    },
  };
}
