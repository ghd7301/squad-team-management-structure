import { useEffect, useState } from 'react';
import { Card, Tabs, Table, Tag, Typography, Button, Modal, Form, Input, Select, InputNumber, Space, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { MemberRank, RANK_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';

const { Title } = Typography;

export default function HrPage() {
  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>人事与社区管理</Title>
      <Tabs items={[
        { key: 'penalties', label: '处分记录', children: <PenaltyTab /> },
        { key: 'donations', label: '捐款记录', children: <DonationTab /> },
        { key: 'complaints', label: '投诉工单', children: <ComplaintTab /> },
      ]} />
    </div>
  );
}

function PenaltyTab() {
  const [list, setList] = useState<Array<{ id: string; memberName: string; memberId: string; type: string; description: string; createdAt: string }>>([]);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const [memberOptions, setMemberOptions] = useState<Array<{ id: string; label: string }>>([]);
  const isManagement = useAuthStore((s) => s.isManagement);

  useEffect(() => {
    client.get('/hr/penalties').then((r) => setList(r.data.data)).catch(() => message.error('加载处分记录失败'));
    client.get('/members', { params: { status: 'active', pageSize: 200 } }).then((r) => {
      setMemberOptions(r.data.data.map((m: { id: string; gameId: string; qqNickname: string; steamId: string }) => {
        const steamSuffix = m.steamId ? ` (..${m.steamId.slice(-4)})` : '';
        return { value: m.id, label: `${m.qqNickname || m.gameId}${steamSuffix}` };
      }));
    }).catch(() => {});
  }, []);

  const handleCreate = async (values: Record<string, string>) => {
    try {
      const res = await client.post('/hr/penalties', values);
      if (res.data.success) {
        message.success('已记录'); setOpen(false); form.resetFields();
        client.get('/hr/penalties').then((r) => setList(r.data.data)).catch(() => {});
      } else {
        message.error(res.data.error || '操作失败');
      }
    } catch { message.error('操作失败'); }
  };

  const TYPE_TAGS: Record<string, { color: string; label: string }> = {
    warning: { color: 'orange', label: '警告' }, demerit: { color: 'red', label: '记过' },
    probation: { color: 'volcano', label: '留队察看' }, dismissal: { color: '#f5222d', label: '建议开除' },
  };

  return (
    <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={isManagement() ? <Button icon={<PlusOutlined />} onClick={() => { form.resetFields(); setOpen(true); }}>记录处分</Button> : undefined}>
      <Table dataSource={list} rowKey="id" pagination={false} size="small"
        columns={[
          { title: '成员', dataIndex: 'memberName', width: 120 },
          { title: '类型', dataIndex: 'type', width: 100, render: (v: string) => <Tag color={TYPE_TAGS[v]?.color}>{TYPE_TAGS[v]?.label}</Tag> },
          { title: '描述', dataIndex: 'description' },
          { title: '时间', dataIndex: 'createdAt', width: 100, render: (v: string) => v?.slice(0, 10) },
        ]} />
      <Modal title="记录处分" open={open} onOk={() => form.submit()} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="memberId" label="成员" rules={[{ required: true }]}>
            <Select showSearch placeholder="搜索游戏ID选择成员" filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())} options={memberOptions} />
          </Form.Item>
          <Form.Item name="type" label="处分类型" rules={[{ required: true }]}>
            <Select options={[{ value: 'warning', label: '警告' }, { value: 'demerit', label: '记过' }, { value: 'probation', label: '留队察看' }, { value: 'dismissal', label: '建议开除' }]} />
          </Form.Item>
          <Form.Item name="description" label="描述" rules={[{ required: true }]}><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function DonationTab() {
  const [list, setList] = useState<Array<{ id: string; memberName: string; memberId: string; amount: number; notes: string; createdAt: string }>>([]);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [form] = Form.useForm();
  const [memberOpts, setMemberOpts] = useState<Array<{ id: string; label: string }>>([]);
  const canManageDonation = useAuthStore((s) => {
    const roles = s.user?.roleCodes || [];
    if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
    return (s.user?.execDirections || []).includes('exec_finance');
  });

  const fetchDonations = (p = 1, ps?: number) => {
    const psActual = ps || pageSize;
    client.get('/hr/donations', { params: { page: p, pageSize: psActual } }).then((r) => {
      setList(r.data.data); setTotal(r.data.total || 0); setPage(p); setPageSize(psActual);
      setTotalAmount(r.data.totalAmount || 0);
    }).catch(() => message.error('加载捐款记录失败'));
  };

  useEffect(() => {
    fetchDonations();
    client.get('/members', { params: { status: 'active', pageSize: 200 } }).then((r) => {
      setMemberOpts(r.data.data.map((m: { id: string; gameId: string; qqNickname: string; steamId: string }) => {
        const steamSuffix = m.steamId ? ` (..${m.steamId.slice(-4)})` : '';
        return { value: m.id, label: `${m.qqNickname || m.gameId}${steamSuffix}` };
      }));
    }).catch(() => {});
  }, []);

  const handleCreate = async (values: Record<string, string>) => {
    try {
      const res = await client.post('/hr/donations', values);
      if (res.data.success) { message.success('已记录'); setOpen(false); form.resetFields(); fetchDonations(page); }
      else message.error(res.data.error || '操作失败');
    } catch { message.error('操作失败'); }
  };

  const handleDelete = async (id: string, memberName: string, amount: number) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除 ${memberName} 的捐款记录（¥${amount}）吗？删除后不可恢复。`,
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await client.delete(`/hr/donations/${id}`);
          if (res.data.success) { message.success('已删除'); fetchDonations(page); }
          else message.error(res.data.error);
        } catch { message.error('删除失败'); }
      },
    });
  };

  return (
    <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={<><span style={{ marginRight: 12, fontWeight: 600, color: '#52c41a' }}>合计: ¥{totalAmount}</span>{canManageDonation && <Button icon={<PlusOutlined />} onClick={() => { form.resetFields(); setOpen(true); }}>记录捐款</Button>}</>}>
      <Table dataSource={list} rowKey="id" size="small"
        pagination={{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['10','20','50'], onChange: (p, ps) => fetchDonations(p, ps) }}
        columns={[
          { title: '成员', dataIndex: 'memberName', width: 120 },
          { title: '金额', dataIndex: 'amount', width: 100, render: (v: number) => <span style={{ color: '#52c41a', fontWeight: 600 }}>¥{v}</span> },
          { title: '备注', dataIndex: 'notes' },
          { title: '时间', dataIndex: 'createdAt', width: 100, render: (v: string) => v?.slice(0, 10) },
          ...(canManageDonation ? [{ title: '操作', key: 'action', width: 60, render: (_: unknown, r: typeof list[0]) => (
            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(r.id, r.memberName, r.amount)} />
          )}] : []),
        ]} />
      <Modal title="记录捐款" open={open} onOk={() => form.submit()} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="memberId" label="成员" rules={[{ required: true }]}>
            <Select showSearch placeholder="搜索游戏ID选择成员" filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())} options={memberOpts} />
          </Form.Item>
          <Form.Item name="amount" label="金额 (¥)" rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="notes" label="备注"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function ComplaintTab() {
  const [list, setList] = useState<Array<{ id: string; reporterName: string; targetName: string; description: string; status: string; resolution: string; createdAt: string }>>([]);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [handleOpen, setHandleOpen] = useState<string | null>(null);
  const [handleForm] = Form.useForm();
  const [submitForm] = Form.useForm();
  const [memberOpts, setMemberOpts] = useState<Array<{ value: string; label: string }>>([]);
  const canHandle = useAuthStore((s) => {
    const roles = s.user?.roleCodes || [];
    return roles.some((r) => ['captain', 'vice_captain'].includes(r));
  });

  const fetchComplaints = () => { client.get('/hr/complaints').then((r) => setList(r.data.data)).catch(() => message.error('加载投诉列表失败')); };
  useEffect(() => { fetchComplaints();
    client.get('/members', { params: { status: 'active', pageSize: 200 } }).then((r) => {
      setMemberOpts(r.data.data.map((m: { id: string; gameId: string; qqNickname: string }) => ({
        value: m.id, label: `${m.qqNickname || m.gameId}`,
      })));
    }).catch(() => {});
  }, []);

  const handleSubmit = async (values: Record<string, string>) => {
    try {
      const res = await client.post('/hr/complaints', { description: values.description, targetId: values.targetId || '' });
      if (res.data.success) { message.success('投诉已提交'); setSubmitOpen(false); submitForm.resetFields(); fetchComplaints(); }
      else message.error(res.data.error);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || '提交失败';
      message.error(msg);
    }
  };

  const handleResolve = async (values: { status: string; resolution: string }) => {
    if (!handleOpen) return;
    try {
      const res = await client.put(`/hr/complaints/${handleOpen}`, values);
      if (res.data.success) { message.success('已处理'); setHandleOpen(null); fetchComplaints(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  return (
    <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={<Button icon={<PlusOutlined />} onClick={() => setSubmitOpen(true)}>提交投诉</Button>}>
      <Table dataSource={list} rowKey="id" pagination={false} size="small"
        columns={[
          { title: '投诉人', dataIndex: 'reporterName', width: 100 },
          { title: '被投诉人', dataIndex: 'targetName', width: 100, render: (v: string) => v || '-' },
          { title: '描述', dataIndex: 'description', ellipsis: true },
          { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => {
              const labels: Record<string, string> = { pending: '待处理', investigating: '调查中', resolved: '已解决' };
              return <Tag color={v === 'pending' ? 'orange' : v === 'investigating' ? 'blue' : 'green'}>{labels[v] || v}</Tag>;
            }},
          { title: '处理结果', dataIndex: 'resolution', width: 130, ellipsis: true, render: (v: string) => v || '-' },
          { title: '时间', dataIndex: 'createdAt', width: 100, render: (v: string) => v?.slice(0, 10) },
          ...(canHandle ? [{ title: '操作', key: 'action', width: 60, render: (_: unknown, r: { id: string; status: string }) => r.status !== 'resolved' ? (
            <Button size="small" icon={<EditOutlined />} onClick={() => { setHandleOpen(r.id); handleForm.resetFields(); }}>处理</Button>
          ) : null }] : []),
        ]} />

      <Modal title="提交投诉" open={submitOpen} onOk={() => submitForm.submit()} onCancel={() => setSubmitOpen(false)}>
        <Form form={submitForm} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="description" label="投诉内容" rules={[{ required: true }]}><Input.TextArea rows={4} placeholder="请描述投诉内容" /></Form.Item>
          <Form.Item name="targetId" label="被投诉人（选填）">
            <Select showSearch allowClear placeholder="搜索选择成员" filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())} options={memberOpts} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="处理投诉" open={!!handleOpen} onOk={() => handleForm.submit()} onCancel={() => setHandleOpen(null)}>
        <Form form={handleForm} layout="vertical" onFinish={handleResolve}>
          <Form.Item name="status" label="状态" rules={[{ required: true }]} initialValue="investigating">
            <Select options={[{ value: 'investigating', label: '调查中' }, { value: 'resolved', label: '已解决' }]} />
          </Form.Item>
          <Form.Item name="resolution" label="处理结果"><Input.TextArea rows={3} placeholder="填写处理结果" /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
