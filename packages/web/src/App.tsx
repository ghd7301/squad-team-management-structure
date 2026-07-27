import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore } from './stores/auth';
import { useEffect } from 'react';
import MainLayout from './layouts/MainLayout';
import LoginPage from './pages/Login';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/Dashboard';
import MembersPage from './pages/members/MembersPage';
import MemberDetailPage from './pages/members/MemberDetailPage';
import OrganizationPage from './pages/OrganizationPage';
import EventsPage from './pages/EventsPage';
import TrainingPage from './pages/TrainingPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import ServersPage from './pages/ServersPage';
import RecruitmentPage from './pages/RecruitmentPage';
import HrPage from './pages/HrPage';
import CompetitivePage from './pages/CompetitivePage';
import SettingsPage from './pages/SettingsPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn());
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  return <ValidateToken>{children}</ValidateToken>;
}

/** 启动时用 API 验证 token 是否有效，无效则清空并跳转 */
function ValidateToken({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  useEffect(() => {
    const t = sessionStorage.getItem('st_token');
    if (!t) return;
    const controller = new AbortController();
    fetch('/api/overview-counts', { headers: { Authorization: `Bearer ${t}` }, signal: controller.signal })
      .then((r) => { if (r.status === 401) throw new Error('expired'); })
      .catch((e) => {
        if (e.message === 'expired') {
          sessionStorage.removeItem('st_token');
          sessionStorage.removeItem('st_user');
          navigate('/login', { replace: true });
        }
      });
    return () => controller.abort();
  }, []);
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const canManage = useAuthStore((s) => s.canManage());
  if (!canManage) return <div style={{ padding: 40, textAlign: 'center' }}><h3>权限不足</h3><p>此页面仅对管理组开放</p></div>;
  return <>{children}</>;
}

function AdminOrExecRoute({ children, execDir }: { children: React.ReactNode; execDir: string }) {
  const canManage = useAuthStore((s) => s.canManage());
  const hasExec = useAuthStore((s) => (s.user?.execDirections || []).includes(execDir));
  if (!canManage && !hasExec) return <div style={{ padding: 40, textAlign: 'center' }}><h3>权限不足</h3><p>此页面仅对管理组或相关执行组开放</p></div>;
  return <>{children}</>;
}

function AdminOrServerExecRoute({ children }: { children: React.ReactNode }) {
  const canManage = useAuthStore((s) => s.canManage());
  const hasExec = useAuthStore((s) => (s.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d)));
  if (!canManage && !hasExec) return <div style={{ padding: 40, textAlign: 'center' }}><h3>权限不足</h3><p>此页面仅对管理组或服务器方向执行组开放</p></div>;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="members" element={<MembersPage />} />
        <Route path="members/:id" element={<MemberDetailPage />} />
        <Route path="organization" element={<OrganizationPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="recruitment" element={<AdminOrExecRoute execDir="exec_recruit"><RecruitmentPage /></AdminOrExecRoute>} />
        <Route path="training" element={<TrainingPage />} />
        <Route path="competitive" element={<CompetitivePage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="servers" element={<AdminOrServerExecRoute><ServersPage /></AdminOrServerExecRoute>} />
        <Route path="hr" element={<HrPage />} />
        <Route path="settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
