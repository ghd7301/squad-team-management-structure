import { useEffect, useState, useMemo } from 'react';
import { Space, Typography, Table, Button, Modal, Form, Input, message } from 'antd';
import { TeamOutlined, CrownOutlined, PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { MemberRank, RANK_LABELS, Specialization, SPECIALIZATION_LABELS, RANK_COLORS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';
import StatusBadge, { RANK_STATUS, SPEC_STATUS } from '@/components/ui/status-badge';

const { Title, Text } = Typography;
const RANK_ORDER_ASC = [MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE];

interface Member {
  id: string; gameId: string; qqNickname: string; rank: string; specializations: string[]; execDirections: string[]; joinDate: string;
}

interface Direction {
  id: string; code: string; name: string; description: string | null;
}

export default function OrganizationPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [directions, setDirections] = useState<Direction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dirOpen, setDirOpen] = useState(false);
  const [dirForm] = Form.useForm();
  const [editingDir, setEditingDir] = useState<Direction | null>(null);
  const [editForm] = Form.useForm();
  const isManagement = useAuthStore((s) => s.isManagement);

  const fetchDirs = () => client.get('/directions').then((r) => setDirections(r.data.data)).catch(() => {});

  useEffect(() => {
    setLoading(true);
    Promise.all([
      client.get('/members', { params: { status: 'active', pageSize: 9999 } }),
      client.get('/directions'),
    ])
      .then(([membersRes, dirsRes]) => {
        setMembers(membersRes.data.data);
        setDirections(dirsRes.data.data);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const handleCreateDir = async (values: { code: string; name: string; description?: string }) => {
    try {
      const res = await client.post('/directions', values);
      if (res.data.success) {
        // 先刷新列表，再提示成功，确保用户看到新方向
        await fetchDirs();
        message.success('方向已创建');
        setDirOpen(false);
        dirForm.resetFields();
      }
      else message.error(res.data.error);
    } catch { message.error('创建失败'); }
  };

  const handleEditDir = async (values: { name: string; description?: string }) => {
    if (!editingDir) return;
    try {
      const res = await client.put(`/directions/${editingDir.id}`, values);
      if (res.data.success) { await fetchDirs(); message.success('方向已更新'); setEditingDir(null); }
      else message.error(res.data.error);
    } catch { message.error('更新失败'); }
  };

  const handleDeleteDir = (dir: Direction) => {
    const count = (membersByDir[dir.code] || []).length;
    Modal.confirm({
      title: '确认删除',
      content: count > 0 ? `「${dir.name}」下还有 ${count} 名成员，删除后成员的该方向将被清空。确认删除？` : `确定要删除「${dir.name}」吗？`,
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await client.delete(`/directions/${dir.id}`);
          if (res.data.success) { await fetchDirs(); message.success('方向已删除'); }
          else message.error(res.data.error);
        } catch { message.error('删除失败'); }
      },
    });
  };

  const byRank = useMemo(() => {
    const map: Record<string, Member[]> = {};
    members.forEach((m) => { if (!map[m.rank]) map[m.rank] = []; map[m.rank].push(m); });
    return map;
  }, [members]);

  const membersByDir = useMemo(() => {
    const map: Record<string, Member[]> = {};
    members.forEach((m) => { m.execDirections.forEach((code) => { if (!map[code]) map[code] = []; map[code].push(m); }); });
    return map;
  }, [members]);

  if (error) return <div style={{ padding: 40, textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>数据加载失败，请刷新重试</div>;
  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>加载中...</div>;

  const dirName = (code: string) => directions.find((d) => d.code === code)?.name || code;

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>编制与职级</Title>

      {/* ═══ 四级金字塔 ═══ */}
      <div
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 mb-4"
      >
        <h3 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <TeamOutlined /> 四级金字塔
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '16px 0', maxWidth: 700, margin: '0 auto' }}>
          <PyramidRow label={RANK_LABELS[MemberRank.ELITE]} count={(byRank.elite || []).length} pct={38} color={RANK_COLORS.elite} />
          <div style={{ color: '#999', fontSize: 12 }}>↑</div>
          <PyramidRow label={RANK_LABELS[MemberRank.MEMBER]} count={(byRank.member || []).length} pct={58} color={RANK_COLORS.member} />
          <div style={{ color: '#999', fontSize: 12 }}>↑</div>
          <PyramidRow label={RANK_LABELS[MemberRank.RESERVE]} count={(byRank.reserve || []).length} pct={79} color={RANK_COLORS.reserve} />
          <div style={{ color: '#999', fontSize: 12 }}>↑</div>
          <PyramidRow label={RANK_LABELS[MemberRank.RECRUIT]} count={(byRank.recruit || []).length} pct={100} color={RANK_COLORS.recruit} />
        </div>
      </div>

      {/* ═══ 执行组方向 ═══ */}
      <div
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 mb-4"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-gray-800 flex items-center gap-2">
            <CrownOutlined /> 执行组方向
          </h3>
          {isManagement() && <Button icon={<PlusOutlined />} onClick={() => setDirOpen(true)}>新建方向</Button>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
          {directions.map((dir) => {
            const dirMembers = membersByDir[dir.code] || [];
            return (
              <div
                key={dir.id}
                className="rounded-lg border border-gray-100 bg-gray-50 p-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <h4 className="text-sm font-semibold text-gray-700 mb-1">{dir.name}</h4>
                    {dir.description && <Text type="secondary" style={{ fontSize: 12 }}>{dir.description}</Text>}
                  </div>
                  {isManagement() && (
                    <Space size={4} style={{ flexShrink: 0, marginLeft: 8 }}>
                      <Button size="small" icon={<EditOutlined />} onClick={() => { setEditingDir(dir); editForm.setFieldsValue({ name: dir.name, description: dir.description || '' }); }} />
                      <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDeleteDir(dir)} />
                    </Space>
                  )}
                </div>
                {dirMembers.length === 0 ? <div style={{ marginTop: 8 }}><Text type="secondary">暂未分配</Text></div> : dirMembers.map((m) => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                    <Space size={4}>
                      <StatusBadge status={RANK_STATUS[m.rank]}>{RANK_LABELS[m.rank]}</StatusBadge>
                      <span style={{ fontSize: 13 }}>{m.qqNickname}</span>
                    </Space>
                    <Space size={2}>{m.specializations.map((s) => <StatusBadge key={s} status={SPEC_STATUS[s]}>{SPECIALIZATION_LABELS[s as Specialization]}</StatusBadge>)}</Space>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* ═══ 按等级分组卡片 ═══ */}
      {RANK_ORDER_ASC.map((rank) => {
        const list = byRank[rank] || [];
        if (list.length === 0) return null;
        return (
          <div
            key={rank}
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 mb-4"
          >
            <h3 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <StatusBadge status={RANK_STATUS[rank]}>{RANK_LABELS[rank]}</StatusBadge>
              <span>共 {list.length} 人</span>
            </h3>
            <Table dataSource={list} rowKey="id" size="middle" pagination={false}
              columns={[
                { title: '游戏 ID', dataIndex: 'qqNickname', render: (v: string) => <code style={{ fontSize: 15 }}>{v}</code> },
                { title: '专精', key: 'spec', width: 140, render: (_: unknown, r: Member) => r.specializations.map((s) => <StatusBadge key={s} status={SPEC_STATUS[s]}>{SPECIALIZATION_LABELS[s as Specialization]}</StatusBadge>) },
                { title: '执行组方向', key: 'dirs', render: (_: unknown, r: Member) => r.execDirections.length > 0 ? <Space size={2} wrap>{r.execDirections.map((code) => <StatusBadge key={code} status="direction">{dirName(code)}</StatusBadge>)}</Space> : '-' },
                { title: '入队', dataIndex: 'joinDate', width: 100 },
              ]} />
          </div>
        );
      })}

      <Modal title="新建执行组方向" open={dirOpen} onOk={() => dirForm.submit()} onCancel={() => setDirOpen(false)}>
        <Form form={dirForm} layout="vertical" onFinish={handleCreateDir}>
          <Form.Item name="code" label="方向代码"
            rules={[
              { required: true, message: '请输入方向代码' },
              { pattern: /^[a-z][a-z0-9_]*$/, message: '小写字母开头，可含数字和下划线' },
            ]}
            help="英文标识，如 exec_logistics">
            <Input placeholder="如: exec_logistics" />
          </Form.Item>
          <Form.Item name="name" label="方向名称"
            rules={[
              { required: true, message: '请输入方向名称' },
              { validator: (_, v) => v?.trim() ? Promise.resolve() : Promise.reject('名称不能为空') },
            ]}>
            <Input placeholder="如: 后勤管理" />
          </Form.Item>
          <Form.Item name="description" label="说明"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>

      <Modal title="编辑执行组方向" open={!!editingDir} onOk={() => editForm.submit()} onCancel={() => setEditingDir(null)}>
        <Form form={editForm} layout="vertical" onFinish={handleEditDir}>
          <Form.Item name="name" label="方向名称" rules={[{ required: true, message: '请输入方向名称' }]}>
            <Input placeholder="如: 后勤管理" />
          </Form.Item>
          <Form.Item name="description" label="说明"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

function PyramidRow({ label, count, pct, color }: { label: string; count: number; pct: number; color: string }) {
  return (
    <div
      className="hover:scale-105 transition-transform duration-200"
      style={{ width: `${pct}%`, minWidth: 160, height: 34, background: color, borderRadius: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600, fontSize: 13, opacity: count > 0 ? 1 : 0.35 }}
    >
      {label} · {count}人
    </div>
  );
}
