import React, { useEffect, useState } from 'react';
import { Card, Typography, Button, Space, Modal, Form, Input, Select, List, Tag, message } from 'antd';
import { PlusOutlined, SoundOutlined, DeleteOutlined } from '@ant-design/icons';
import { MemberRank, RANK_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../stores/auth';
import client from '../api/client';

const { Title, Text } = Typography;

const RANK_OPTIONS = [MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE];

interface Announcement { id: string; title: string; content: string; ranks: string; createdAt: string; }

function parseRanks(raw: string): string[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

export default function AnnouncementsPage() {
  const [list, setList] = useState<Announcement[]>([]);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const isManagementOrExec = useAuthStore((s) => s.isManagementOrExec);

  const fetch = () => { client.get('/announcements').then((r) => setList(r.data.data)); };
  useEffect(() => { fetch(); }, []);

  const handleCreate = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      // 未选择接收等级 → 全员（传空数组）
      if (!values.ranks) values.ranks = [];
      const res = await client.post('/announcements', values);
      if (res.data.success !== false) {
        message.success('公告已发布');
        setOpen(false);
        form.resetFields();
        fetch();
      } else {
        message.error(res.data.error || '发布失败');
      }
    } catch {
      message.error('发布失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await client.delete('/announcements/' + id);
    fetch();
  };

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>公告通知</Title>
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" extra={isManagementOrExec() ? <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>发布公告</Button> : undefined}>
        <List
          dataSource={list}
          renderItem={(a) => {
            const ranks = parseRanks(a.ranks);
            const rankTags: React.ReactNode[] = ranks.length > 0
              ? ranks.map((r) => React.createElement(Tag, { key: r, style: { fontSize: 11 } }, RANK_LABELS[r as MemberRank]))
              : [React.createElement(Tag, { key: 'all', style: { fontSize: 11 } }, '全员')];
            const descNode = React.createElement('div', null,
              React.createElement('div', { style: { marginBottom: 6 } },
                React.createElement(Text, { type: 'secondary', style: { fontSize: 12 } }, '接受人：'),
                React.createElement(Space, { size: 2, wrap: true }, ...rankTags),
              ),
              React.createElement('div', { style: { whiteSpace: 'pre-wrap' } }, a.content),
            );
            return (
              <List.Item
                actions={isManagementOrExec() ? [<Button key="del" type="link" danger icon={<DeleteOutlined />} onClick={() => handleDelete(a.id)} />] : []}
              >
                <List.Item.Meta
                  avatar={<SoundOutlined style={{ fontSize: 24, color: '#1890ff' }} />}
                  title={<Space>{a.title}<Text type="secondary" style={{ fontSize: 12 }}>{a.createdAt?.slice(0, 10)}</Text></Space>}
                  description={descNode}
                />
              </List.Item>
            );
          }}
        />
      </Card>

      <Modal title="发布公告" open={open} onCancel={() => setOpen(false)} onOk={() => form.submit()} confirmLoading={submitting}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="title" label="标题" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="ranks" label="接受人" help="留空表示全员" initialValue={[]}>
            <Select mode="multiple" placeholder="选择接收等级（留空=全员）" allowClear options={RANK_OPTIONS.map((r) => ({ value: r, label: RANK_LABELS[r] }))} />
          </Form.Item>
          <Form.Item name="content" label="内容" rules={[{ required: true }]}><Input.TextArea rows={4} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
