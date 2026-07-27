import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Avatar, Dropdown, Badge, Typography, theme, Tag, Popover } from 'antd';
import {
  DashboardOutlined,
  TeamOutlined,
  ClusterOutlined,
  CalendarOutlined,
  UserAddOutlined,
  ReadOutlined,
  TrophyOutlined,
  SoundOutlined,
  CloudServerOutlined,
  HeartOutlined,
  SettingOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  LogoutOutlined,
  BellOutlined,
  CrownOutlined,
} from '@ant-design/icons';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/auth';
import { message } from 'antd';
import client from '../api/client';
import StarryBackground from '../components/StarryBackground';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

const ALL_MENU_ITEMS = [
  { key: '/', icon: <DashboardOutlined />, label: '首页', adminOnly: false },
  { key: '/members', icon: <TeamOutlined />, label: '成员管理', adminOnly: false },
  { key: '/organization', icon: <ClusterOutlined />, label: '编制职级', adminOnly: false },
  { key: '/recruitment', icon: <UserAddOutlined />, label: '招新管理', adminOnly: true },
  { key: '/events', icon: <CalendarOutlined />, label: '活动管理', adminOnly: false },
  { key: '/training', icon: <ReadOutlined />, label: '训练考核', adminOnly: false },
  { key: '/competitive', icon: <TrophyOutlined />, label: '赛事竞技', adminOnly: false },
  { key: '/announcements', icon: <SoundOutlined />, label: '公告通知', adminOnly: false },
  { key: '/servers', icon: <CloudServerOutlined />, label: '服务器管理', adminOnly: true },
  { key: '/hr', icon: <HeartOutlined />, label: '人事社区', adminOnly: false },
  { key: '/settings', icon: <SettingOutlined />, label: '系统设置', adminOnly: true },
];

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, canManage } = useAuthStore();
  const { token: themeToken } = theme.useToken();


  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingRecruit, setPendingRecruit] = useState(0);
  const [pendingComplaints, setPendingComplaints] = useState(0);
  const [newEvents, setNewEvents] = useState(0);
  const [newTraining, setNewTraining] = useState(0);
  const dismissedKey = `st_dismissed_${user?.memberId || 'anon'}`;
  const [dismissed, setDismissed] = useState<Record<string, number>>(
    () => { try { return JSON.parse(sessionStorage.getItem(dismissedKey) || '{}'); } catch { return {}; } }
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dataReady = useRef(false);
  const [bellOpen, setBellOpen] = useState(false);

  // 跨会话修正：API 计数低于已消除值时重置，防止换浏览器/清 sessionStorage 后红点消失
  useEffect(() => {
    if (!dataReady.current) return;
    const upd = { ...dismissed };
    if ((upd.recruit || 0) > pendingRecruit) upd.recruit = pendingRecruit;
    if ((upd.complaints || 0) > pendingComplaints) upd.complaints = pendingComplaints;
    if ((upd.events || 0) > newEvents) upd.events = newEvents;
    if ((upd.training || 0) > newTraining) upd.training = newTraining;
    if ((upd.announce || 0) > unreadCount) upd.announce = unreadCount;
    if (JSON.stringify(upd) !== JSON.stringify(dismissed)) {
      setDismissed(upd);
      sessionStorage.setItem(dismissedKey, JSON.stringify(upd));
    }
  }, [pendingRecruit, pendingComplaints, newEvents, newTraining, unreadCount]);

  // 实际显示 = API计数 - 已消除计数（已消除钳制到 ≤ apiCount，防止跨会话吞红点）
  const showRecruit = Math.max(0, pendingRecruit - Math.min((dismissed.recruit || 0), pendingRecruit));
  const showComplaints = Math.max(0, pendingComplaints - Math.min((dismissed.complaints || 0), pendingComplaints));
  const showEvents = Math.max(0, newEvents - Math.min((dismissed.events || 0), newEvents));
  const showTraining = Math.max(0, newTraining - Math.min((dismissed.training || 0), newTraining));
  const showNotif = Math.max(0, unreadCount - Math.min((dismissed.announce || 0), unreadCount));
  const totalPending = showRecruit + showComplaints + showEvents + showTraining + showNotif;

  // 智能轮询：页面可见时 5s，切后台 30s，token 过期 401 拦截器自动处理
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    let delay = 5_000;

    const fetchCounts = () => {
      client.get('/overview-counts').then((r) => {
        if (r.data.success) {
          dataReady.current = true;
          setUnreadCount(r.data.data.unreadNotif || 0);
          setPendingRecruit(r.data.data.pendingRecruitment || 0);
          setPendingComplaints(r.data.data.pendingComplaints || 0);
          setNewEvents(r.data.data.newEvents || 0);
          setNewTraining(r.data.data.newTraining || 0);
        }
      }).catch(() => {});
    };

    const schedule = () => {
      clearInterval(timer);
      timer = setInterval(() => { fetchCounts(); schedule(); }, delay);
    };

    const onVisible = () => {
      delay = document.hidden ? 30_000 : 5_000;
      fetchCounts(); // 切回前台立刻刷新
      schedule();
    };

    fetchCounts();
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // 路由切换：消除对应红点（API 数据就绪后才执行，防止刷新时误清零）
  useEffect(() => {
    if (!dataReady.current) return;
    const upd = { ...dismissed };
    if (location.pathname.startsWith('/recruitment')) upd.recruit = pendingRecruit;
    if (location.pathname.startsWith('/hr')) upd.complaints = pendingComplaints;
    if (location.pathname.startsWith('/events')) upd.events = newEvents;
    if (location.pathname.startsWith('/training')) upd.training = newTraining;
    if (location.pathname.startsWith('/announcements')) {
      upd.announce = unreadCount;
      client.post('/notifications/read-all').catch(() => {});
    }
    if (JSON.stringify(upd) !== JSON.stringify(dismissed)) {
      setDismissed(upd);
      sessionStorage.setItem(dismissedKey, JSON.stringify(upd));
    }
  }, [location.pathname]);

  const menuItems = useMemo(() => {
    const items = canManage() ? ALL_MENU_ITEMS : ALL_MENU_ITEMS.filter((m) => !m.adminOnly);
    const badgeLabel = (text: string, count: number) => (
      <Badge count={count} size="small" offset={[6, 0]}>
        <span style={{ color: 'rgba(255,255,255,0.85)' }}>{text}</span>
      </Badge>
    );
    return items.map((item) => {
      if (item.key === '/recruitment' && showRecruit > 0) {
        return { ...item, label: badgeLabel(item.label as string, showRecruit) };
      }
      if (item.key === '/hr' && showComplaints > 0) {
        return { ...item, label: badgeLabel(item.label as string, showComplaints) };
      }
      if (item.key === '/events' && showEvents > 0) {
        return { ...item, label: badgeLabel(item.label as string, showEvents) };
      }
      if (item.key === '/training' && showTraining > 0) {
        return { ...item, label: badgeLabel(item.label as string, showTraining) };
      }
      if (item.key === '/announcements' && showNotif > 0) {
        return { ...item, label: badgeLabel(item.label as string, showNotif) };
      }
      return item;
    });
  }, [canManage, showRecruit, showComplaints, showEvents, showTraining, showNotif]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg','image/png','image/gif','image/webp'].includes(file.type)) {
      message.error('仅支持 JPG/PNG/GIF/WebP 格式');
      return;
    }
    if (file.size > 2 * 1024 * 1024) { message.error('图片大小不能超过 2MB'); return; }
    try {
      const form = new FormData(); form.append('file', file);
      const res = await client.post('/members/avatar', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (res.data.success) {
        const authStore = useAuthStore.getState();
        if (authStore.user) {
          const updatedUser = { ...authStore.user, qqAvatar: res.data.data.avatarUrl as string };
          useAuthStore.setState({ user: updatedUser });
          sessionStorage.setItem('st_user', JSON.stringify(updatedUser));
        }
        message.success('头像已更新');
      } else message.error(res.data.error || '上传失败');
    } catch { message.error('上传失败'); }
    finally { e.target.value = ''; }
  };

  const userMenu = {
    items: [
      { key: 'avatar', label: '更换头像' },
      { type: 'divider' as const },
      { key: 'profile', label: '个人信息' },
      { type: 'divider' as const },
      { key: 'logout', label: '退出登录', icon: <LogoutOutlined />, danger: true },
    ],
    onClick: ({ key }: { key: string }) => {
      if (key === 'avatar') fileInputRef.current?.click();
      if (key === 'profile') navigate(`/members/${user?.memberId}`);
      if (key === 'logout') handleLogout();
    },
  };

  return (
    <>
      <StarryBackground />
      <Layout style={{ height: '100vh', background: 'transparent', position: 'relative', zIndex: 1 }}>
      {/* 侧边栏 */}
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={220}
        style={{
          background: 'linear-gradient(180deg, rgba(42,42,42,0.45) 0%, rgba(35,35,35,0.45) 100%)',
          backdropFilter: 'blur(16px) saturate(140%)',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          borderRight: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        {/* Logo */}
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          {collapsed ? (
            <img src="/logo.png" alt="ST" style={{ height: 28, width: 28, objectFit: 'contain' }} />
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/logo.png" alt="ST" style={{ height: 28, width: 28, objectFit: 'contain' }} />
              <Text strong style={{ color: '#e8e6e3', fontSize: 16, letterSpacing: 3, fontWeight: 700 }}>
                ST · SQUAD
              </Text>
            </div>
          )}
        </div>

        {/* 导航菜单 */}
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: 'none', marginTop: 8, background: 'transparent' }}
        />
      </Sider>

      <Layout style={{ background: 'transparent' }}>
        {/* 顶栏 */}
        <Header
          style={{
            height: 56,
            padding: '0 24px',
            background: 'rgba(255,255,255,0.72)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,255,255,0.4)',
            boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
          }}
        >
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            style={{ fontSize: 16 }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {canManage() && <Tag color="gold" icon={<CrownOutlined />}>管理组</Tag>}
            <Popover
              trigger="click"
              open={bellOpen}
              onOpenChange={setBellOpen}
              placement="bottomRight"
              content={
                <div style={{ minWidth: 180, color: 'rgba(255,255,255,0.85)' }}>
                  {totalPending === 0 ? (
                    <div style={{ color: 'rgba(255,255,255,0.5)', padding: '6px 0' }}>当前无未读信息</div>
                  ) : (
                    <>
                      {showRecruit > 0 && <div style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => { setBellOpen(false); navigate('/recruitment'); }}>📋 {showRecruit} 条待审核申请</div>}
                      {showComplaints > 0 && <div style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => { setBellOpen(false); navigate('/hr'); }}>⚠ {showComplaints} 条待处理投诉</div>}
                      {showEvents > 0 && <div style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => { setBellOpen(false); navigate('/events'); }}>📅 {showEvents} 个活动可报名</div>}
                      {showTraining > 0 && <div style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => { setBellOpen(false); navigate('/training'); }}>📚 {showTraining} 个训练可报名</div>}
                      {showNotif > 0 && <div style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => { setBellOpen(false); navigate('/announcements'); }}>🔔 {showNotif} 条新公告</div>}
                    </>
                  )}
                </div>
              }
            >
              <span style={{ cursor: 'pointer' }}>
                <Badge count={totalPending} size="small">
                  <BellOutlined style={{ fontSize: 18, color: '#666' }} />
                </Badge>
              </span>
            </Popover>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" style={{ display: 'none' }} onChange={handleAvatarUpload} />
            <Dropdown menu={userMenu} placement="bottomRight">
              <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Avatar src={user?.qqAvatar} icon={<TeamOutlined />} size={32} style={{ backgroundColor: themeToken.colorPrimary }} />
                <Text style={{ maxWidth: 100 }} ellipsis>{user?.qqNickname || '队员'}</Text>
              </div>
            </Dropdown>
          </div>
        </Header>

        {/* 内容区 */}
        <Content
          style={{
            margin: 16,
            padding: 24,
            background: 'transparent',
            borderRadius: 8,
            overflow: 'auto',
            minHeight: 280,
          }}
        >
          <Outlet />
        </Content>
      </Layout>
    </Layout>
    </>
  );
}
