import { useEffect, useState } from 'react';
import { Card, Typography, Table, Button, Space, Modal, Form, Input, Select, InputNumber, Tag, message, Divider } from 'antd';
import { PlusOutlined, DeleteOutlined, EditOutlined, CloudServerOutlined, DollarOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import client from '../api/client';

const { Title, Text } = Typography;

interface Server { id: string; name: string; type: string; ipPort: string; region: string; maxPlayers: number; notes: string; }

interface Payment { id: string; serverId: string; amount: number; period: string; paidAt: string; notes: string; }

const TYPE_LABELS: Record<string, string> = { squad_training: 'Squad 训练服', teamspeak: 'TeamSpeak' };

export default function ServersPage() {
  const [list, setList] = useState<Server[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Server | null>(null);
  const [form] = Form.useForm();
  const [paymentForm] = Form.useForm();
  const [paymentOpen, setPaymentOpen] = useState<Server | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);

  const fetchServers = () => { client.get('/servers').then((r) => setList(r.data.data)).catch(() => message.error('加载服务器列表失败')); };
  useEffect(() => { fetchServers(); }, []);

  const fetchPayments = (serverId: string) => {
    client.get(`/servers/${serverId}/payments`).then((r) => setPayments(r.data.data)).catch(() => message.error('加载缴费记录失败'));
  };

  const handleSave = async (values: Record<string, unknown>) => {
    try {
      const res = editing
        ? await client.put(`/servers/${editing.id}`, values)
        : await client.post('/servers', values);
      if (res.data.success) { message.success(editing ? '已更新' : '已添加'); setOpen(false); setEditing(null); form.resetFields(); fetchServers(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleAddPayment = async (values: { amount: number; period: string; notes?: string }) => {
    if (!paymentOpen) return;
    try {
      const res = await client.post(`/servers/${paymentOpen.id}/payments`, values);
      if (res.data.success) { message.success('缴费记录已添加'); paymentForm.resetFields(); fetchPayments(paymentOpen.id); }
      else message.error(res.data.error);
    } catch { message.error('添加失败'); }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!paymentOpen) return;
    try {
      const res = await client.delete(`/servers/${paymentOpen.id}/payments/${paymentId}`);
      if (res.data.success) { message.success('已删除'); fetchPayments(paymentOpen.id); }
      else message.error(res.data.error);
    } catch { message.error('删除失败'); }
  };

  const openEdit = (s: Server) => { setEditing(s); form.setFieldsValue(s); setOpen(true); };
  const openAdd = () => { setEditing(null); form.resetFields(); setOpen(true); };
  const openPayments = (s: Server) => { setPaymentOpen(s); fetchPayments(s.id); };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>服务器管理</Title>
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={<Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>添加服务器</Button>}>
        <Table dataSource={list} rowKey="id" pagination={false}
          columns={[
            { title: '名称', dataIndex: 'name', render: (v: string) => <Space><CloudServerOutlined />{v}</Space> },
            { title: '类型', dataIndex: 'type', width: 130, render: (v: string) => <Tag>{TYPE_LABELS[v] || v}</Tag> },
            { title: '地址', dataIndex: 'ipPort', width: 200, render: (v: string) => <code>{v}</code> },
            { title: '区域', dataIndex: 'region', width: 80 },
            { title: '人数', dataIndex: 'maxPlayers', width: 80 },
            { title: '操作', key: 'action', width: 180, render: (_: unknown, r: Server) => (
              <Space size={4}>
                <Button size="small" icon={<DollarOutlined />} onClick={() => openPayments(r)}>缴费</Button>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
                  Modal.confirm({
                    title: '确认删除', content: `确定要删除服务器「${r.name}」吗？`,
                    okText: '删除', okButtonProps: { danger: true },
                    onOk: async () => { try { const res = await client.delete(`/servers/${r.id}`); if (res.data.success) { message.success('已删除'); fetchServers(); } else message.error(res.data.error); } catch { message.error('删除失败'); } },
                  });
                }} />
              </Space>
            )},
          ]} />
      </Card>

      <Modal title={editing ? '编辑服务器' : '添加服务器'} open={open} onCancel={() => { setOpen(false); setEditing(null); }} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="name" label="名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Select options={[{ value: 'squad_training', label: 'Squad 训练服' }, { value: 'teamspeak', label: 'TeamSpeak' }]} />
          </Form.Item>
          <Form.Item name="ipPort" label="IP:端口" rules={[{ required: true }]}><Input placeholder="如: 192.168.1.1:7787" /></Form.Item>
          <Form.Item name="region" label="区域"><Input placeholder="如: 亚服" /></Form.Item>
          <Form.Item name="maxPlayers" label="最大人数"><InputNumber min={1} max={200} /></Form.Item>
          <Form.Item name="notes" label="备注"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>

      {/* 缴费记录 */}
      <Modal title={`缴费记录 — ${paymentOpen?.name || ''}`} open={!!paymentOpen} onCancel={() => setPaymentOpen(null)} footer={null} width={600}>
        {paymentOpen && (
          <div>
            <Table
              dataSource={payments} rowKey="id" size="small" pagination={false}
              locale={{ emptyText: '暂无缴费记录' }}
              columns={[
                { title: '月份', dataIndex: 'period', width: 100 },
                { title: '金额', dataIndex: 'amount', width: 100, render: (v: number) => <Text strong style={{ color: '#52c41a' }}>¥{v}</Text> },
                { title: '缴纳时间', dataIndex: 'paidAt', width: 130, render: (v: string) => dayjs(v).format('YYYY-MM-DD') },
                { title: '备注', dataIndex: 'notes', render: (v: string) => v || '-' },
                { title: '', key: 'action', width: 50, render: (_: unknown, r: Payment) => (
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
                    Modal.confirm({
                      title: '确认删除', content: `确定要删除 ${r.period} 的缴费记录（¥${r.amount}）吗？`,
                      okText: '删除', okButtonProps: { danger: true },
                      onOk: () => handleDeletePayment(r.id),
                    });
                  }} />
                )},
              ]}
              summary={() => {
                const total = payments.reduce((s, p) => s + p.amount, 0);
                return total > 0 ? (
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><Text strong>合计</Text></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><Text strong style={{ color: '#52c41a' }}>¥{total}</Text></Table.Summary.Cell>
                    <Table.Summary.Cell index={2} colSpan={3} />
                  </Table.Summary.Row>
                ) : null;
              }}
            />
            <Divider />
            <Form form={paymentForm} layout="inline" onFinish={handleAddPayment} style={{ gap: 8 }}>
              <Form.Item name="period" label="月份" rules={[{ required: true }]}>
                <Input placeholder="如: 2026-06" style={{ width: 120 }} />
              </Form.Item>
              <Form.Item name="amount" label="金额" rules={[{ required: true }]}>
                <InputNumber min={0} step={0.01} prefix="¥" style={{ width: 120 }} />
              </Form.Item>
              <Form.Item name="notes" label="备注">
                <Input placeholder="可选" style={{ width: 140 }} />
              </Form.Item>
              <Form.Item>
                <Button type="primary" htmlType="submit">记录缴费</Button>
              </Form.Item>
            </Form>
          </div>
        )}
      </Modal>
    </div>
  );
}
