import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Table, Card, Input, Select, Typography, Space, Button, Modal, Form, message } from 'antd';
import { SearchOutlined, PlusOutlined, DownloadOutlined } from '@ant-design/icons';
import { MemberRank, RANK_LABELS, Specialization, SPECIALIZATION_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../../stores/auth';
import client from '../../api/client';
import StatusBadge, { RANK_STATUS, SPEC_STATUS } from '@/components/ui/status-badge';

const { Title } = Typography;
const RANK_ORDER = [MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE];

interface Member {
  id: string; gameId: string; qqNickname: string; status: string; rank: string;
  specializations: string[]; execDirections: string[]; joinDate: string; availableSlots: string; mentorId: string | null;
}

export default function MembersPage() {
  const navigate = useNavigate();
  const canManage = useAuthStore((s) => s.canManage);
  const isManagement = useAuthStore((s) => s.isManagement);
  const canAddMember = useAuthStore((s) => s.canAddMember);
  const [members, setMembers] = useState<Member[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRank, setFilterRank] = useState('all');
  const [filterSpec, setFilterSpec] = useState('all');
  const [filterStatus, setFilterStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [addOpen, setAddOpen] = useState(false);
  const [addForm] = Form.useForm();
  const [adding, setAdding] = useState(false);

  const pageRef = useRef(page);
  pageRef.current = page;

  const fetchMembers = useCallback(() => {
    setLoading(true);
    const params: Record<string, unknown> = {
      page: pageRef.current, pageSize,
      status: filterStatus === 'all' ? undefined : filterStatus,
      rank: filterRank === 'all' ? undefined : filterRank,
      specialization: filterSpec === 'all' ? undefined : filterSpec,
    };
    if (search) params.search = search;
    client.get('/members', { params })
      .then((res) => {
        setMembers(res.data.data);
        setTotal(res.data.total || 0);
      })
      .finally(() => setLoading(false));
  }, [pageSize, search, filterStatus, filterRank, filterSpec]);

  // 筛选/搜索变化 → 回到第1页（page变化后自动触发fetch）
  useEffect(() => { setPage(1); }, [search, filterStatus, filterRank, filterSpec]);
  // 页码或筛选条件变化时拉取数据
  useEffect(() => { fetchMembers(); }, [fetchMembers, page]);

  const handleAdd = async (values: Record<string, unknown>) => {
    setAdding(true);
    try {
      const res = await client.post('/members', values);
      if (res.data.success) { message.success('添加成功'); setAddOpen(false); addForm.resetFields(); fetchMembers(); }
      else message.error(res.data.error);
    } catch { message.error('添加失败'); }
    setAdding(false);
  };

  const [promoteTarget, setPromoteTarget] = useState<string | null>(null);
  const [promoteReason, setPromoteReason] = useState('');

  const handleExport = async () => {
    try {
      const res = await client.get('/members/export');
      const rows = res.data.data as Array<{ tag: string; name: string; steamId: string; joinDate: string; rank: string }>;
      const esc = (v: string) => {
        const s = (v || '').replace(/"/g, '""');
        return /^[=+\-@]/.test(s) ? `"\t${s}"` : `"${s}"`;
      };
      const header = '队标,游戏ID,入队时间,Steam64';
      const body = rows.map((r) => {
        return [esc(r.tag), esc(r.name), esc(r.joinDate), esc(r.steamId || '')].join(',');
      }).join('\n');
      const csv = '\uFEFF' + header + '\n' + body;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `ST战队成员_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click(); URL.revokeObjectURL(url);
      message.success(`已导出 ${rows.length} 人`);
    } catch { message.error('导出失败'); }
  };

  const handlePromote = async () => {
    if (!promoteTarget) return;
    try {
      const res = await client.post(`/members/${promoteTarget}/promote`, { reason: promoteReason });
      if (res.data.success) { message.success(`晋升成功: ${res.data.data.fromRank} → ${res.data.data.toRank}`); fetchMembers(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
    setPromoteTarget(null); setPromoteReason('');
  };

  const columns = [
    { title: '队标', key: 'tag', width: 140,
      render: (_: unknown, r: Member) => {
        const parts = (r.gameId || '').split(' ');
        let tags = parts.filter((p: string) => /^[=\-\[].*[=\-\]]$/.test(p));
        // 多队标时选等级最高的：= > - > [
        if (tags.length > 1) {
          const rankOrder: Record<string, number> = { '=': 3, '-': 2, '[': 1 };
          tags = [tags.reduce((a, b) => (rankOrder[a[0]] || 0) >= (rankOrder[b[0]] || 0) ? a : b)];
        }
        return tags.length > 0
          ? <Space size={2}>{tags.map((t: string, i: number) => <code key={i} style={{ fontSize: 14 }}>{t}</code>)}</Space>
          : <span style={{ color: '#ccc' }}>无</span>;
      } },
    { title: '游戏 ID', dataIndex: 'qqNickname', width: 150,
      render: (v: string, r: Member) => <a onClick={() => navigate(`/members/${r.id}`)} style={{ fontSize: 15 }}>{v}</a> },
    { title: '等级', dataIndex: 'rank', width: 110, render: (v: string) => <StatusBadge status={RANK_STATUS[v]}>{RANK_LABELS[v]}</StatusBadge> },
    { title: '专精', key: 'spec', width: 150,
      render: (_: unknown, r: Member) => <Space size={4}>{r.specializations.map((s) => <StatusBadge key={s} status={SPEC_STATUS[s]}>{SPECIALIZATION_LABELS[s as Specialization]}</StatusBadge>)}{r.specializations.length === 0 && <span style={{ color: '#ccc' }}>未选</span>}</Space> },
    { title: '入队', dataIndex: 'joinDate', width: 100 },
    ...(isManagement() ? [{ title: '操作', key: 'action', width: 80, render: (_: unknown, r: Member) => (
      <Button size="small" type="link" onClick={(e) => { e.stopPropagation(); setPromoteTarget(r.id); }}
        disabled={!RANK_ORDER.includes(r.rank as MemberRank) || (r.rank as MemberRank) === MemberRank.ELITE || r.status === 'retired'}>晋升</Button>
    )}] : []),
  ];

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>成员管理</Title>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Input placeholder="搜索 ID 或昵称" prefix={<SearchOutlined />} value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 240 }} allowClear />
          <Select value={filterStatus} onChange={setFilterStatus} style={{ width: 110 }} options={[{ value: 'all', label: '全部状态' }, { value: 'active', label: '现役' }, { value: 'retired', label: '退役' }]} />
          <Select value={filterRank} onChange={setFilterRank} style={{ width: 120 }} options={[{ value: 'all', label: '全部等级' }, ...RANK_ORDER.map((r) => ({ value: r, label: RANK_LABELS[r] }))]} />
          <Select value={filterSpec} onChange={setFilterSpec} style={{ width: 140 }} options={[{ value: 'all', label: '全部专精' }, ...Object.values(Specialization).map((s) => ({ value: s, label: SPECIALIZATION_LABELS[s] }))]} />
          <Button icon={<DownloadOutlined />} onClick={handleExport}>导出</Button>
          {canAddMember() && <Button type="primary" icon={<PlusOutlined />} onClick={() => setAddOpen(true)}>添加成员</Button>}
        </Space>
      </Card>
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <Table columns={columns} dataSource={members} rowKey="id" loading={loading}
          pagination={{
            current: page, pageSize, total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: (t) => `共 ${t} 人`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps); },
          }}
          scroll={{ x: 1000 }} size="large"
          onRow={(r) => ({ onClick: () => navigate(`/members/${r.id}`), style: { cursor: 'pointer' } })} />
      </Card>

      <Modal title="晋升确认" open={!!promoteTarget} onOk={handlePromote} onCancel={() => { setPromoteTarget(null); setPromoteReason(''); }}>
        <p>确认晋升该成员？</p>
        <Input.TextArea value={promoteReason} onChange={(e) => setPromoteReason(e.target.value)} placeholder="晋升原因（选填）" rows={2} />
      </Modal>

      <Modal title="添加成员" open={addOpen} onCancel={() => setAddOpen(false)} onOk={() => addForm.submit()} confirmLoading={adding}>
        <Form form={addForm} layout="vertical" onFinish={handleAdd}>
          <Form.Item name="qqNickname" label="昵称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="username" label="登录用户名" help="用于登录系统，留空则自动生成"><Input placeholder="如: player01" /></Form.Item>
          <Form.Item name="password" label="登录密码" help="留空可后续自行设置，填写则需至少8位且含字母+数字"><Input.Password placeholder="至少8位，含字母+数字" /></Form.Item>
          <Form.Item name="steamId" label="Steam ID"><Input /></Form.Item>
          <Form.Item name="rank" label="初始等级" initialValue="recruit">
            <Select options={RANK_ORDER.map((r) => ({ value: r, label: RANK_LABELS[r] }))} />
          </Form.Item>
          <Form.Item name="specializations" label="专精方向" initialValue={[]}>
            <Select mode="multiple" options={Object.values(Specialization).map((s) => ({ value: s, label: SPECIALIZATION_LABELS[s] }))} />
          </Form.Item>
          <Form.Item name="availableSlots" label="一般上线时间"><Input placeholder="如: 每晚 20:00-23:00" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
