import { useState } from 'react';
import { Card, Typography, Form, Input, Button, Divider, message, Space, Tabs, Table, Tag } from 'antd';
import { SaveOutlined, LockOutlined, TeamOutlined, AuditOutlined } from '@ant-design/icons';
import { useAuthStore } from '../stores/auth';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';

const { Title, Text } = Typography;

const ACTION_LABELS: Record<string, string> = {
  'member:create': '创建成员', 'member:update': '编辑成员', 'member:retire': '退役',
  'member:kick': '踢出', 'member:appoint': '委任', 'member:dismiss': '取消委任',
  'rank:promote': '晋升', 'rank:demote': '降级',
};

export default function SettingsPage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logPage, setLogPage] = useState(1);
  const [logPageSize, setLogPageSize] = useState(20);

  const [logLoaded, setLogLoaded] = useState(false);
  const [logLoading, setLogLoading] = useState(false);

  const fetchLogs = (page: number, pageSize?: number) => {
    const ps = pageSize || logPageSize;
    setLogLoading(true);
    client.get('/audit-logs', { params: { page, pageSize: ps } }).then((r) => {
      setLogs(r.data.data); setLogTotal(r.data.total); setLogPage(page); setLogPageSize(ps);
      setLogLoaded(true);
    }).catch(() => message.error('加载操作日志失败')).finally(() => setLogLoading(false));
  };

  const handleChangePwd = async (values: { oldPassword: string; newPassword: string }) => {
    setSaving(true);
    try {
      const res = await client.post('/auth/change-password', values);
      if (res.data.success) {
        message.success('密码已修改，请重新登录');
        logout();
        navigate('/login', { replace: true });
      }
      else message.error(res.data.error || '修改失败');
    } catch { message.error('操作失败'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>系统设置</Title>

      <Tabs defaultActiveKey="info" onChange={(key) => { if (key === 'audit' && !logLoaded) fetchLogs(1); }} items={[
        {
          key: 'info', label: <span><TeamOutlined /> 战队信息</span>,
          children: (
            <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
              <div style={{ textAlign: 'center', padding: 16 }}>
                <img src="/logo.png" alt="ST 队徽" style={{ width: 80, height: 80, margin: '0 auto 16px', display: 'block', objectFit: 'contain' }} />
                <Title level={4} style={{ margin: 0 }}>Special Tactics Team</Title>
                <Text type="secondary">ST 战队管理系统 v0.1.0</Text>
                <Divider />
                <div style={{ textAlign: 'left', maxWidth: 360, margin: '0 auto' }}>
                  <p><strong>战队全称：</strong>Special Tactics Team</p>
                  <p><strong>战队简称：</strong>ST</p>
                  <p><strong>编制体系：</strong>四级金字塔</p>
                  <p><strong>队标体系：</strong>[S.T.X] → -S.T.X- → =S.T.X=</p>
                  <p><strong>登录账号：</strong>{user?.qqNickname || '-'}</p>
                </div>
              </div>
            </Card>
          ),
        },
        {
          key: 'password', label: <span><LockOutlined /> 修改密码</span>,
          children: (
            <Card>
              <Form layout="inline" onFinish={handleChangePwd} style={{ maxWidth: 500 }}>
                <Form.Item name="oldPassword" rules={[{ required: true, message: '请输入当前密码' }]}>
                  <Input.Password placeholder="当前密码" />
                </Form.Item>
                <Form.Item name="newPassword" rules={[
                  { required: true, message: '请输入新密码' },
                  { min: 8, message: '至少8位' },
                  { pattern: /^(?=.*[a-zA-Z])(?=.*[0-9])/, message: '需包含字母和数字' },
                ]}>
                  <Input.Password placeholder="新密码（至少8位，含字母+数字）" />
                </Form.Item>
                <Form.Item>
                  <Button type="primary" icon={<SaveOutlined />} htmlType="submit" loading={saving}>修改</Button>
                </Form.Item>
              </Form>
            </Card>
          ),
        },
        {
          key: 'audit', label: <span><AuditOutlined /> 操作日志</span>,
          children: (
            <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
              <Table dataSource={logs} rowKey="id" size="small" loading={logLoading}
                pagination={{ current: logPage, pageSize: logPageSize, total: logTotal, showSizeChanger: true, pageSizeOptions: ['10','20','50','100'], onChange: (p, ps) => fetchLogs(p, ps), showTotal: (t) => `共 ${t} 条` }}
                columns={[
                  { title: '时间', dataIndex: 'createdAt', width: 160, render: (v: string) => new Date(v).toLocaleString() },
                  { title: '操作', dataIndex: 'action', width: 120, render: (v: string) => <Tag>{ACTION_LABELS[v] || v}</Tag> },
                  { title: '目标', dataIndex: 'target', width: 120, ellipsis: true },
                  { title: '详情', dataIndex: 'detail', ellipsis: true },
                ]}
              />
            </Card>
          ),
        },
      ]} />
    </div>
  );
}
