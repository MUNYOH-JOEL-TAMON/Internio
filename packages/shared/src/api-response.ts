export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code: string;
  errors: ApiErrorDetail[];
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface HealthStatusData {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  timestamp: string;
  database: 'connected' | 'unconfigured' | 'unreachable';
}
