import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { message, Modal, Button as AntButton } from 'antd';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import StarryBackground from '../components/StarryBackground';

/* ── 登录页主组件 ── */
export default function LoginPage() {
  /* ── 原有功能状态 ── */
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [errorModal, setErrorModal] = useState<{ open: boolean; message: string }>({ open: false, message: '' });
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  /* ── 表单状态 ── */
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);

  /* ── 登录提交（原有逻辑） ── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    setLoading(true);
    setShowForgotHint(false);
    try {
      const { data: res } = await client.post('/auth/login', { username, password });
      if (res.success) {
        const { token, user } = res.data;
        setAuth(token, user);
        message.success(`欢迎回来，${user.qqNickname}`);
        navigate('/', { replace: true });
      } else {
        setErrorModal({ open: true, message: res.error || '登录失败' });
      }
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string; showForgot?: boolean } } })?.response?.data;
      const msg = data?.error || '登录失败，请检查用户名和密码';
      setErrorModal({ open: true, message: msg });
      if (data?.showForgot) setShowForgotHint(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-8 overflow-hidden">
      <StarryBackground />
      <div className="relative z-10 w-full max-w-[420px] bg-white/85 backdrop-blur-md rounded-2xl shadow-2xl p-8">
        {/* 移动端 Logo */}
        <div className="lg:hidden flex items-center justify-center gap-2 text-lg font-semibold mb-12">
          <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Sparkles className="size-4 text-primary" />
          </div>
          <span>ST 战队管理系统</span>
        </div>

        {/* 标题 */}
        <div className="text-center mb-10">
          <img src="/logo.png" alt="ST 队徽" className="h-64 w-64 object-contain mx-auto mb-4" />
          <h1 className="text-3xl font-bold tracking-tight mb-2">欢迎回来！</h1>
          <p className="text-muted-foreground text-sm">请输入你的账号信息</p>
        </div>

        {/* 登录表单 */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="username" className="text-sm font-medium">用户名</Label>
            <Input
              id="username"
              type="text"
              placeholder="请输入用户名"
              value={username}
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
              required
              className="h-12 bg-background border-border/60 focus:border-primary"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-medium">密码</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-12 pr-10 bg-background border-border/60 focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors outline-none border-0 bg-transparent cursor-pointer"
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Checkbox id="remember" checked={remember} onCheckedChange={(v) => setRemember(!!v)} />
              <Label htmlFor="remember" className="text-sm font-normal cursor-pointer">保持登录 30 天</Label>
            </div>
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors outline-none border-0 bg-transparent cursor-pointer"
            >
              忘记密码？
            </button>
          </div>
          {showForgotHint && (
            <div className="text-sm text-red-500 text-right">
              密码错误？试试找回或联系管理员
            </div>
          )}

          <Button type="submit" className="w-full h-12 text-base font-medium" size="lg" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </Button>
        </form>

        {/* 注册链接 */}
        <div className="text-center text-sm text-muted-foreground mt-8">
          没有账号？{' '}
          <Link to="/register" className="text-foreground font-medium hover:underline">注册加入</Link>
        </div>
      </div>

      {/* ── 错误弹窗（保留 Ant Design） ── */}
      <Modal
        title="登录失败"
        open={errorModal.open}
        onCancel={() => setErrorModal({ open: false, message: '' })}
        footer={[<AntButton key="ok" type="primary" onClick={() => setErrorModal({ open: false, message: '' })}>知道了</AntButton>]}
      >
        <div style={{ fontSize: 16, padding: '12px 0', lineHeight: 2 }}>{errorModal.message}</div>
      </Modal>

      {/* ── 忘记密码弹窗（保留原封不动） ── */}
      <Modal
        title="忘记密码"
        open={forgotOpen}
        onCancel={() => setForgotOpen(false)}
        footer={[<AntButton key="ok" type="primary" onClick={() => setForgotOpen(false)}>知道了</AntButton>]}
      >
        <div style={{ fontSize: 20, lineHeight: 2, fontWeight: 700, textAlign: 'center', padding: '12px 0' }}>
          <p>密码都能忘？</p>
          <p>你是把脑子也落在出生点了吧。</p>
          <p>FOB 点位过目不忘，HAB 选址张口就来，</p>
          <p>一个你自己设置的密码你记不住？</p>
          <p style={{ marginTop: 16, fontSize: 16, fontWeight: 400 }}>建议自觉回新兵营重修基础科目——记忆力训练。</p>
          <p style={{ marginTop: 20, fontSize: 14, fontWeight: 400, color: '#c9a227' }}>
            实在想不起来，联系 <strong>战队桑代克diao猫</strong> 处理。
          </p>
        </div>
      </Modal>
    </div>
  );
}
