import { success } from '../lib/response.js';

const activeStatuses = ['submitted', 'under_review', 'in_progress', 'reopened'];

export function createDashboardController(prisma) {
  return {
    async summary(_req, res) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [total, resolved, newToday, grouped] = await prisma.$transaction([
        prisma.report.count({ where: { deletedAt: null } }),
        prisma.report.count({ where: { deletedAt: null, status: 'resolved' } }),
        prisma.report.count({ where: { deletedAt: null, createdAt: { gte: today } } }),
        prisma.report.groupBy({
          by: ['status'],
          where: { deletedAt: null },
          _count: { _all: true },
          orderBy: { status: 'asc' },
        }),
      ]);
      const reportsByStatus = grouped.map(({ status, _count }) => ({
        status,
        total: _count._all,
      }));

      return success(res, {
        total_reports: total,
        new_today: newToday,
        resolved_reports: resolved,
        resolution_rate_percent: total === 0 ? 0 : Math.round((resolved / total) * 10000) / 100,
        reports_by_status: reportsByStatus,
      }, 'Dashboard summary retrieved successfully.');
    },

    async categories(_req, res) {
      const categories = await prisma.category.findMany({
        include: { department: { select: { id: true, name: true } } },
        orderBy: { name: 'asc' },
      });
      const reportCounts = await prisma.report.groupBy({
        by: ['categoryId'],
        where: { deletedAt: null },
        _count: { _all: true },
      });
      const countByCategory = new Map(
        reportCounts.map(({ categoryId, _count }) => [categoryId, _count._all]),
      );
      const results = categories.map((category) => ({
        category_id: Number(category.id),
        category: category.name,
        department: category.department.name,
        reports_count: countByCategory.get(category.id) ?? 0,
      }));

      return success(res, results, 'Category statistics retrieved successfully.');
    },

    async departments(_req, res) {
      const departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
      const assignments = await prisma.reportAssignment.findMany({
        where: {
          assignmentStatus: 'active',
          report: { deletedAt: null },
        },
        select: {
          departmentId: true,
          reportId: true,
          report: { select: { status: true } },
        },
      });
      const reportIdsByDepartment = new Map();
      for (const assignment of assignments) {
        const reports = reportIdsByDepartment.get(assignment.departmentId) ?? new Map();
        reports.set(assignment.reportId, assignment.report.status);
        reportIdsByDepartment.set(assignment.departmentId, reports);
      }
      const results = departments.map((department) => {
        const reports = reportIdsByDepartment.get(department.id) ?? new Map();
        const statuses = [...reports.values()];
        return {
          id: Number(department.id),
          name: department.name,
          assigned_reports: reports.size,
          resolved_reports: statuses.filter((status) => status === 'resolved').length,
          open_reports: statuses.filter((status) => activeStatuses.includes(status)).length,
        };
      });

      return success(res, results, 'Department statistics retrieved successfully.');
    },

    async statuses(_req, res) {
      const grouped = await prisma.report.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
        orderBy: { status: 'asc' },
      });

      return success(
        res,
        grouped.map(({ status, _count }) => ({ status, total: _count._all })),
        'Status statistics retrieved successfully.',
      );
    },
  };
}
