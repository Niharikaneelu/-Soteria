import type {
  AiHealth,
  AnalysisReport,
  EngineHealth,
  GraphResponse,
  RemediationResponse,
  RulesResponse,
  SecurityFinding,
  SourceRequestPayload,
} from '../types/soteria';

export const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000';

export const FILENAME_REGEX = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.py$/;

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export function validateFilename(filename: string): string | null {
  const trimmed = filename.trim();
  if (trimmed.length < 4 || trimmed.length > 128) {
    return 'Filename must be 4 to 128 characters and end with .py';
  }
  if (!FILENAME_REGEX.test(trimmed)) {
    return 'Provide a simple Python filename (no paths), e.g. sample_app.py';
  }
  return null;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
}

function extractErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const detail = (payload as { detail?: unknown }).detail;
    if (typeof detail === 'string') {
      return detail;
    }
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      const msg = (detail as { message?: string; line?: number }).message;
      const line = (detail as { line?: number }).line;
      if (msg) {
        return line ? `${msg} (line ${line})` : msg;
      }
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: unknown[] };
      if (first?.msg) {
        return first.msg;
      }
    }
  }
  return `Request failed with status ${status}`;
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const url = `${normalizeBaseUrl(baseUrl)}${path}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  let data: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw new ApiError(extractErrorMessage(data, response.status), response.status, data);
  }

  return data as T;
}

export const soteriaApi = {
  getHealth(baseUrl: string): Promise<EngineHealth> {
    return requestJson<EngineHealth>(baseUrl, '/health', { method: 'GET' });
  },

  getAiHealth(baseUrl: string): Promise<AiHealth> {
    return requestJson<AiHealth>(baseUrl, '/api/ai/health', { method: 'GET' });
  },

  getRules(baseUrl: string): Promise<RulesResponse> {
    return requestJson<RulesResponse>(baseUrl, '/api/rules', { method: 'GET' });
  },

  analyzeSource(
    baseUrl: string,
    payload: SourceRequestPayload
  ): Promise<AnalysisReport> {
    return requestJson<AnalysisReport>(baseUrl, '/api/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateGraph(
    baseUrl: string,
    payload: SourceRequestPayload
  ): Promise<GraphResponse> {
    return requestJson<GraphResponse>(baseUrl, '/api/graph', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  requestAiRemediation(
    baseUrl: string,
    payload: {
      filename: string;
      source_code: string;
      finding: SecurityFinding | Record<string, unknown>;
    }
  ): Promise<RemediationResponse> {
    return requestJson<RemediationResponse>(baseUrl, '/api/ai/remediate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
