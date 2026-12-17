import bcrypt from 'bcryptjs';
import { badRequest, notFound } from '../lib/http-error.js';
import { paginated, success } from '../lib/response.js';
import { createdTimestamps, updatedTimestamp } from '../lib/timestamps.js';
import {
  categoryResource,
  departmentResource,
  roleResource,
  userResource,
} from '../serializers/resources.js';

const departmentInclude = { _count: { select: { categories: true } } };
const categoryInclude = { department: { select: { id: true, name: true } } };
const userInclude = { role: true, department: { select: { id: true, name: true } } };

function pagination(query, defaultPerPage = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, Number.parseInt(query.per_page, 10) || defaultPerPage));
  return { page, perPage, skip: (page - 1) * perPage };
}

function departmentIsRequired(roleSlug) {
  return ['department_manager', 'department_staff'].includes(roleSlug);
}

async function validateRoleDepartment(prisma, roleId, departmentId) {
  const role = await prisma.role.findUnique({ where: { id: BigInt(roleId) } });

  if (!role) {
    throw notFound('Role not found.');
  }

  if (departmentIsRequired(role.slug) && departmentId === null) {
    throw badRequest('The given data was invalid.', {
      department_id: ['A department is required for department managers and staff.'],
    });
  }

  if (!departmentIsRequired(role.slug) && departmentId !== null) {
    throw badRequest('The given data was invalid.', {
      department_id: ['Only department managers and staff may be assigned to a department.'],
    });
  }

  if (departmentId !== null) {
    const department = await prisma.department.findFirst({
      where: { id: BigInt(departmentId), isActive: true },
    });

    if (!department) {
      throw badRequest('The given data was invalid.', {
        department_id: ['The selected department is invalid or inactive.'],
      });
    }
  }

  return role;
}

async function protectLastAdministrator(prisma, user, nextRoleId, willBeActive) {
  const removingAdministrator = user.role.slug === 'administrator'
    && (user.roleId !== BigInt(nextRoleId) || !willBeActive);

  if (!removingAdministrator) {
    return;
  }

  const activeAdmins = await prisma.user.count({
    where: { roleId: user.roleId, isActive: true },
  });

  if (activeAdmins <= 1) {
    throw badRequest('The given data was invalid.', {
      user: ['The last active administrator cannot be removed or deactivated.'],
    });
  }
}

export function createAdminController(prisma) {
  return {
    async listRoles(_req, res) {
      const roles = await prisma.role.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, slug: true, name: true, description: true },
      });

      return success(res, roles.map(roleResource), 'Roles retrieved successfully.');
    },

    async listDepartments(req, res) {
      const { page, perPage, skip } = pagination(req.query);
      const includeInactive = req.user?.role.slug === 'administrator' && req.query.include_inactive === 'true';
      const where = includeInactive ? {} : { isActive: true };
      const [departments, total] = await prisma.$transaction([
        prisma.department.findMany({
          where,
          include: departmentInclude,
          orderBy: { name: 'asc' },
          skip,
          take: perPage,
        }),
        prisma.department.count({ where }),
      ]);

      return paginated(
        res,
        departments.map(departmentResource),
        page,
        perPage,
        total,
        'Departments retrieved successfully.',
      );
    },

    async showDepartment(req, res) {
      const id = BigInt(req.params.department);
      const department = await prisma.department.findUnique({
        where: { id },
        include: departmentInclude,
      });

      if (!department || (!department.isActive && req.user?.role.slug !== 'administrator')) {
        throw notFound('Department not found.');
      }

      return success(res, departmentResource(department), 'Department retrieved successfully.');
    },

    async createDepartment(req, res) {
      const department = await prisma.department.create({
        data: {
          name: req.body.name,
          description: req.body.description ?? null,
          email: req.body.email ?? null,
          phone: req.body.phone ?? null,
          ...(req.body.is_active !== undefined ? { isActive: req.body.is_active } : {}),
          ...createdTimestamps(),
        },
        include: departmentInclude,
      });

      return success(res, departmentResource(department), 'Department created successfully.', 201);
    },

    async updateDepartment(req, res) {
      const id = BigInt(req.params.department);
      const current = await prisma.department.findUnique({ where: { id } });

      if (!current) throw notFound('Department not found.');

      const data = {};
      if (req.body.name !== undefined) data.name = req.body.name;
      if (req.body.description !== undefined) data.description = req.body.description;
      if (req.body.email !== undefined) data.email = req.body.email;
      if (req.body.phone !== undefined) data.phone = req.body.phone;
      if (req.body.is_active !== undefined) data.isActive = req.body.is_active;

      const department = await prisma.$transaction(async (tx) => {
        const updated = await tx.department.update({
          where: { id },
          data: { ...data, ...updatedTimestamp() },
        });

        if (current.isActive && updated.isActive === false) {
          await tx.category.updateMany({
            where: { departmentId: id },
            data: { isActive: false, ...updatedTimestamp() },
          });
        }

        return tx.department.findUnique({ where: { id }, include: departmentInclude });
      });

      return success(res, departmentResource(department), 'Department updated successfully.');
    },

    async deactivateDepartment(req, res) {
      const id = BigInt(req.params.department);
      const department = await prisma.$transaction(async (tx) => {
        await tx.department.update({
          where: { id },
          data: { isActive: false, ...updatedTimestamp() },
        });
        await tx.category.updateMany({
          where: { departmentId: id },
          data: { isActive: false, ...updatedTimestamp() },
        });
        return tx.department.findUnique({ where: { id }, include: departmentInclude });
      });

      return success(res, departmentResource(department), 'Department deactivated successfully.');
    },

    async listCategories(req, res) {
      const { page, perPage, skip } = pagination(req.query);
      const includeInactive = req.user?.role.slug === 'administrator' && req.query.include_inactive === 'true';
      const where = includeInactive ? {} : {
        isActive: true,
        department: { isActive: true },
      };
      const [categories, total] = await prisma.$transaction([
        prisma.category.findMany({
          where,
          include: categoryInclude,
          orderBy: { name: 'asc' },
          skip,
          take: perPage,
        }),
        prisma.category.count({ where }),
      ]);

      return paginated(
        res,
        categories.map(categoryResource),
        page,
        perPage,
        total,
        'Categories retrieved successfully.',
      );
    },

    async showCategory(req, res) {
      const category = await prisma.category.findUnique({
        where: { id: BigInt(req.params.category) },
        include: categoryInclude,
      });

      if (
        !category
        || ((!category.isActive || !category.department.isActive) && req.user?.role.slug !== 'administrator')
      ) {
        throw notFound('Category not found.');
      }

      return success(res, categoryResource(category), 'Category retrieved successfully.');
    },

    async createCategory(req, res) {
      const department = await prisma.department.findFirst({
        where: { id: BigInt(req.body.department_id), isActive: true },
      });

      if (!department) {
        throw badRequest('The given data was invalid.', {
          department_id: ['The selected department is invalid or inactive.'],
        });
      }

      const category = await prisma.category.create({
        data: {
          name: req.body.name,
          description: req.body.description ?? null,
          departmentId: department.id,
          ...(req.body.is_active !== undefined ? { isActive: req.body.is_active } : {}),
          ...createdTimestamps(),
        },
        include: categoryInclude,
      });

      return success(res, categoryResource(category), 'Category created successfully.', 201);
    },

    async updateCategory(req, res) {
      const id = BigInt(req.params.category);
      const current = await prisma.category.findUnique({ where: { id } });
      if (!current) throw notFound('Category not found.');

      const data = {};
      if (req.body.name !== undefined) data.name = req.body.name;
      if (req.body.description !== undefined) data.description = req.body.description;
      if (req.body.is_active !== undefined) data.isActive = req.body.is_active;

      if (req.body.department_id !== undefined) {
        const department = await prisma.department.findFirst({
          where: { id: BigInt(req.body.department_id), isActive: true },
        });
        if (!department) {
          throw badRequest('The given data was invalid.', {
            department_id: ['The selected department is invalid or inactive.'],
          });
        }
        data.departmentId = department.id;
      }

      const category = await prisma.category.update({
        where: { id },
        data: { ...data, ...updatedTimestamp() },
        include: categoryInclude,
      });

      return success(res, categoryResource(category), 'Category updated successfully.');
    },

    async deactivateCategory(req, res) {
      const category = await prisma.category.update({
        where: { id: BigInt(req.params.category) },
        data: { isActive: false, ...updatedTimestamp() },
        include: categoryInclude,
      });

      return success(res, categoryResource(category), 'Category deactivated successfully.');
    },

    async listUsers(req, res) {
      const { page, perPage, skip } = pagination(req.query);
      const where = {};

      if (req.query.search?.trim()) {
        where.OR = [
          { fullName: { contains: req.query.search.trim(), mode: 'insensitive' } },
          { email: { contains: req.query.search.trim(), mode: 'insensitive' } },
        ];
      }
      if (req.query.role) where.role = { slug: req.query.role };
      if (req.query.department_id) where.departmentId = BigInt(req.query.department_id);
      if (req.query.is_active !== undefined) where.isActive = ['true', '1'].includes(req.query.is_active);

      const [users, total] = await prisma.$transaction([
        prisma.user.findMany({
          where,
          include: userInclude,
          orderBy: { id: 'asc' },
          skip,
          take: perPage,
        }),
        prisma.user.count({ where }),
      ]);

      return paginated(res, users.map(userResource), page, perPage, total, 'Users retrieved successfully.');
    },

    async showUser(req, res) {
      const user = await prisma.user.findUnique({
        where: { id: BigInt(req.params.user) },
        include: userInclude,
      });
      if (!user) throw notFound('User not found.');

      return success(res, userResource(user), 'User retrieved successfully.');
    },

    async createUser(req, res) {
      const roleId = BigInt(req.body.role_id);
      const departmentId = req.body.department_id == null ? null : BigInt(req.body.department_id);
      const role = await validateRoleDepartment(prisma, req.body.role_id, departmentId);
      const { password_confirmation: _confirmation, password, ...data } = req.body;
      const user = await prisma.user.create({
        data: {
          fullName: data.full_name,
          email: data.email,
          phone: data.phone ?? null,
          password: await bcrypt.hash(password, 12),
          roleId,
          departmentId,
          isActive: data.is_active ?? true,
          ...createdTimestamps(),
        },
        include: { ...userInclude, role: true },
      });

      return success(res, userResource(user), 'User created successfully.', 201);
    },

    async updateUser(req, res) {
      const id = BigInt(req.params.user);
      const current = await prisma.user.findUnique({ where: { id }, include: { role: true } });
      if (!current) throw notFound('User not found.');

      const roleId = req.body.role_id === undefined ? current.roleId : BigInt(req.body.role_id);
      const departmentId = req.body.department_id === undefined
        ? current.departmentId
        : req.body.department_id === null ? null : BigInt(req.body.department_id);
      const nextRole = await validateRoleDepartment(prisma, roleId, departmentId);

      if (id === req.user.id && (
        req.body.is_active === false
        || (roleId !== current.roleId && nextRole.slug !== 'administrator')
      )) {
        throw badRequest('The given data was invalid.', {
          user: ['You cannot deactivate your own account or remove your administrator role.'],
        });
      }

      const willBeActive = req.body.is_active ?? current.isActive;
      await protectLastAdministrator(prisma, current, roleId, willBeActive);

      const data = {};
      if (req.body.full_name !== undefined) data.fullName = req.body.full_name;
      if (req.body.email !== undefined) data.email = req.body.email;
      if (req.body.phone !== undefined) data.phone = req.body.phone;
      if (req.body.role_id !== undefined) data.roleId = roleId;
      if (req.body.department_id !== undefined) data.departmentId = departmentId;
      if (req.body.is_active !== undefined) data.isActive = req.body.is_active;
      if (req.body.password !== undefined) data.password = await bcrypt.hash(req.body.password, 12);

      const user = await prisma.user.update({
        where: { id },
        data: { ...data, ...updatedTimestamp() },
        include: userInclude,
      });

      return success(res, userResource(user), 'User updated successfully.');
    },

    async deactivateUser(req, res) {
      const id = BigInt(req.params.user);
      const user = await prisma.user.findUnique({ where: { id }, include: { role: true } });
      if (!user) throw notFound('User not found.');
      if (id === req.user.id) {
        throw badRequest('The given data was invalid.', {
          user: ['You cannot deactivate your own account.'],
        });
      }

      await protectLastAdministrator(prisma, user, user.roleId, false);
      await prisma.$transaction([
        prisma.user.update({
          where: { id },
          data: { isActive: false, ...updatedTimestamp() },
        }),
        prisma.personalAccessToken.deleteMany({
          where: { tokenableType: 'App\\Models\\User', tokenableId: id },
        }),
      ]);

      return success(res, null, 'User deactivated and access tokens revoked.');
    },
  };
}
