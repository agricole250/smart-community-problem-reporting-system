import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import defaultApp, { createApp } from '../src/app.js';

const app = createApp({});

test('default Express export serves the health endpoint', async () => {
  const response = await request(defaultApp).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { status: 'ok', version: 'v1' });
});

test('health endpoint reports API availability', async () => {
  const response = await request(app).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { status: 'ok', version: 'v1' });
});

test('Swagger UI and the raw OpenAPI document are served', async () => {
  const uiResponse = await request(app).get('/api/docs/');
  const stylesheetResponse = await request(app).get('/api/docs/swagger-ui.css');
  const bundleResponse = await request(app).get('/api/docs/swagger-ui-bundle.js');
  const initializationResponse = await request(app).get('/api/docs/swagger-ui-init.js');
  const documentResponse = await request(app).get('/api/v1/openapi.yaml');

  assert.equal(uiResponse.status, 200);
  assert.match(uiResponse.text, /swagger-ui/);
  assert.equal(stylesheetResponse.status, 200);
  assert.match(stylesheetResponse.headers['content-type'], /text\/css/);
  assert.equal(bundleResponse.status, 200);
  assert.match(bundleResponse.headers['content-type'], /javascript/);
  assert.equal(initializationResponse.status, 200);
  assert.match(initializationResponse.text, /preauthorizeApiKey/);
  assert.match(initializationResponse.text, /"responseInterceptor": function \(response\)/);
  assert.match(initializationResponse.text, /"persistAuthorization": false/);
  assert.equal(documentResponse.status, 200);
  assert.match(documentResponse.text, /openapi: 3/);
});

test('protected endpoints reject missing and malformed bearer tokens', async () => {
  const missingToken = await request(app).get('/api/v1/auth/profile');
  const malformedToken = await request(app)
    .get('/api/v1/auth/profile')
    .set('Authorization', 'Bearer invalid|secret');

  assert.equal(missingToken.status, 401);
  assert.equal(malformedToken.status, 401);
});

test('unknown API paths return the standard 404 response', async () => {
  const response = await request(app).get('/api/v1/not-a-route');

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
});
