/** API 通用响应 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pending?: boolean;
}

/** 分页参数 */
export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

/** 分页响应 */
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** 列表筛选参数 */
export interface ListFilters {
  search?: string;
  status?: string;
  rank?: string;
  specialization?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
