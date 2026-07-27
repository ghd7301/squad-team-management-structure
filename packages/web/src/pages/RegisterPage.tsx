import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { message } from 'antd';
import { Sparkles } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function RegisterPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [blacklisted, setBlacklisted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [inviteCode, setInviteCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [gameId, setGameId] = useState('');
  const [steamId, setSteamId] = useState('');
  const [source, setSource] = useState('');

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!inviteCode) e.inviteCode = '请输入邀请码';
    if (!username) e.username = '请设置用户名';
    else if (username.length < 2) e.username = '用户名至少2位';
    else if (!/^[a-zA-Z0-9_]+$/.test(username)) e.username = '仅允许英文、数字、下划线';
    if (!password) e.password = '请设置密码';
    else if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) e.password = '至少8位且含字母+数字';
    if (!gameId) e.gameId = '请输入游戏ID';
    if (!steamId) e.steamId = '请输入Steam64位ID';
    else if (!/^7656119\d{10}$/.test(steamId)) e.steamId = '应以7656119开头的17位数字';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, gameId, steamId, inviteCode, source }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.pending) {
          setBlacklisted(!!data.blacklisted);
          setSubmitted(true);
        } else if (data.data) {
          const { token, user } = data.data;
          setAuth(token, user);
          message.success('绑定成功！欢迎回来');
          navigate('/', { replace: true });
        }
      } else {
        message.error(data.error || '注册失败');
      }
    } catch {
      message.error('注册失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-8"
      style={{ backgroundImage: "url('/bgf.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
    >
      <div className="w-full max-w-[420px] bg-background/60 backdrop-blur-sm rounded-xl p-8 shadow-lg">

        {/* 移动端 Logo */}
        <div className="lg:hidden flex items-center justify-center gap-2 text-lg font-semibold mb-12">
          <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Sparkles className="size-4 text-primary" />
          </div>
          <span>ST 战队管理系统</span>
        </div>

        {/* 队徽 + 标题 */}
        <div className="text-center mb-10">
          <img src="/logo.png" alt="ST 队徽" className="h-64 w-64 object-contain mx-auto mb-4" />
          <h1 className="text-3xl font-bold tracking-tight mb-2">加入 ST 战队</h1>
          <p className="text-muted-foreground text-sm">填写信息完成注册</p>
        </div>

        {submitted ? (
          <div className="text-center py-8">
            <div className="text-5xl mb-4">{blacklisted ? '🚫' : '📋'}</div>
            <h2 className="text-xl font-semibold mb-2">
              {blacklisted ? '账号已被限制' : '申请已提交，等待审核'}
            </h2>
            <p className="text-muted-foreground text-sm mb-6">
              {blacklisted
                ? '你的 Steam 账号已被列入黑名单，如有疑问请联系管理层。'
                : (<>
                    预计 1-2 个工作日内完成审核，审核通过后即可登录。
                    <br />如有疑问请联系管理层。
                  </>)
              }
            </p>
            <Link to="/login">
              <Button>返回登录页</Button>
            </Link>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="inviteCode" className="text-sm font-medium">邀请码</Label>
                <Input
                  id="inviteCode"
                  placeholder="邀请码（向管理员获取）"
                  value={inviteCode}
                  onChange={(e) => { setInviteCode(e.target.value); setErrors((prev) => ({ ...prev, inviteCode: '' })); }}
                  className={`h-12 bg-background border-border/60 focus:border-primary ${errors.inviteCode ? 'border-red-500' : ''}`}
                />
                {errors.inviteCode && <p className="text-xs text-red-500">{errors.inviteCode}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reg-username" className="text-sm font-medium">用户名</Label>
                <Input
                  id="reg-username"
                  placeholder="用户名（英文+数字）"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setErrors((prev) => ({ ...prev, username: '' })); }}
                  className={`h-12 bg-background border-border/60 focus:border-primary ${errors.username ? 'border-red-500' : ''}`}
                />
                {errors.username && <p className="text-xs text-red-500">{errors.username}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reg-password" className="text-sm font-medium">密码</Label>
                <Input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="密码（至少8位，含字母+数字）"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrors((prev) => ({ ...prev, password: '' })); }}
                  className={`h-12 bg-background border-border/60 focus:border-primary ${errors.password ? 'border-red-500' : ''}`}
                />
                {errors.password && <p className="text-xs text-red-500">{errors.password}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reg-gameId" className="text-sm font-medium">Squad 游戏ID</Label>
                <Input
                  id="reg-gameId"
                  placeholder="Squad 游戏ID"
                  value={gameId}
                  onChange={(e) => { setGameId(e.target.value); setErrors((prev) => ({ ...prev, gameId: '' })); }}
                  className={`h-12 bg-background border-border/60 focus:border-primary ${errors.gameId ? 'border-red-500' : ''}`}
                />
                {errors.gameId && <p className="text-xs text-red-500">{errors.gameId}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reg-steamId" className="text-sm font-medium">Steam 64位ID</Label>
                <Input
                  id="reg-steamId"
                  placeholder="Steam 64位ID（17位数字）"
                  value={steamId}
                  onChange={(e) => { setSteamId(e.target.value); setErrors((prev) => ({ ...prev, steamId: '' })); }}
                  className={`h-12 bg-background border-border/60 focus:border-primary ${errors.steamId ? 'border-red-500' : ''}`}
                />
                {errors.steamId && <p className="text-xs text-red-500">{errors.steamId}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reg-source" className="text-sm font-medium">来源（选填）</Label>
                <Input
                  id="reg-source"
                  placeholder="从哪里知道的ST战队"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="h-12 bg-background border-border/60 focus:border-primary"
                />
              </div>

              <Button type="submit" className="w-full h-12 text-base font-medium" size="lg" disabled={loading}>
                {loading ? '注册中...' : '注册'}
              </Button>
            </form>

            <div className="text-center text-sm text-muted-foreground mt-8">
              已有账号？{' '}
              <Link to="/login" className="text-foreground font-medium hover:underline">返回登录</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
