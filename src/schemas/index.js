import { z } from 'zod';

const nullableText = (max) => z.string().max(max).nullable().optional();
const integerId = z.coerce.number().int().positive().safe();
const activeBoolean = z.union([
  z.boolean(),
  z.literal(0).transform(Boolean),
  z.literal(1).transform(Boolean),
  z.enum(['0', '1', 'true', 'false']).transform((value) => value === '1' || value === 'true'),
]);
const password = z.string()
  .min(10)
  .regex(/[a-z]/, 'The password must contain a lowercase letter.')
  .regex(/[A-Z]/, 'The password must contain an uppercase letter.')
  .regex(/[0-9]/, 'The password must contain a number.');

export const registerSchema = z.object({
  full_name: z.string().min(1).max(150),
  email: z.string().email().max(255),
  phone: nullableText(30),
  password,
  password_confirmation: z.string(),
}).refine((value) => value.password === value.password_confirmation, {
  path: ['password_confirmation'],
  message: 'The password confirmation does not match.',
});

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(255),
});

export const updateProfileSchema = z.object({
  full_name: z.string().min(1).max(150).optional(),
  email: z.string().email().max(255).optional(),
  phone: nullableText(30),
}).refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

export const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  password,
  password_confirmation: z.string(),
}).refine((value) => value.password === value.password_confirmation, {
  path: ['password_confirmation'],
  message: 'The password confirmation does not match.',
});

export const departmentSchema = z.object({
  name: z.string().min(1).max(120),
  description: nullableText(2000),
  email: z.string().email().max(255).nullable().optional(),
  phone: nullableText(30),
  is_active: activeBoolean.optional(),
});

export const departmentUpdateSchema = departmentSchema.partial()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

export const categorySchema = z.object({
  name: z.string().min(1).max(120),
  description: nullableText(2000),
  department_id: integerId,
  is_active: activeBoolean.optional(),
});

export const categoryUpdateSchema = categorySchema.partial()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

export const userSchema = z.object({
  full_name: z.string().min(1).max(150),
  email: z.string().email().max(255),
  phone: nullableText(30),
  password,
  password_confirmation: z.string(),
  role_id: integerId,
  department_id: integerId.nullable().optional(),
  is_active: activeBoolean.optional(),
}).refine((value) => value.password === value.password_confirmation, {
  path: ['password_confirmation'],
  message: 'The password confirmation does not match.',
});

export const userUpdateSchema = z.object({
  full_name: z.string().min(1).max(150).optional(),
  email: z.string().email().max(255).optional(),
  phone: nullableText(30),
  password: password.optional(),
  password_confirmation: z.string().optional(),
  role_id: integerId.optional(),
  department_id: integerId.nullable().optional(),
  is_active: activeBoolean.optional(),
}).refine((value) => Object.keys(value).length > 0, 'At least one field is required.')
  .refine((value) => !value.password || value.password === value.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The password confirmation does not match.',
  });

export const reportSchema = z.object({
  category_id: integerId,
  title: z.string().min(1).max(180),
  description: z.string().min(20).max(10000),
  location: z.string().min(1).max(255),
  district: nullableText(100),
  sector: nullableText(100),
  cell: nullableText(100),
  village: nullableText(100),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  priority: z.never().optional(),
});

export const reportUpdateSchema = z.object({
  category_id: integerId.optional(),
  title: z.string().min(1).max(180).optional(),
  description: z.string().min(20).max(10000).optional(),
  location: z.string().min(1).max(255).optional(),
  district: nullableText(100),
  sector: nullableText(100),
  cell: nullableText(100),
  village: nullableText(100),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
}).refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

export const assignmentSchema = z.object({
  department_id: integerId,
  assigned_to: integerId.nullable().optional(),
});

export const statusSchema = z.object({
  status: z.enum(['submitted', 'under_review', 'in_progress', 'resolved', 'rejected']),
  remarks: nullableText(2000),
}).superRefine((value, context) => {
  if (['resolved', 'rejected'].includes(value.status) && !value.remarks) {
    context.addIssue({
      code: 'custom',
      path: ['remarks'],
      message: 'Remarks are required for resolved or rejected reports.',
    });
  }
});

export const reopenSchema = z.object({
  remarks: z.string().min(1).max(2000),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
  status: z.enum(['submitted', 'under_review', 'in_progress', 'resolved', 'rejected', 'reopened']).optional(),
  category_id: integerId.optional(),
  district: z.string().max(100).optional(),
  search: z.string().max(150).optional(),
});

export const notificationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParamSchema = z.object({
  id: integerId,
});
