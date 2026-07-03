import type { Permission } from '../constants/index.js';

/** 登录用户（服务端 session 中存储） */
export interface AuthUser {
  id: string;
  qqOpenId: string;
  qqNickname: string;
  qqAvatar: string;
  memberId?: string;
  roleCodes: string[];
  execDirections: string[];
  permissions: Permission[];
}

/** 登录响应 */
export interface LoginResponse {
  token: string;
  user: {
    id: string;
    qqNickname: string;
    qqAvatar: string;
    memberId?: string;
    roleCodes: string[];
    execDirections: string[];
  };
}

/** QQ 互联回调参数 */
export interface QQCallbackParams {
  code: string;
  state: string;
}
