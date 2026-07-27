import { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Space, Button, Row, Col, Statistic, Modal, Form, Input, Select, DatePicker, InputNumber, message } from 'antd';
import { CalendarOutlined, TeamOutlined, PlusOutlined, DownloadOutlined } from '@ant-design/icons';
import { EventType, EVENT_TYPE_LABELS, MemberRank, RANK_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const EVENT_COLORS: Record<string, string> = {
  official_match: '#f5222d', training_match: '#1890ff', new_recruit: '#52c41a',
  internal_scrim: '#722ed1', teambuild: '#eb2f96', tag_exam: '#fa8c16',
  meeting: '#13c2c2', review: '#2f54eb',
};

interface EventData {
  id: string; title: string; type: string; startTime: string; endTime: string;
  maxAttendees: number; allowedRanks: string | null; location: string;
  notice: string | null; matchId: string | null;
  registrations: { id: string; memberId: string; status: string }[];
}

function parseAllowedRanks(raw: string | null): string[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventData[]>([]);
  const canManage = useAuthStore((s) => s.canManage);
  const isHrExec = useAuthStore((s) => (s.user?.execDirections || []).includes('exec_hr'));
  const isCompExec = useAuthStore((s) => (s.user?.execDirections || []).includes('exec_competitive'));
  const navigate = useNavigate();
  const myMemberId = useAuthStore((s) => s.user?.memberId);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  // 活动类型可选范围：管理层全开，执行组可创建开会/复盘/团建，普通队员仅团建
  const isExec = useAuthStore((s) => (s.user?.execDirections || []).length > 0);
  const eventTypeOptions = (() => {
    if (canManage()) return Object.values(EventType).map((t) => ({ value: t, label: EVENT_TYPE_LABELS[t] }));
    if (isExec) return [EventType.MEETING, EventType.REVIEW, EventType.TEAMBUILD].map((t) => ({ value: t, label: EVENT_TYPE_LABELS[t] }));
    return [{ value: EventType.TEAMBUILD, label: EVENT_TYPE_LABELS[EventType.TEAMBUILD] }];
  })();

  const rankOptions = Object.values(MemberRank).map((r) => ({ value: r, label: RANK_LABELS[r] }));

  const fetchEvents = () => { client.get('/events').then((r) => setEvents(r.data.data)).catch(() => message.error('加载活动列表失败')); };
  useEffect(() => { fetchEvents(); }, []);

  const handleCreate = async (values: Record<string, unknown>) => {
    const range = values.timeRange as dayjs.Dayjs[] | undefined;
    if (!range || range.length < 2) { message.error('请选择时间范围'); return; }
    try {
      const res = await client.post('/events', {
        title: values.title, type: values.type,
        startTime: range[0]!.format('YYYY-MM-DD HH:mm'),
        endTime: range[1]!.format('YYYY-MM-DD HH:mm'),
        location: values.location, maxAttendees: values.maxAttendees,
        allowedRanks: values.allowedRanks || [],
        notice: values.notice,
        opponent: values.opponent, factions: values.factions,
        playerCount: values.playerCount, mapName: values.mapName, mods: values.mods,
      });
      if (res.data.success) { message.success('活动已创建'); setCreateOpen(false); createForm.resetFields(); fetchEvents(); }
      else message.error(res.data.error);
    } catch { message.error('创建失败'); }
  };

  const handleRegister = async (eventId: string) => {
    setRegisteringId(eventId);
    try {
      const res = await client.post(`/events/${eventId}/register`);
      if (res.data.success) { message.success('报名成功'); fetchEvents(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
    finally { setRegisteringId(null); }
  };

  const handleExport = async (eventId: string) => {
    try {
      const res = await client.get(`/events/${eventId}/export`);
      if (!res.data.success) { message.error(res.data.error); return; }
      const { event, rows } = res.data.data as { event: { title: string; startTime: string }; rows: Array<Record<string, string>> };
      // 生成 CSV
      const esc = (v: string) => {
        const s = (v || '').replace(/"/g, '""');
        return /^[=+\-@]/.test(s) ? `"\t${s}"` : `"${s}"`;
      };
      const header = '队标,游戏ID,等级,Steam64,状态';
      const body = rows.map((r) => {
        const tagMatch = (r.gameId || '').match(/^[=\\-\\[].*? /);
        const tag = tagMatch ? tagMatch[0].trim() : '';
        const name = tag ? (r.gameId || '').slice(tag.length + 1) : (r.gameId || '');
        return [esc(tag), esc(name), esc(r.rank), esc(r.steamId || ''), esc(r.status)].join(',');
      }).join('\n');
      const csv = '\uFEFF' + header + '\n' + body;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${event.title}_报名名单_${event.startTime.slice(0, 10)}.csv`;
      a.click(); URL.revokeObjectURL(url);
      message.success(`已导出 ${rows.length} 人`);
    } catch { message.error('导出失败'); }
  };

  /** 获取当前用户在某活动中的报名状态 */
  const myRegStatus = (event: EventData): 'none' | 'registered' | 'cancelled' => {
    if (!myMemberId) return 'none';
    const reg = event.registrations.find((r) => r.memberId === myMemberId);
    if (!reg) return 'none';
    return reg.status === 'cancelled' ? 'cancelled' : 'registered';
  };

  const handleCancelReg = async (eventId: string) => {
    setRegisteringId(eventId);
    try {
      const res = await client.post(`/events/${eventId}/cancel`);
      if (res.data.success) { message.success('已取消报名'); fetchEvents(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
    finally { setRegisteringId(null); }
  };

  const registeredCount = (e: EventData) => e.registrations.filter((r) => r.status !== 'cancelled').length;

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>活动管理</Title>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}><Card size="small"><Statistic title="总活动" value={events.length} prefix={<CalendarOutlined />} /></Card></Col>
        <Col xs={24} sm={8}><Card size="small"><Statistic title="已报名" value={events.reduce((s, e) => s + registeredCount(e), 0)} prefix={<TeamOutlined />} /></Card></Col>
        <Col xs={24} sm={8}><Card size="small"><Statistic title="进行中" value={events.filter((e) => dayjs(e.startTime).isBefore(dayjs()) && dayjs(e.endTime).isAfter(dayjs())).length} prefix={<CalendarOutlined />} /></Card></Col>
      </Row>

      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="活动列表" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => { createForm.resetFields(); setCreateOpen(true); }}>创建活动</Button>}>
        <Table dataSource={events} rowKey="id" pagination={false}
          columns={[
            { title: '名称', dataIndex: 'title', width: 160 },
            { title: '注意事项', dataIndex: 'notice', width: 160, render: (v: string) => v ? <span style={{ color: '#f5222d', fontWeight: 700, fontSize: 12 }}>⚠ {v}</span> : '-' },
            { title: '类型', dataIndex: 'type', width: 100, render: (v: string) => <Tag color={EVENT_COLORS[v]}>{EVENT_TYPE_LABELS[v as EventType]}</Tag> },
            { title: '时间', key: 'time', width: 280, render: (_: unknown, r: EventData) => <span style={{ fontSize: 13 }}>{r.startTime} ~ {r.endTime}</span> },
            { title: '地点', dataIndex: 'location', width: 110 },
            { title: '报名范围', key: 'ranks', width: 180, render: (_: unknown, r: EventData) => {
              const ranks = parseAllowedRanks(r.allowedRanks);
              return ranks.length > 0
                ? <Space size={2} wrap>{ranks.map((rk) => <Tag key={rk} style={{ fontSize: 11 }}>{RANK_LABELS[rk as MemberRank]}</Tag>)}</Space>
                : <Text type="secondary">全员</Text>;
            }},
            { title: '报名', key: 'reg', width: 70, align: 'center' as const,
              render: (_: unknown, r: EventData) => <span style={{ color: registeredCount(r) >= (r.maxAttendees || 99) ? '#f5222d' : '#52c41a', fontWeight: 600 }}>{registeredCount(r)}/{r.maxAttendees || '-'}</span> },
            { title: '操作', key: 'action', width: 200, render: (_: unknown, r: EventData) => {
              const st = myRegStatus(r);
              const busy = registeringId === r.id;
              return (
                <Space size={4}>
                  {st === 'none' && (
                    <Button size="small" type="primary" loading={busy} onClick={() => handleRegister(r.id)}>报名</Button>
                  )}
                  {st === 'registered' && (
                    <>
                      <Tag color="blue">已报名</Tag>
                      <Button size="small" loading={busy} onClick={() => handleCancelReg(r.id)}>取消</Button>
                    </>
                  )}
                  {st === 'cancelled' && (
                    <Tag color="default" title="已取消报名，不可重新报名，需联系管理员">已取消</Tag>
                  )}
                  {r.matchId && (
                    <Button size="small" onClick={() => navigate(`/competitive?match=${r.matchId}`)}>赛事</Button>
                  )}
                  {(canManage() || isHrExec || isCompExec) && (
                    <>
                      {(canManage() || isCompExec) && <Button size="small" icon={<DownloadOutlined />} onClick={() => handleExport(r.id)}>导出</Button>}
                      {(canManage() || isHrExec) && <Button size="small" danger onClick={() => {
                        Modal.confirm({
                          title: '确认删除', content: `确定要删除活动「${r.title}」吗？删除后不可恢复。`,
                          okText: '删除', okButtonProps: { danger: true },
                          onOk: async () => {
                            try {
                              const res = await client.delete(`/events/${r.id}`);
                              if (res.data.success) { message.success('已删除'); fetchEvents(); }
                              else message.error(res.data.error);
                            } catch { message.error('删除失败'); }
                          },
                        });
                      }}>删除</Button>}
                    </>
                  )}
                </Space>
              );
            }},
          ]} />
      </Card>

      <Modal title="创建活动" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={() => createForm.submit()}>
        <Form form={createForm} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="title" label="名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Select options={eventTypeOptions} />
          </Form.Item>
          <Form.Item name="timeRange" label="时间范围" rules={[{ required: true }]}>
            <DatePicker.RangePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="location" label="地点"><Input placeholder="如: 训练服 #1" /></Form.Item>
          <Form.Item name="maxAttendees" label="人数上限"><InputNumber min={1} max={100} /></Form.Item>
          <Form.Item name="notice" label="注意事项（加粗标红）"><Input.TextArea rows={2} placeholder="活动注意事项，将在详情中加粗标红显示" /></Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.type !== cur.type}>
            {({ getFieldValue }) => {
              const t = getFieldValue('type');
              if (t !== 'official_match' && t !== 'training_match') return null;
              return (
                <>
                  <Form.Item name="opponent" label="对手战队" rules={[{ required: true, message: '请输入对手' }]}><Input placeholder="如: XYZ战队" /></Form.Item>
                  <Form.Item name="factions" label="双方阵营"><Input placeholder="如: 美军 vs 俄军" /></Form.Item>
                  <Form.Item name="playerCount" label="参赛人数"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item>
                  <Form.Item name="mapName" label="比赛地图"><Input placeholder="如: Gorodok" /></Form.Item>
                  <Form.Item name="mods" label="模组"><Input placeholder="如: SquadOps v2" /></Form.Item>
                </>
              );
            }}
          </Form.Item>
          {canManage() && (
            <Form.Item name="allowedRanks" label="可报名等级" help="留空表示全员可报名">
              <Select mode="multiple" placeholder="选择等级（可多选）" options={rankOptions} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}
