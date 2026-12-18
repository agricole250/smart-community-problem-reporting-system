import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

function prismaForReport({ user, report, expiresAt = new Date(Date.now() + 60_000) }) {
  return {
    personalAccessToken: {
      async findFirst({ where }) {
        assert.equal(
          where.token,
          createHash('sha256').update('test-token').digest('hex'),
        );
        return {
          id: 8n,
          tokenableId: user.id,
          expiresAt,
          createdAt: new Date(),
        };
      },
      async update() {},
    },
    user: {
      async findUnique() {
        return user;
      },
    },
    report: {
      async findFirst() {
        return report;
      },
    },
  };
}

function departmentUser() {
  return {
    id: 3n,
    fullName: 'Assigned Staff',
    email: 'staff@example.test',
    phone: null,
    isActive: true,
    createdAt: new Date(),
    role: { id: 3n, slug: 'department_staff', name: 'Department Staff' },
    departmentId: 5n,
    department: { id: 5n, name: 'Public Works', isActive: true },
  };
}

function assignedReport() {
  return {
    id: 42n,
    reportCode: 'SCRS-260101-ABC123',
    title: 'Blocked drainage',
    description: 'Water is blocking the road.',
    location: 'Main road',
    district: null,
    sector: null,
    cell: null,
    village: null,
    latitude: null,
    longitude: null,
    status: 'submitted',
    priority: 'normal',
    citizenId: 7n,
    citizen: { id: 7n, fullName: 'Report Owner' },
    category: null,
    assignments: [{
      id: 11n,
      assignmentStatus: 'active',
      departmentId: 5n,
      department: { id: 5n, name: 'Public Works' },
      assignee: null,
      assigner: { fullName: 'Administrator' },
      assignedAt: new Date(),
    }],
    images: [],
    statusHistories: [],
  };
}

test('an active department assignee can read its report', async () => {
  const app = createApp(prismaForReport({
    user: departmentUser(),
    report: assignedReport(),
  }));
  const response = await request(app)
    .get('/api/v1/reports/42')
    .set('Authorization', 'Bearer test-token');

  assert.equal(response.status, 200);
  assert.equal(response.body.data.report_code, 'SCRS-260101-ABC123');
});

test('a report outside the authenticated citizen account remains forbidden', async () => {
  const user = {
    ...departmentUser(),
    id: 9n,
    role: { id: 4n, slug: 'citizen', name: 'Citizen' },
    departmentId: null,
    department: null,
  };
  const app = createApp(prismaForReport({
    user,
    report: assignedReport(),
  }));
  const response = await request(app)
    .get('/api/v1/reports/42')
    .set('Authorization', 'Bearer test-token');

  assert.equal(response.status, 403);
});

test('a citizen can load their paginated reports with Express 5 query validation', async () => {
  const user = {
    ...departmentUser(),
    id: 7n,
    role: { id: 4n, slug: 'citizen', name: 'Citizen' },
    departmentId: null,
    department: null,
  };
  const prisma = prismaForReport({ user, report: assignedReport() });
  let reportQuery;
  prisma.report.findMany = async (query) => {
    reportQuery = query;
    return [];
  };
  prisma.report.count = async () => 0;
  prisma.$transaction = async (operations) => Promise.all(operations);
  const app = createApp(prisma);

  const response = await request(app)
    .get('/api/v1/my-reports?page=2&per_page=5')
    .set('Authorization', 'Bearer test-token');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.meta, {
    current_page: 2,
    last_page: 1,
    per_page: 5,
    total: 0,
  });
  assert.equal(reportQuery.skip, 5);
  assert.equal(reportQuery.take, 5);
});

test('expired bearer tokens are rejected before user lookup', async () => {
  const prisma = prismaForReport({
    user: departmentUser(),
    report: assignedReport(),
    expiresAt: new Date(Date.now() - 60_000),
  });
  let userLookups = 0;
  prisma.user.findUnique = async () => {
    userLookups += 1;
    return departmentUser();
  };
  const app = createApp(prisma);
  const response = await request(app)
    .get('/api/v1/auth/profile')
    .set('Authorization', 'Bearer test-token');

  assert.equal(response.status, 401);
  assert.equal(userLookups, 0);
});
