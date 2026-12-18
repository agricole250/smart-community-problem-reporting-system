const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (configuredApiUrl || (import.meta.env.DEV
  ? 'http://localhost:8000/api/v1'
  : 'https://smartcp.vercel.app/api/v1'))
  .replace(/\/+$/, '');

export const GITHUB_URL = 'https://github.com/agricole250/smart-community-problem-reporting-system';
export const DOCUMENTATION_URL = import.meta.env.VITE_DOCUMENTATION_URL?.trim()
  || 'https://smartcp.vercel.app/api/docs/';
const TOKEN_KEY = 'scrs.access-token';

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(path, { method = 'GET', body, file, signal } = {}) {
  if (!API_BASE_URL) {
    throw new ApiError('The API is not configured. Set VITE_API_BASE_URL to the deployed API base URL.', 0);
  }

  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body && !file) headers.set('Content-Type', 'application/json');

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: file || (body ? JSON.stringify(body) : undefined),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Unable to reach the API. Check the API URL and deployment status.', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json') ? await response.json() : null;

  if (response.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event('scrs:unauthorized'));
  }

  if (!response.ok) {
    const validationMessage = result?.errors
      ? Object.values(result.errors).flat().join(' ')
      : '';
    throw new ApiError(validationMessage || result?.message || `Request failed (${response.status}).`, response.status);
  }

  return result;
}

export async function downloadReportImage(reportId, imageId) {
  if (!API_BASE_URL) throw new ApiError('The API is not configured.', 0);
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}/reports/${reportId}/images/${imageId}/download`, { headers });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new ApiError(result?.message || `Image download failed (${response.status}).`, response.status);
  }
  return response.blob();
}
