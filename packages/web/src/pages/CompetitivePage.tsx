import { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Space, Button, Modal, Form, Input, Select, message, Divider, DatePicker } from 'antd';
import { PlusOutlined, DeleteOutlined, LinkOutlined, UserAddOutlined, CalendarOutlined } from '@ant-design/icons';
import { useAuthStore } from '../stores/auth';
import { useSearchParams, useNavigate } from 'react-router-dom';
import client from '../api/client';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

interface Match {
  id: string; name: string; opponent: string; matchTime: string;
  ourScore: number; oppScore: number; result: string;
  factions: string; playerCount: number; mapName: string; mods: string;
  mvpMemberId: string; vodUrl: string; povUrl: string; reviewNotes: string;
  roster: Array<{ id: string; memberId: string; role: string; position: string }>;
}

interface MemberOption { id: string; gameId: string; qqNickname: string; }

const ROSTER_ROLE_LABELS: Record<string, string> = { starter: '首发', substitute: '替补' };
const POSITION_OPTIONS = ['SL', 'Medic', 'Rifleman', 'Vehicle', 'Pilot', 'Marksman', 'Engineer', 'AT'].map((v) => ({ value: v, label: v }));

export default function CompetitivePage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<Match | null>(null);
  const [detailOpen, setDetailOpen] = useState<Match | null>(null);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [rosterForm] = Form.useForm();
  const canManageComp = useAuthStore((s) => s.canManageCompetitive);
  const navigate = useNavigate();
  const [members, setMembers] = useState<MemberOption[]>([]);

  const [searchParams] = useSearchParams();

  const fetchMatches = (): Promise<Match[]> =>
    client.get('/matches').then((r) => { setMatches(r.data.data); return r.data.data; })
      .catch(() => { message.error('加载比赛列表失败'); return []; });
  useEffect(() => {
    fetchMatches().then((list: Match[]) => {
      const matchId = searchParams.get('match');
      if (matchId) {
        const m = list.find((x: Match) => x.id === matchId);
        if (m) { setDetailOpen(m); fetchMembers(); }
      }
    });
  }, []);

  const fetchMembers = () => {
    client.get('/members', { params: { status: 'active', pageSize: 200 } }).then((r) => {
      setMembers(r.data.data.map((m: MemberOption) => ({ id: m.id, gameId: m.gameId, qqNickname: m.qqNickname || m.gameId })));
    }).catch(() => {});
  };

  const handleCreate = async (values: Record<string, unknown>) => {
    try {
      if (values.matchTime && dayjs.isDayjs(values.matchTime)) {
        values.matchTime = (values.matchTime as dayjs.Dayjs).format('YYYY-MM-DD HH:mm');
      }
      const res = await client.post('/matches', values);
      if (res.data.success) { message.success('已创建'); setCreateOpen(false); createForm.resetFields(); fetchMatches(); }
    } catch { message.error('创建失败'); }
  };

  const handleResult = async (values: Record<string, string>) => {
    if (!editOpen) return;
    try {
      const res = await client.put(`/matches/${editOpen.id}`, values);
      if (res.data.success) { message.success('已更新'); setEditOpen(null); fetchMatches(); }
    } catch { message.error('更新失败'); }
  };

  const refreshDetail = async (matchId: string) => {
    try {
      const res = await client.get(`/matches/${matchId}`);
      if (res.data.success) setDetailOpen(res.data.data);
    } catch {}
  };

  const handleAddRoster = async (values: { memberId: string; role: string; position?: string }) => {
    if (!detailOpen) return;
    try {
      const res = await client.post(`/matches/${detailOpen.id}/roster`, values);
      if (res.data.success) { message.success('已添加队员'); rosterForm.resetFields(); refreshDetail(detailOpen.id); }
      else message.error(res.data.error);
    } catch { message.error('添加失败'); }
  };

  const handleRemoveRoster = async (rosterId: string) => {
    if (!detailOpen) return;
    try {
      const res = await client.delete(`/matches/${detailOpen.id}/roster/${rosterId}`);
      if (res.data.success) { message.success('已移除'); refreshDetail(detailOpen.id); }
      else message.error(res.data.error);
    } catch { message.error('移除失败'); }
  };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>赛事竞技管理</Title>
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={canManageComp() ? <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>创建比赛</Button> : undefined}>
        <Table dataSource={matches} rowKey="id" pagination={false} size="middle"
          columns={[
            { title: '比赛名称', dataIndex: 'name', width: 160, render: (v: string) => v || '-' },
            { title: '对手', dataIndex: 'opponent', width: 130 },
            { title: '时间', dataIndex: 'matchTime', width: 100 },
            { title: '票数', key: 'score', width: 90, render: (_: unknown, r: Match) => (
              <span style={{ fontWeight: 600 }}>{(r.ourScore ?? '-')} : {(r.oppScore ?? '-')}</span>
            )},
            { title: '结果', dataIndex: 'result', width: 70, render: (v: string) => v ? <Tag color={v === 'win' ? '#52c41a' : v === 'loss' ? '#f5222d' : '#fa8c16'}>{v === 'win' ? '胜' : v === 'loss' ? '负' : '平'}</Tag> : <Tag>未定</Tag> },
            { title: '回放/视角', key: 'links', width: 80, render: (_: unknown, r: Match) => (
              <Space size={4}>
                {r.vodUrl && <a href={r.vodUrl} target="_blank"><LinkOutlined /></a>}
                {r.povUrl && <a href={r.povUrl} target="_blank" style={{ color: '#fa8c16' }}><LinkOutlined /></a>}
              </Space>
            )},
            { title: '操作', key: 'action', width: 180, render: (_: unknown, r: Match) => (
              <Space size={4}>
                <Button size="small" onClick={() => { setDetailOpen(r); fetchMembers(); }}>详情</Button>
                {canManageComp() && <Button size="small" onClick={() => { fetchMembers(); setEditOpen(r); editForm.setFieldsValue(r); }}>录入结果</Button>}
                {canManageComp() && <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
                  Modal.confirm({
                    title: '确认删除', content: `确定要删除这场比赛吗？参赛名单和积分记录将一并删除。`,
                    okText: '删除', okButtonProps: { danger: true },
                    onOk: async () => {
                      try {
                        const res = await client.delete(`/matches/${r.id}`);
                        if (res.data.success) { message.success('已删除'); fetchMatches(); }
                        else message.error(res.data.error);
                      } catch { message.error('删除失败'); }
                    },
                  });
                }} />}
              </Space>
            )},
          ]} />
      </Card>

      {/* 创建 */}
      <Modal title="创建比赛" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={() => createForm.submit()}>
        <Form form={createForm} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="name" label="比赛名称"><Input placeholder="如: 2026春季联赛决赛" /></Form.Item>
          <Form.Item name="opponent" label="对手战队" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="matchTime" label="比赛时间" rules={[{ required: true }]}>
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="选择比赛时间" />
          </Form.Item>
          <Form.Item name="server" label="服务器"><Input /></Form.Item>
          <Form.Item name="factions" label="双方阵营"><Input placeholder="如: 美军 vs 俄军" /></Form.Item>
          <Form.Item name="playerCount" label="参赛人数"><Input type="number" placeholder="如: 30" /></Form.Item>
          <Form.Item name="mapName" label="比赛地图"><Input placeholder="如: Gorodok" /></Form.Item>
          <Form.Item name="mods" label="模组"><Input placeholder="如: SquadOps v2" /></Form.Item>
        </Form>
      </Modal>

      {/* 录入结果 */}
      <Modal title="录入比赛结果" open={!!editOpen} onCancel={() => setEditOpen(null)} onOk={() => editForm.submit()}>
        <Form form={editForm} layout="vertical" onFinish={handleResult}>
          <Form.Item name="ourScore" label="我方票数"><Input type="number" /></Form.Item>
          <Form.Item name="oppScore" label="对方票数"><Input type="number" /></Form.Item>
          <Form.Item name="result" label="结果"><Select options={[{ value: 'win', label: '胜' }, { value: 'loss', label: '负' }, { value: 'draw', label: '平' }]} /></Form.Item>
          <Form.Item name="mvpMemberId" label="MVP">
            <Select showSearch allowClear placeholder="选择 MVP" filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())}
              options={members.map((m) => ({ value: m.id, label: `${m.qqNickname || m.gameId}` }))} />
          </Form.Item>
          <Form.Item name="vodUrl" label="回放视频链接"><Input placeholder="https://..." /></Form.Item>
          <Form.Item name="povUrl" label="队员第一视角链接"><Input placeholder="https://..." /></Form.Item>
          <Form.Item name="reviewNotes" label="复盘笔记"><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>

      {/* 详情 */}
      <Modal title="比赛详情" open={!!detailOpen} onCancel={() => setDetailOpen(null)} footer={null} width={700}
        style={{ top: 20 }} styles={{ body: { maxHeight: 'calc(100vh - 120px)', overflow: 'auto' as const } }}>
        {detailOpen && (
          <div>
            <p><strong>比赛名称：</strong>{detailOpen.name || '-'} <Button size="small" icon={<CalendarOutlined />} onClick={() => navigate('/events')}>查看关联活动</Button></p>
            <p><strong>对手：</strong>{detailOpen.opponent}</p>
            <p><strong>阵营：</strong>{detailOpen.factions || '-'}</p>
            <p><strong>人数：</strong>{detailOpen.playerCount || '-'}</p>
            <p><strong>地图：</strong>{detailOpen.mapName || '-'}</p>
            <p><strong>模组：</strong>{detailOpen.mods || '-'}</p>
            <p><strong>时间：</strong>{detailOpen.matchTime}</p>
            <p><strong>票数：</strong>{detailOpen.ourScore ?? '-'} : {detailOpen.oppScore ?? '-'}</p>
            <p><strong>MVP：</strong>{(() => { const m = members.find((x) => x.id === detailOpen.mvpMemberId); return m ? (m.qqNickname || m.gameId) : (detailOpen.mvpMemberId || '-'); })()}</p>
            <p><strong>回放视频：</strong>{detailOpen.vodUrl ? <a href={detailOpen.vodUrl} target="_blank">{detailOpen.vodUrl}</a> : '-'}</p>
            <p><strong>第一视角：</strong>{detailOpen.povUrl ? <a href={detailOpen.povUrl} target="_blank">{detailOpen.povUrl}</a> : '-'}</p>
            <p><strong>复盘笔记：</strong></p>
            <pre style={{ whiteSpace: 'pre-wrap', background: 'rgba(255,255,255,0.06)', padding: 12, borderRadius: 6, color: 'rgba(255,255,255,0.85)' }}>{detailOpen.reviewNotes || '暂无'}</pre>

            {canManageComp() && (
              <>
                <Divider />
                <Text strong>参赛名单 ({detailOpen.roster?.length || 0} 人)</Text>

                {/* 已有名单 */}
                <Table
                  dataSource={detailOpen.roster || []} rowKey="id" size="small" pagination={false}
                  style={{ marginTop: 8 }}
                  locale={{ emptyText: '暂未添加队员' }}
                  columns={[
                    { title: '队员', key: 'member', render: (_, r) => {
                      const m = members.find((x) => x.id === (r as Record<string, unknown>).memberId);
                      return m ? `${m.qqNickname || m.gameId}` : (r as Record<string, unknown>).memberId as string;
                    }},
                    { title: '角色', dataIndex: 'role', width: 70, render: (v: string) => <Tag color={v === 'starter' ? '#1890ff' : '#fa8c16'}>{ROSTER_ROLE_LABELS[v] || v}</Tag> },
                    { title: '位置', dataIndex: 'position', width: 90, render: (v: string) => v || '-' },
                    { title: '', key: 'action', width: 50, render: (_, r) => {
                      const roster = r as Record<string, unknown>;
                      const memberName = members.find((x) => x.id === roster.memberId)?.qqNickname || roster.memberId;
                      return (
                        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
                          Modal.confirm({
                            title: '确认移除', content: `确定要移除「${memberName}」吗？`,
                            okText: '移除', okButtonProps: { danger: true },
                            onOk: () => handleRemoveRoster(roster.id as string),
                          });
                        }} />
                      );
                    }},
                  ]}
                />

                {/* 添加队员 */}
                <Form form={rosterForm} layout="inline" onFinish={handleAddRoster} style={{ marginTop: 12, gap: 8 }}>
                  <Form.Item name="memberId" rules={[{ required: true, message: '请选择队员' }]}>
                    <Select
                      showSearch placeholder="选择队员" style={{ width: 200 }}
                      filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())}
                      options={members.map((m) => ({ value: m.id, label: `${m.qqNickname || m.gameId}` }))}
                    />
                  </Form.Item>
                  <Form.Item name="role" rules={[{ required: true }]} initialValue="starter">
                    <Select style={{ width: 90 }} options={[{ value: 'starter', label: '首发' }, { value: 'substitute', label: '替补' }]} />
                  </Form.Item>
                  <Form.Item name="position">
                    <Select style={{ width: 110 }} placeholder="位置(可选)" allowClear options={POSITION_OPTIONS} />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" icon={<UserAddOutlined />}>添加</Button>
                  </Form.Item>
                </Form>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
