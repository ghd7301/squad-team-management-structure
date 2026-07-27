import { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Space, Button, Modal, Form, Input, Select, InputNumber, DatePicker, message } from 'antd';
import { PlusOutlined, CheckOutlined, CloseOutlined, DeleteOutlined } from '@ant-design/icons';
import { Specialization, SPECIALIZATION_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';

const { Title } = Typography;

interface App { id: string; gameId: string; specialization: string; status: string; reason: string; source: string; reviewerNotes: string; createdAt: string; }

const STATUS_TAGS: Record<string, { color: string; label: string }> = {
  pending: { color: 'orange', label: '待审' }, approved: { color: 'green', label: '已通过' },
  rejected: { color: 'red', label: '已拒绝' }, blacklisted: { color: '#000', label: '黑名单' },
};

interface InvCode { id: string; code: string; maxUses: number; usedCount: number; createdAt: string; expiresAt: string; }

export default function RecruitmentPage() {
  const [apps, setApps] = useState<App[]>([]);
  const [invites, setInvites] = useState<InvCode[]>([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [reviewOpen, setReviewOpen] = useState<{ id: string; action: string } | null>(null);
  const [notes, setNotes] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm] = Form.useForm();
  const isManagement = useAuthStore((s) => s.isManagement);
  const canReview = isManagement() || (useAuthStore((s) => s.user?.execDirections || []).includes('exec_recruit'));

  const fetchInvites = () => {
    client.get('/invitations').then((r) => { if (r.data.success) setInvites(r.data.data); }).catch(() => {});
  };

  const fetchApps = () => {
    client.get('/recruitment', { params: { status: filterStatus === 'all' ? undefined : filterStatus } })
      .then((r) => setApps(r.data.data))
      .catch(() => { setApps([]); message.error('加载申请列表失败'); });
  };
  useEffect(() => { fetchApps(); }, [filterStatus]);
  useEffect(() => { if (isManagement()) fetchInvites(); }, []);

  const handleReview = async () => {
    if (!reviewOpen) return;
    setReviewing(true);
    try {
      const res = await client.post(`/recruitment/${reviewOpen.id}/review`, { status: reviewOpen.action, notes });
      if (res.data.success) { message.success('审核完成'); fetchApps(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
    finally { setReviewOpen(null); setNotes(''); setReviewing(false); }
  };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>招新管理</Title>
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
        extra={<Select value={filterStatus} onChange={setFilterStatus} style={{ width: 130 }}
          options={[{ value: 'all', label: '全部' }, { value: 'pending', label: '待审' }, { value: 'approved', label: '已通过' }, { value: 'rejected', label: '已拒绝' }, { value: 'blacklisted', label: '黑名单' }]} />}
      >
        <Table dataSource={apps} rowKey="id" pagination={false}
          columns={[
            { title: '游戏 ID', dataIndex: 'gameId', width: 160, render: (v: string) => <code>{v}</code> },
            { title: '专精', dataIndex: 'specialization', width: 120, render: (v: string) => v ? <Tag>{SPECIALIZATION_LABELS[v as Specialization]}</Tag> : '-' },
            { title: '申请原因', dataIndex: 'reason', ellipsis: true },
            { title: '渠道', dataIndex: 'source', width: 100 },
            { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => <Tag color={STATUS_TAGS[v]?.color}>{STATUS_TAGS[v]?.label || v}</Tag> },
            { title: '审核备注', dataIndex: 'reviewerNotes', width: 150, ellipsis: true },
            { title: '时间', dataIndex: 'createdAt', width: 100, render: (v: string) => v?.slice(0, 10) },
            { title: '操作', key: 'action', width: 160, render: (_: unknown, r: App) => r.status === 'pending' && canReview ? (
              <Space size={4}>
                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => setReviewOpen({ id: r.id, action: 'approved' })}>通过</Button>
                <Button size="small" danger icon={<CloseOutlined />} onClick={() => setReviewOpen({ id: r.id, action: 'rejected' })}>拒绝</Button>
              </Space>
            ) : <span style={{ color: '#999' }}>-</span> },
          ]} />
      </Card>

      <Modal title="审核备注" open={!!reviewOpen} onOk={handleReview} confirmLoading={reviewing} onCancel={() => setReviewOpen(null)}>
        <Input.TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="审核备注（选填）" rows={3} />
      </Modal>

      <Modal title="生成邀请码" open={inviteOpen} onOk={() => inviteForm.submit()} onCancel={() => setInviteOpen(false)}>
        <Form form={inviteForm} layout="vertical" onFinish={async (values: { maxUses: number; expiresAt?: { toISOString: () => string } }) => {
          try {
            const payload: Record<string, unknown> = { maxUses: values.maxUses || 1 };
            if (values.expiresAt) payload.expiresAt = values.expiresAt.toISOString();
            const res = await client.post('/invitations', payload);
            if (res.data.success) { message.success('邀请码: ' + res.data.data.code); setInviteOpen(false); inviteForm.resetFields(); fetchInvites(); }
            else message.error(res.data.error);
          } catch { message.error('生成失败'); }
        }}>
          <Form.Item name="maxUses" label="可用次数" initialValue={1} rules={[{ required: true }]}>
            <InputNumber min={1} max={999} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="expiresAt" label="截止时间（选填）">
            <DatePicker showTime style={{ width: '100%' }} placeholder="留空表示永久有效" />
          </Form.Item>
        </Form>
      </Modal>

      {isManagement() && (
        <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="邀请码管理" style={{ marginTop: 16 }}
          extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setInviteOpen(true)}>生成邀请码</Button>}
        >
          <Table dataSource={invites} rowKey="id" pagination={false} size="middle"
            columns={[
              { title: '邀请码', dataIndex: 'code', render: (v: string) => <code style={{ fontSize: 16, fontWeight: 700, letterSpacing: 2 }}>{v}</code> },
              { title: '已用/上限', key: 'usage', render: (_: unknown, r: InvCode) => `${r.usedCount}/${r.maxUses}` },
              { title: '截止时间', dataIndex: 'expiresAt', render: (v: string) => v ? v.slice(0, 10) : '永久' },
              { title: '生成时间', dataIndex: 'createdAt', render: (v: string) => v?.slice(0, 10) },
              { title: '', key: 'action', width: 50, render: (_: unknown, r: InvCode) => (
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
                  Modal.confirm({
                    title: '确认删除', content: `确定要删除邀请码 ${r.code} 吗？删除后不可恢复。`,
                    okText: '删除', okButtonProps: { danger: true },
                    onOk: async () => {
                      try {
                        const res = await client.delete(`/invitations/${r.id}`);
                        if (res.data.success) { message.success('已删除'); fetchInvites(); }
                        else message.error(res.data.error);
                      } catch { message.error('删除失败'); }
                    },
                  });
                }} />
              )},
            ]}
            locale={{ emptyText: '暂无邀请码' }}
          />
        </Card>
      )}
    </div>
  );
}
