import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAdminController } from '../controllers/admin.controller.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createDashboardController } from '../controllers/dashboard.controller.js';
import { createNotificationsController } from '../controllers/notifications.controller.js';
import { createReportsController } from '../controllers/reports.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorize-role.js';
import { reportImageUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  assignmentSchema,
  categorySchema,
  categoryUpdateSchema,
  changePasswordSchema,
  departmentSchema,
  departmentUpdateSchema,
  listQuerySchema,
  loginSchema,
  notificationQuerySchema,
  reopenSchema,
  registerSchema,
  reportSchema,
  reportUpdateSchema,
  statusSchema,
  updateProfileSchema,
  userSchema,
  userUpdateSchema,
} from '../schemas/index.js';

function paramValidator(name) {
  return (req, res, next) => {
    if (!/^[1-9]\d*$/.test(String(req.params[name]))) {
      return res.status(404).json({ success: false, message: 'Resource not found.' });
    }
    return next();
  };
}

export function createApiRouter(prisma) {
  const router = Router();
  const auth = createAuthController(prisma);
  const admin = createAdminController(prisma);
  const reports = createReportsController(prisma);
  const notifications = createNotificationsController(prisma);
  const dashboard = createDashboardController(prisma);
  const optionalAuth = optionalAuthenticate(prisma);
  const requiredAuth = authenticate(prisma);
  const secure = (...handlers) => [requiredAuth, ...handlers];
  const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.get('/health', (_req, res) => res.json({
    success: true,
    message: 'Smart Community Problem Reporting System API is available.',
    data: { status: 'ok', version: 'v1' },
  }));
  router.get('/openapi.yaml', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.type('application/yaml').send(res.app.locals.openApiText);
  });

  router.post('/auth/register', loginLimiter, validate(registerSchema), auth.register);
  router.post('/auth/login', loginLimiter, validate(loginSchema), auth.login);

  router.get('/departments', optionalAuth, admin.listDepartments);
  router.get('/departments/:department', optionalAuth, paramValidator('department'), admin.showDepartment);
  router.get('/categories', optionalAuth, admin.listCategories);
  router.get('/categories/:category', optionalAuth, paramValidator('category'), admin.showCategory);

  const protectedRoutes = Router();
  protectedRoutes.post('/auth/logout', ...secure(auth.logout));
  protectedRoutes.get('/auth/profile', ...secure(auth.profile));
  protectedRoutes.put('/auth/profile', ...secure(validate(updateProfileSchema), auth.updateProfile));
  protectedRoutes.patch('/auth/profile', ...secure(validate(updateProfileSchema), auth.updateProfile));
  protectedRoutes.post('/auth/change-password', ...secure(loginLimiter, validate(changePasswordSchema), auth.changePassword));

  protectedRoutes.get('/roles', ...secure(authorizeRole('administrator'), admin.listRoles));
  protectedRoutes.get('/users', ...secure(authorizeRole('administrator'), admin.listUsers));
  protectedRoutes.post('/users', ...secure(authorizeRole('administrator'), validate(userSchema), admin.createUser));
  protectedRoutes.get('/users/:user', ...secure(authorizeRole('administrator'), paramValidator('user'), admin.showUser));
  protectedRoutes.put('/users/:user', ...secure(authorizeRole('administrator'), paramValidator('user'), validate(userUpdateSchema), admin.updateUser));
  protectedRoutes.patch('/users/:user', ...secure(authorizeRole('administrator'), paramValidator('user'), validate(userUpdateSchema), admin.updateUser));
  protectedRoutes.delete('/users/:user', ...secure(authorizeRole('administrator'), paramValidator('user'), admin.deactivateUser));

  protectedRoutes.post('/departments', ...secure(authorizeRole('administrator'), validate(departmentSchema), admin.createDepartment));
  protectedRoutes.put('/departments/:department', ...secure(authorizeRole('administrator'), paramValidator('department'), validate(departmentUpdateSchema), admin.updateDepartment));
  protectedRoutes.patch('/departments/:department', ...secure(authorizeRole('administrator'), paramValidator('department'), validate(departmentUpdateSchema), admin.updateDepartment));
  protectedRoutes.delete('/departments/:department', ...secure(authorizeRole('administrator'), paramValidator('department'), admin.deactivateDepartment));

  protectedRoutes.post('/categories', ...secure(authorizeRole('administrator'), validate(categorySchema), admin.createCategory));
  protectedRoutes.put('/categories/:category', ...secure(authorizeRole('administrator'), paramValidator('category'), validate(categoryUpdateSchema), admin.updateCategory));
  protectedRoutes.patch('/categories/:category', ...secure(authorizeRole('administrator'), paramValidator('category'), validate(categoryUpdateSchema), admin.updateCategory));
  protectedRoutes.delete('/categories/:category', ...secure(authorizeRole('administrator'), paramValidator('category'), admin.deactivateCategory));

  protectedRoutes.get('/dashboard/summary', ...secure(authorizeRole('administrator'), dashboard.summary));
  protectedRoutes.get('/dashboard/categories', ...secure(authorizeRole('administrator'), dashboard.categories));
  protectedRoutes.get('/dashboard/departments', ...secure(authorizeRole('administrator'), dashboard.departments));
  protectedRoutes.get('/dashboard/statuses', ...secure(authorizeRole('administrator'), dashboard.statuses));

  protectedRoutes.get('/my-reports', ...secure(authorizeRole('citizen'), validate(listQuerySchema, 'query'), reports.myReports));
  protectedRoutes.get(
    '/department/reports',
    ...secure(authorizeRole('department_manager', 'department_staff'), validate(listQuerySchema, 'query'), reports.departmentReports),
  );
  protectedRoutes.get('/reports', ...secure(validate(listQuerySchema, 'query'), reports.list));
  protectedRoutes.post('/reports', ...secure(authorizeRole('citizen'), reportImageUpload, validate(reportSchema), reports.create));
  protectedRoutes.get('/reports/:report', ...secure(paramValidator('report'), reports.show));
  protectedRoutes.put('/reports/:report', ...secure(paramValidator('report'), validate(reportUpdateSchema), reports.update));
  protectedRoutes.patch('/reports/:report', ...secure(paramValidator('report'), validate(reportUpdateSchema), reports.update));
  protectedRoutes.delete('/reports/:report', ...secure(paramValidator('report'), reports.archive));
  protectedRoutes.post(
    '/reports/:report/assign',
    ...secure(authorizeRole('administrator', 'department_manager'), paramValidator('report'), validate(assignmentSchema), reports.assign),
  );
  protectedRoutes.patch(
    '/reports/:report/status',
    ...secure(authorizeRole('administrator', 'department_manager', 'department_staff'), paramValidator('report'), validate(statusSchema), reports.updateStatus),
  );
  protectedRoutes.post(
    '/reports/:report/reopen',
    ...secure(authorizeRole('administrator', 'citizen', 'department_manager', 'department_staff'), paramValidator('report'), validate(reopenSchema), reports.reopen),
  );
  protectedRoutes.get('/reports/:report/images', ...secure(paramValidator('report'), reports.listImages));
  protectedRoutes.post('/reports/:report/images', ...secure(paramValidator('report'), reportImageUpload, reports.uploadImage));
  protectedRoutes.get(
    '/reports/:report/images/:image/download',
    ...secure(paramValidator('report'), paramValidator('image'), reports.downloadImage),
  );
  protectedRoutes.delete(
    '/reports/:report/images/:image',
    ...secure(paramValidator('report'), paramValidator('image'), reports.deleteImage),
  );

  protectedRoutes.get('/notifications', ...secure(validate(notificationQuerySchema, 'query'), notifications.list));
  protectedRoutes.patch('/notifications/read-all', ...secure(notifications.markAllRead));
  protectedRoutes.patch('/notifications/:notification/read', ...secure(paramValidator('notification'), notifications.markRead));

  router.use(protectedRoutes);
  return router;
}
