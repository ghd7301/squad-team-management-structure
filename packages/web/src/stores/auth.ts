import { create } from 'zustand';

interface UserInfo {
  id: string;
  qqNickname: string;
  qqAvatar: string;
  memberId?: string;
  roleCodes: string[];
  execDirections: string[];
}

interface AuthState {
  token: string | null;
  user: UserInfo | null;
  setAuth: (token: string, user: UserInfo) => void;
  logout: () => void;
  isLoggedIn: () => boolean;
  isManagement: () => boolean;
  canManage: () => boolean;
  canAddMember: () => boolean;
  isManagementOrExec: () => boolean;
  canManageCompetitive: () => boolean;
}

const MANAGEMENT_ROLES = ['captain', 'vice_captain'];

function loadUser(): UserInfo | null {
  try {
    const raw = localStorage.getItem('st_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveUser(user: UserInfo | null) {
  if (user) {
    localStorage.setItem('st_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('st_user');
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem('st_token'),
  user: loadUser(),
  setAuth: (token, user) => {
    localStorage.setItem('st_token', token);
    saveUser(user);
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem('st_token');
    localStorage.removeItem('st_user');
    // 清理旧版和新版 st_dismissed（按 memberId 的）
    localStorage.removeItem('st_dismissed');
    const memberId = get().user?.memberId;
    if (memberId) localStorage.removeItem(`st_dismissed_${memberId}`);
    set({ token: null, user: null });
  },
  isLoggedIn: () => !!get().token,
  isManagement: () => {
    const roles = get().user?.roleCodes || [];
    return roles.some((r) => MANAGEMENT_ROLES.includes(r));
  },
  canManage: () => {
    return get().isManagement();
  },
  canAddMember: () => {
    const user = get().user;
    if (!user) return false;
    const roles = user.roleCodes || [];
    if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
    return (user.execDirections || []).includes('exec_hr');
  },
  /** 管理层或任意执行组成员 */
  isManagementOrExec: () => {
    const user = get().user;
    if (!user) return false;
    const roles = user.roleCodes || [];
    if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
    return (user.execDirections || []).length > 0;
  },
  /** 管理层或竞技方向执行组 */
  canManageCompetitive: () => {
    const user = get().user;
    if (!user) return false;
    const roles = user.roleCodes || [];
    if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
    return (user.execDirections || []).includes('exec_competitive');
  },
}));
