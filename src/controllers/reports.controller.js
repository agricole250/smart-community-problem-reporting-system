import { randomBytes } from 'node:crypto';
import { badRequest, forbidden, notFound } from '../lib/http-error.js';
import { paginated, success } from '../lib/response.js';
import { createdTimestamps, updatedTimestamp } from '../lib/timestamps.js';
import { reportResource } from '../serializers/resources.js';
import {
  assignReport,
  assignReportInTransaction,
  canAccessReport,
  canChangeStatus,
  canManageReport,
  canUploadImage,
  reportRelations,
  transitionReport,
} from '../services/report-workflow.js';
import {
  getReportImage,
  deleteReportImageFile,
  removeReportImageFileIfPresent,
  saveReportImage,
} from '../services/report-images.js';

function id(value) {
  if (!/^[1-9]\d*$/.test(String(value))) {
    throw notFound();
  }
  return BigInt(value);
}

function pagination(query, defaultPerPage = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, Number.parseInt(query.per_page, 10) || defaultPerPage));
  return { page, perPage, skip: (page - 1) * perPage };
}

function parseNullableInteger(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? BigInt(parsed) : null;
}

function imageDownloadUrl(req, reportId, imageId) {
  return `${req.protocol}://${req.get('host')}/api/v1/reports/${reportId}/images/${imageId}/download`;
}

function imageResource(image, req, reportId) {
  return {
    id: Number(image.id),
    original_name: image.originalName,
    mime_type: image.mimeType,
    file_size: image.fileSize,
    download_url: imageDownloadUrl(req, reportId, image.id),
  };
}

async function findReport(prisma, reportId) {
  const report = await prisma.report.findFirst({
    where: { id: reportId, deletedAt: null },
    include: reportRelations,
  });

  if (!report) throw notFound('Report not found.');
  return report;
}

function requireAccess(user, report) {
  if (!canAccessReport(user, report)) {
    throw forbidden();
  }
}

function userCanEdit(user, report) {
  return user.role.slug === 'administrator'
    || (user.role.slug === 'citizen' && user.id === report.citizenId && report.status === 'submitted');
}

export function createReportsController(prisma) {
  return {
    async list(req, res) {
      const query = req.validatedQuery ?? req.query;
      const { page, perPage, skip } = pagination(query);
      const where = { deletedAt: null };
      const role = req.user.role.slug;

      if (role === 'citizen') {
        where.citizenId = req.user.id;
      } else if (role !== 'administrator') {
        if (!req.user.department?.isActive) {
          where.id = -1n;
        } else {
          where.assignments = {
            some: {
              departmentId: req.user.departmentId,
              assignmentStatus: 'active',
            },
          };
        }
      }

      if (query.status) where.status = query.status;
      const categoryId = parseNullableInteger(query.category_id);
      if (query.category_id && !categoryId) {
        throw badRequest('The given data was invalid.', {
          category_id: ['The category id must be a positive integer.'],
        });
      }
      if (categoryId) where.categoryId = categoryId;
      if (query.district) where.district = query.district;
      if (query.search?.trim()) {
        const search = query.search.trim();
        where.OR = [
          { reportCode: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
        ];
      }

      const [reports, total] = await prisma.$transaction([
        prisma.report.findMany({
          where,
          include: reportRelations,
          orderBy: { createdAt: 'desc' },
          skip,
          take: perPage,
        }),
        prisma.report.count({ where }),
      ]);

      return paginated(
        res,
        reports.map((report) => reportResource(report, req)),
        page,
        perPage,
        total,
        'Reports retrieved successfully.',
      );
    },

    async myReports(req, res) {
      const { page, perPage, skip } = pagination(req.validatedQuery ?? req.query);
      const where = { citizenId: req.user.id, deletedAt: null };
      const [reports, total] = await prisma.$transaction([
        prisma.report.findMany({
          where,
          include: reportRelations,
          orderBy: { createdAt: 'desc' },
          skip,
          take: perPage,
        }),
        prisma.report.count({ where }),
      ]);

      return paginated(
        res,
        reports.map((report) => reportResource(report, req)),
        page,
        perPage,
        total,
        'Your reports retrieved successfully.',
      );
    },

    async departmentReports(req, res) {
      if (!req.user.department?.isActive) {
        throw forbidden('An active department is required.');
      }

      const { page, perPage, skip } = pagination(req.validatedQuery ?? req.query);
      const where = {
        deletedAt: null,
        assignments: {
          some: {
            departmentId: req.user.departmentId,
            assignmentStatus: 'active',
          },
        },
      };
      const [reports, total] = await prisma.$transaction([
        prisma.report.findMany({
          where,
          include: reportRelations,
          orderBy: { createdAt: 'desc' },
          skip,
          take: perPage,
        }),
        prisma.report.count({ where }),
      ]);

      return paginated(
        res,
        reports.map((report) => reportResource(report, req)),
        page,
        perPage,
        total,
        'Department reports retrieved successfully.',
      );
    },

    async show(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      requireAccess(req.user, report);
      return success(res, reportResource(report, req), 'Report retrieved successfully.');
    },

    async create(req, res) {
      const categoryId = id(req.body.category_id);
      const category = await prisma.category.findUnique({
        where: { id: categoryId },
        include: { department: true },
      });

      if (!category || !category.isActive || !category.department.isActive) {
        throw badRequest('The given data was invalid.', {
          category_id: ['The selected category or its department is inactive.'],
        });
      }

      const uploaded = req.file ? await saveReportImage(req.file) : null;
      const codeDate = new Date();
      const reportCode = `SCRS-${codeDate.toISOString().slice(2, 10).replaceAll('-', '')}-${randomBytes(4).toString('hex').toUpperCase()}`;
      const reportId = await prisma.$transaction(async (tx) => {
        const report = await tx.report.create({
          data: {
            reportCode,
            citizenId: req.user.id,
            categoryId,
            title: req.body.title,
            description: req.body.description,
            location: req.body.location,
            district: req.body.district ?? null,
            sector: req.body.sector ?? null,
            cell: req.body.cell ?? null,
            village: req.body.village ?? null,
            latitude: req.body.latitude ?? null,
            longitude: req.body.longitude ?? null,
            status: 'submitted',
            priority: 'normal',
            ...createdTimestamps(),
          },
        });

        await tx.statusHistory.create({
          data: {
            reportId: report.id,
            previousStatus: null,
            newStatus: 'submitted',
            changedBy: req.user.id,
            remarks: 'Report submitted.',
            changedAt: new Date(),
            ...createdTimestamps(),
          },
        });
        await assignReportInTransaction(tx, report, req.user, category.department);

        if (uploaded) {
          await tx.reportImage.create({
            data: {
              reportId: report.id,
              uploadedBy: req.user.id,
              imagePath: uploaded.imagePath,
              originalName: uploaded.originalName,
              mimeType: uploaded.mimeType,
              fileSize: uploaded.fileSize,
              ...createdTimestamps(),
            },
          });
        }

        return report.id;
      }).catch(async (error) => {
        if (uploaded) {
          await removeReportImageFileIfPresent(uploaded.imagePath);
        }
        throw error;
      });

      const report = await findReport(prisma, reportId);
      return success(res, reportResource(report, req), 'Report submitted successfully.', 201);
    },

    async update(req, res) {
      const reportId = id(req.params.report);
      const report = await findReport(prisma, reportId);
      if (!userCanEdit(req.user, report)) throw forbidden();

      const administrator = req.user.role.slug === 'administrator';
      if (!administrator && (req.body.category_id !== undefined || req.body.priority !== undefined)) {
        throw badRequest('The given data was invalid.', {
          ...(req.body.category_id !== undefined ? { category_id: ['This field is prohibited.'] } : {}),
          ...(req.body.priority !== undefined ? { priority: ['This field is prohibited.'] } : {}),
        });
      }

      const data = {};
      if (req.body.title !== undefined) data.title = req.body.title;
      if (req.body.description !== undefined) data.description = req.body.description;
      if (req.body.location !== undefined) data.location = req.body.location;
      if (req.body.district !== undefined) data.district = req.body.district;
      if (req.body.sector !== undefined) data.sector = req.body.sector;
      if (req.body.cell !== undefined) data.cell = req.body.cell;
      if (req.body.village !== undefined) data.village = req.body.village;
      if (req.body.latitude !== undefined) data.latitude = req.body.latitude;
      if (req.body.longitude !== undefined) data.longitude = req.body.longitude;
      if (administrator && req.body.priority !== undefined) data.priority = req.body.priority;

      let nextCategory = null;
      if (req.body.category_id !== undefined) {
        nextCategory = await prisma.category.findUnique({
          where: { id: id(req.body.category_id) },
          include: { department: true },
        });
        if (!nextCategory || !nextCategory.isActive || !nextCategory.department.isActive) {
          throw badRequest('The given data was invalid.', {
            category_id: ['The selected category or its department is inactive.'],
          });
        }
        data.categoryId = nextCategory.id;
      }

      await prisma.$transaction(async (tx) => {
        await tx.report.update({
          where: { id: reportId },
          data: { ...data, ...updatedTimestamp() },
        });
        if (nextCategory) {
          await assignReportInTransaction(
            tx,
            { ...report, ...data },
            req.user,
            nextCategory.department,
          );
        }
      });

      const updated = await findReport(prisma, reportId);
      return success(res, reportResource(updated, req), 'Report updated successfully.');
    },

    async archive(req, res) {
      const reportId = id(req.params.report);
      const report = await findReport(prisma, reportId);
      if (!userCanEdit(req.user, report)) throw forbidden();

      await prisma.report.update({
        where: { id: reportId },
        data: { deletedAt: new Date(), ...updatedTimestamp() },
      });

      return success(res, null, 'Report archived successfully.');
    },

    async assign(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      if (!canManageReport(req.user, report)) throw forbidden();
      const departmentId = id(req.body.department_id);
      const department = await prisma.department.findFirst({
        where: { id: departmentId, isActive: true },
      });

      if (!department) {
        throw badRequest('The given data was invalid.', {
          department_id: ['The selected department is invalid or inactive.'],
        });
      }

      if (req.user.role.slug !== 'administrator' && department.id !== req.user.departmentId) {
        throw badRequest('The given data was invalid.', {
          department_id: ['Department managers may only assign reports within their own department.'],
        });
      }

      let assignee = null;
      if (req.body.assigned_to != null) {
        assignee = await prisma.user.findUnique({
          where: { id: id(req.body.assigned_to) },
          include: { role: true },
        });
        if (
          !assignee
          || !assignee.isActive
          || assignee.departmentId !== department.id
          || !['department_manager', 'department_staff'].includes(assignee.role.slug)
        ) {
          throw badRequest('The given data was invalid.', {
            assigned_to: ['The assignee must be an active manager or staff member of the selected department.'],
          });
        }
      }

      await assignReport(prisma, report, req.user, department, assignee);
      const updated = await findReport(prisma, report.id);
      return success(res, reportResource(updated, req), 'Report assigned successfully.');
    },

    async updateStatus(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      if (!canChangeStatus(req.user, report)) throw forbidden();
      const updated = await transitionReport(
        prisma,
        report.id,
        req.user,
        req.body.status,
        req.body.remarks ?? null,
      );

      return success(res, reportResource(updated, req), 'Report status updated successfully.');
    },

    async reopen(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      if (!canAccessReport(req.user, report)) throw forbidden();
      if (!['resolved', 'rejected'].includes(report.status)) {
        throw badRequest('The given data was invalid.', {
          status: ['Only resolved or rejected reports can be reopened.'],
        });
      }

      const updated = await transitionReport(prisma, report.id, req.user, 'reopened', req.body.remarks);
      return success(res, reportResource(updated, req), 'Report reopened successfully.');
    },

    async listImages(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      requireAccess(req.user, report);
      return success(
        res,
        report.images.map((image) => ({
          ...imageResource(image, req, report.id),
          uploaded_at: image.createdAt?.toISOString() ?? null,
        })),
        'Report images retrieved successfully.',
      );
    },

    async uploadImage(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      if (!canUploadImage(req.user, report)) throw forbidden();
      const uploaded = await saveReportImage(req.file);

      try {
        const image = await prisma.reportImage.create({
          data: {
            reportId: report.id,
            uploadedBy: req.user.id,
            imagePath: uploaded.imagePath,
            originalName: uploaded.originalName,
            mimeType: uploaded.mimeType,
            fileSize: uploaded.fileSize,
            ...createdTimestamps(),
          },
        });

        return success(
          res,
          imageResource(image, req, report.id),
          'Report image uploaded successfully.',
          201,
        );
      } catch (error) {
        await removeReportImageFileIfPresent(uploaded.imagePath);
        throw error;
      }
    },

    async downloadImage(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      requireAccess(req.user, report);
      const image = await prisma.reportImage.findFirst({
        where: { id: id(req.params.image), reportId: report.id },
      });
      if (!image) throw notFound('Image not found.');

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', image.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(image.originalName.replace(/["\\]/g, '_'))}"`,
      );
      return res.send(await getReportImage(image.imagePath));
    },

    async deleteImage(req, res) {
      const report = await findReport(prisma, id(req.params.report));
      if (!canUploadImage(req.user, report)) throw forbidden();
      const image = await prisma.reportImage.findFirst({
        where: { id: id(req.params.image), reportId: report.id },
      });
      if (!image) throw notFound('Image not found.');

      await deleteReportImageFile(image.imagePath);
      await prisma.reportImage.delete({ where: { id: image.id } });

      return success(res, null, 'Report image deleted successfully.');
    },
  };
}
