import { badRequest, notFound } from '../lib/http-error.js';
import { createdTimestamps, updatedTimestamp } from '../lib/timestamps.js';

const transitions = {
  submitted: ['under_review', 'rejected'],
  under_review: ['in_progress', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: ['reopened'],
  rejected: ['reopened'],
  reopened: ['under_review', 'in_progress', 'rejected'],
};

const statusLabels = {
  submitted: 'Submitted',
  under_review: 'Under review',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
  reopened: 'Reopened',
};

async function notifyDepartment(tx, departmentId, reportId, type, message) {
  const recipients = await tx.user.findMany({
    where: {
      departmentId,
      isActive: true,
      role: { slug: { in: ['department_manager', 'department_staff'] } },
    },
    select: { id: true },
  });

  if (recipients.length > 0) {
    const timestamps = createdTimestamps();
    await tx.userNotification.createMany({
      data: recipients.map(({ id }) => ({
        userId: id,
        reportId,
        type,
        message,
        ...timestamps,
      })),
    });
  }
}

async function notifyCitizen(tx, report, type, message) {
  const timestamps = createdTimestamps();
  await tx.userNotification.create({
    data: {
      userId: report.citizenId,
      reportId: report.id,
      type,
      message,
      ...timestamps,
    },
  });
}

export async function assignReportInTransaction(tx, report, actor, department, assignee = null) {
  await tx.reportAssignment.updateMany({
    where: { reportId: report.id, assignmentStatus: 'active' },
    data: { assignmentStatus: 'transferred', ...updatedTimestamp() },
  });

  const assignment = await tx.reportAssignment.create({
    data: {
      reportId: report.id,
      departmentId: department.id,
      assignedTo: assignee?.id ?? null,
      assignedBy: actor.id,
      assignedAt: new Date(),
      assignmentStatus: 'active',
      ...createdTimestamps(),
    },
  });
  const message = `Report ${report.reportCode} has been assigned to ${department.name}.`;

  await notifyDepartment(tx, department.id, report.id, 'report_assigned', message);
  await notifyCitizen(tx, report, 'report_assigned', message);

  return assignment;
}

export async function assignReport(prisma, report, actor, department, assignee = null) {
  return prisma.$transaction((tx) => (
    assignReportInTransaction(tx, report, actor, department, assignee)
  ));
}

export async function transitionReport(prisma, reportId, actor, nextStatus, remarks) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM reports WHERE id = ${reportId} FOR UPDATE`;
    const report = await tx.report.findUnique({ where: { id: reportId } });

    if (!report) {
      throw notFound('Report not found.');
    }

    if (!transitions[report.status]?.includes(nextStatus)) {
      throw badRequest(`A report cannot move from ${statusLabels[report.status]} to ${statusLabels[nextStatus]}.`, {
        status: [`A report cannot move from ${statusLabels[report.status]} to ${statusLabels[nextStatus]}.`],
      });
    }

    await tx.report.update({
      where: { id: reportId },
      data: { status: nextStatus, ...updatedTimestamp() },
    });
    await tx.statusHistory.create({
      data: {
        reportId,
        previousStatus: report.status,
        newStatus: nextStatus,
        changedBy: actor.id,
        remarks: remarks ?? null,
        changedAt: new Date(),
        ...createdTimestamps(),
      },
    });

    const message = `Report ${report.reportCode} is now ${statusLabels[nextStatus]}.`;
    await notifyCitizen(tx, report, 'report_status', message);
    const activeAssignment = await tx.reportAssignment.findFirst({
      where: { reportId, assignmentStatus: 'active' },
      select: { departmentId: true },
    });

    if (activeAssignment) {
      await notifyDepartment(tx, activeAssignment.departmentId, reportId, 'report_status', message);
    }

    return tx.report.findUnique({
      where: { id: reportId },
      include: reportRelations,
    });
  });
}

export const reportRelations = {
  citizen: { select: { id: true, fullName: true } },
  category: { include: { department: { select: { id: true, name: true } } } },
  assignments: {
    include: {
      department: { select: { id: true, name: true } },
      assignee: { select: { id: true, fullName: true } },
      assigner: { select: { id: true, fullName: true } },
    },
    orderBy: { assignedAt: 'desc' },
  },
  images: { orderBy: { createdAt: 'asc' } },
  statusHistories: {
    include: { actor: { select: { fullName: true } } },
    orderBy: { changedAt: 'asc' },
  },
};

export function canAccessReport(user, report) {
  if (user.role.slug === 'administrator') {
    return true;
  }

  if (user.role.slug === 'citizen') {
    return report.citizenId === user.id;
  }

  return Boolean(user.department?.isActive)
    && report.assignments?.some((assignment) => (
      assignment.assignmentStatus === 'active'
      && assignment.departmentId === user.departmentId
    ));
}

export function canManageReport(user, report) {
  return user.role.slug === 'administrator'
    || (user.role.slug === 'department_manager' && canAccessReport(user, report));
}

export function canChangeStatus(user, report) {
  return user.role.slug === 'administrator'
    || (['department_manager', 'department_staff'].includes(user.role.slug) && canAccessReport(user, report));
}

export function canUploadImage(user, report) {
  return user.role.slug === 'administrator'
    || (user.role.slug === 'citizen' && user.id === report.citizenId && report.status === 'submitted')
    || (['department_manager', 'department_staff'].includes(user.role.slug) && canAccessReport(user, report));
}
