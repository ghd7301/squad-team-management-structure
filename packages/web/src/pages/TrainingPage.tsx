import { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Select, Space, Button, message, Modal, Input, Form, DatePicker } from 'antd';
import { PlusOutlined, DeleteOutlined, DownloadOutlined, FilePdfOutlined, UploadOutlined } from '@ant-design/icons';
import { Specialization, SPECIALIZATION_LABELS, MemberRank, RANK_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';
import dayjs from 'dayjs';
import StatusBadge, { RANK_STATUS, SPEC_STATUS } from '@/components/ui/status-badge';

const { Title } = Typography;


interface Subject { id: string; name: string; specialization: string; description: string; type: string; allowedRanks: string; scheduleTime: string; registrations: Array<{ memberId: string; status: string }>; }

export default function TrainingPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [filterSpec, setFilterSpec] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const isManagementOrExec = useAuthStore((s) => s.isManagementOrExec);
  const myMemberId = useAuthStore((s) => s.user?.memberId);

  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const handleExport = async (subjectId: string) => {
    try {
      const res = await client.get(`/training/subjects/${subjectId}/export`);
      if (!res.data.success) { message.error(res.data.error); return; }
      const { subject, rows } = res.data.data as { subject: string; rows: Array<Record<string, string>> };
      const esc = (v: string) => {
        const s = (v || '').replace(/"/g, '""');
        return /^[=+\-@]/.test(s) ? `"\t${s}"` : `"${s}"`;
      };
      const csv = '\uFEFF' + '队标,游戏ID,等级,Steam64\n' + rows.map((r) => {
        const tagMatch = (r.gameId || '').match(/^[=\-\[].*? /);
        const tag = tagMatch ? tagMatch[0].trim() : '';
        return [esc(tag), esc(r.qqNickname), esc(r.rank), esc(r.steamId || '')].join(',');
      }).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${subject}_报名表.csv`;
      a.click(); URL.revokeObjectURL(url);
      message.success(`已导出 ${rows.length} 人`);
    } catch { message.error('导出失败'); }
  };

  const handleRegister = async (subjectId: string) => {
    setRegisteringId(subjectId);
    try {
      const res = await client.post(`/training/subjects/${subjectId}/register`);
      if (res.data.success) { message.success('报名成功'); fetchSubjects(); }
      else message.error(res.data.error);
    } catch { message.error('报名失败'); }
    finally { setRegisteringId(null); }
  };

  const handleCancel = async (subjectId: string) => {
    setRegisteringId(subjectId);
    try {
      const res = await client.post(`/training/subjects/${subjectId}/cancel`);
      if (res.data.success) { message.success('已取消报名'); fetchSubjects(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
    finally { setRegisteringId(null); }
  };

  const fetchSubjects = () => {
    client.get('/training/subjects').then((r) => setSubjects(r.data.data)).catch(() => message.error('加载科目列表失败'));
  };
  useEffect(() => { fetchSubjects(); }, []);

  const filtered = filterSpec === 'all' ? subjects : subjects.filter((s) => s.specialization === filterSpec);

  const handleCreate = async (values: Record<string, unknown>) => {
    try {
      if (values.scheduleTime && dayjs.isDayjs(values.scheduleTime)) {
        values.scheduleTime = (values.scheduleTime as dayjs.Dayjs).format('YYYY-MM-DD HH:mm');
      }
      const res = await client.post('/training/subjects', values);
      if (res.data.success) { message.success('科目已创建'); setCreateOpen(false); createForm.resetFields(); fetchSubjects(); }
      else message.error(res.data.error);
    } catch { message.error('创建失败'); }
  };

  const handleDelete = (id: string, name: string) => {
    Modal.confirm({
      title: '确认删除', content: `确定要删除科目「${name}」吗？该科目下所有考核成绩将一并删除，不可恢复。`,
      okText: '删除', okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await client.delete(`/training/subjects/${id}`);
          if (res.data.success) { message.success('已删除'); fetchSubjects(); }
          else message.error(res.data.error);
        }
        catch { message.error('删除失败'); }
      },
    });
  };

  const parseRanks = (raw: string): string[] => {
    if (!raw) return [];
    try { return JSON.parse(raw); } catch { return []; }
  };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>
        训练考核
        <Button type="link" icon={<FilePdfOutlined />} onClick={() => window.open('/training-standards.pdf', '_blank')} style={{ marginLeft: 16 }}>
          队标考核标准 PDF
        </Button>
        <Button type="link" icon={<UploadOutlined />} onClick={() => window.open('https://docs.qq.com/form/page/DS2ROQWJpc212RG96', '_blank')} style={{ marginLeft: 8 }}>
          考核战绩截图上传
        </Button>
      </Title>

      <Card style={{ marginBottom: 16 }}>
        <Space>
          <Select value={filterSpec} onChange={setFilterSpec} style={{ width: 140 }}
            options={[{ value: 'all', label: '全部科目' }, { value: 'common', label: '通用科目' }, ...Object.values(Specialization).map((s) => ({ value: s, label: SPECIALIZATION_LABELS[s] }))]} />
          {isManagementOrExec() && <Button icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>新建科目</Button>}
        </Space>
      </Card>

      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title={`训练科目列表（共 ${filtered.length} 项）`}>
        <Table dataSource={filtered} rowKey="id" pagination={false} size="middle"
          columns={[
            { title: '科目', dataIndex: 'name', width: 140 },
            { title: '类型', dataIndex: 'type', width: 70, render: (v: string) => <Tag color={v === 'exam' ? '#f5222d' : '#1890ff'}>{v === 'exam' ? '考核' : '训练'}</Tag> },
            { title: '方向', dataIndex: 'specialization', width: 110, render: (v: string) => v === 'common' ? <StatusBadge status="default">通用</StatusBadge> : <StatusBadge status={SPEC_STATUS[v]}>{SPECIALIZATION_LABELS[v as Specialization]}</StatusBadge> },
            { title: '时间', dataIndex: 'scheduleTime', width: 130, render: (v: string) => v || '-' },
            { title: '可报名', key: 'ranks', width: 160, render: (_: unknown, r: Subject) => {
              const ranks = parseRanks(r.allowedRanks);
              return ranks.length > 0
                ? <Space size={2}>{ranks.map((rk) => <StatusBadge key={rk} status={RANK_STATUS[rk]}>{RANK_LABELS[rk as MemberRank]}</StatusBadge>)}</Space>
                : <Tag style={{ fontSize: 11 }}>全员</Tag>;
            }},
            { title: '报名', key: 'reg', width: 110, align: 'center' as const, render: (_: unknown, r: Subject) => {
              const reg = r.registrations?.find((reg) => reg.memberId === myMemberId);
              const busy = registeringId === r.id;
              if (reg?.status === 'cancelled') return <Tag color="default" title="已取消报名，不可重新报名">已取消</Tag>;
              if (reg) return <Space size={4}><Tag color="blue">已报名</Tag><Button size="small" loading={busy} onClick={() => handleCancel(r.id)}>取消</Button></Space>;
              return <Button size="small" type="primary" loading={busy} onClick={() => handleRegister(r.id)}>报名</Button>;
            }},
            { title: '说明', dataIndex: 'description', ellipsis: true },
            ...(isManagementOrExec() ? [{ title: '操作', key: 'action', width: 120, render: (_: unknown, r: Subject) => (
              <Space size={4}>
                <Button size="small" icon={<DownloadOutlined />} onClick={() => handleExport(r.id)}>导出</Button>
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(r.id, r.name)} />
              </Space>
            )}] : []),
          ]} />
      </Card>

      <Modal title="新建训练科目" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={() => createForm.submit()}>
        <Form form={createForm} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="name" label="科目名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]} initialValue="training">
            <Select options={[{ value: 'training', label: '训练' }, { value: 'exam', label: '考核' }]} />
          </Form.Item>
          <Form.Item name="specialization" label="专精方向" rules={[{ required: true }]} initialValue="common">
            <Select options={[{ value: 'common', label: '通用' }, ...Object.values(Specialization).map((s) => ({ value: s, label: SPECIALIZATION_LABELS[s] }))]} />
          </Form.Item>
          <Form.Item name="scheduleTime" label="训练/考核时间">
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="选择时间" />
          </Form.Item>
          <Form.Item name="allowedRanks" label="可报名等级" help="留空表示全员">
            <Select mode="multiple" placeholder="选择等级"
              options={[MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE].map((r) => ({ value: r, label: RANK_LABELS[r] }))} />
          </Form.Item>
          <Form.Item name="description" label="说明"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
