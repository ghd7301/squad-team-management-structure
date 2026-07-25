import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Descriptions, Space, Typography, Button, Empty, Timeline, Table, Modal, Input, message, Select, DatePicker, Form } from 'antd';
import { ArrowLeftOutlined, ArrowUpOutlined, ArrowDownOutlined, PlusOutlined, EditOutlined } from '@ant-design/icons';
import { MemberRank, RANK_LABELS, Specialization, SPECIALIZATION_LABELS } from '@st-squad/shared';
import { useAuthStore } from '../../stores/auth';
import client from '../../api/client';
import dayjs from 'dayjs';
import StatusBadge, { RANK_STATUS, SPEC_STATUS } from '@/components/ui/status-badge';

const { Title } = Typography;
const RANK_ORDER = [MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE];
const STATUS_LABELS: Record<string, string> = {
  applying: '申请中', recruit: '新兵营', reserve: '预备役',
  member: '正式队员', elite: '精英', retired: '退役',
};

interface Direction { id: string; code: string; name: string; }

export default function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const canManage = useAuthStore((s) => s.canManage);
  const isManagement = useAuthStore((s) => s.isManagement);
  const canAddMember = useAuthStore((s) => s.canAddMember);
  const [member, setMember] = useState<Record<string, unknown> | null>(null);
  const [reasonOpen, setReasonOpen] = useState<'promote' | 'demote' | 'retire' | null>(null);
  const [reason, setReason] = useState('');
  const [directions, setDirections] = useState<Direction[]>([]);
  const [appointOpen, setAppointOpen] = useState(false);
  const [appointCode, setAppointCode] = useState<string>('');
  const [editOpen, setEditOpen] = useState(false);
  const [editForm] = Form.useForm();
  const [kickOpen, setKickOpen] = useState(false);
  const [kickReason, setKickReason] = useState('');
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleCode, setRoleCode] = useState<string>('');
  const myMemberId = useAuthStore((s) => s.user?.memberId);
  const isSelf = myMemberId === id;
  const isHrExec = useAuthStore((s) => (s.user?.execDirections || []).includes('exec_hr'));

  const fetchMember = () => {
    client.get(`/members/${id}`).then((r) => { if (r.data.success) setMember(r.data.data); });
  };
  useEffect(() => { fetchMember(); client.get('/directions').then((r) => setDirections(r.data.data)); }, [id]);

  const handleAction = async (action: 'promote' | 'demote' | 'retire') => {
    try {
      const res = await client.post(`/members/${id}/${action}`, { reason });
      if (res.data.success) { message.success('操作成功'); setReasonOpen(null); setReason(''); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleAppoint = async () => {
    if (!appointCode) return;
    try {
      const res = await client.post(`/members/${id}/appoint`, { directionCode: appointCode });
      if (res.data.success) { message.success('已委任'); setAppointOpen(false); setAppointCode(''); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleEdit = async (values: Record<string, unknown>) => {
    try {
      const payload = { ...values };
      if (payload.joinDate && dayjs.isDayjs(payload.joinDate)) {
        payload.joinDate = (payload.joinDate as dayjs.Dayjs).format('YYYY-MM-DD');
      }
      const res = await client.put(`/members/${id}`, payload);
      if (res.data.success) { message.success('已更新'); setEditOpen(false); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('编辑失败'); }
  };

  const handleKick = async () => {
    try {
      const res = await client.post(`/members/${id}/kick`, { reason: kickReason });
      if (res.data.success) { message.success(res.data.message); navigate('/members'); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleDismiss = async (directionCode: string) => {
    try {
      const res = await client.post(`/members/${id}/dismiss`, { directionCode });
      if (res.data.success) { message.success('已取消委任'); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleAssignRole = async () => {
    if (!roleCode) return;
    try {
      const res = await client.post(`/members/${id}/assign-role`, { roleCode });
      if (res.data.success) { message.success(res.data.message); setRoleOpen(false); setRoleCode(''); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  const handleRemoveRole = async (code: string) => {
    try {
      const res = await client.post(`/members/${id}/remove-role`, { roleCode: code });
      if (res.data.success) { message.success(res.data.message); fetchMember(); }
      else message.error(res.data.error);
    } catch { message.error('操作失败'); }
  };

  // 管理层标签
  const [mgmtNotes, setMgmtNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // 晋升时间线
  const [timeline, setTimeline] = useState<Array<{ type: string; label: string; date: string; detail: string }>>([]);

  useEffect(() => {
    if (member && (member as Record<string, unknown>).managementNotes !== undefined) {
      setMgmtNotes(((member as Record<string, unknown>).managementNotes as string) || '');
    }
  }, [member]);

  useEffect(() => { client.get(`/members/${id}/timeline`).then((r) => setTimeline(r.data.data || [])); }, [id]);

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await client.put(`/members/${id}/notes`, { notes: mgmtNotes });
      message.success('已保存');
      setMember((prev) => prev ? { ...prev, managementNotes: mgmtNotes } : prev);
    } catch { message.error('保存失败'); }
    setSavingNotes(false);
  };

  if (!member) return <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>加载中...</div>;
  if (!(member as Record<string, unknown>).gameId) return <Empty description="成员不存在" />;

  const m = member as Record<string, unknown>;
  const specs = (m.specializations as string[]) || [];
  const execDirs = (m.execDirections as string[]) || [];
  const roleAssignments = (m.roleAssignments as Array<{ role: { code: string; name: string } }>) || [];
  const mgmtRoles = roleAssignments.filter((ra) => ['captain', 'vice_captain'].includes(ra.role.code));
  const gameIdHistories = (m.gameIdHistories as Array<{ oldId: string; newId: string; changedAt: string }>) || [];
  const rankHistories = (m.rankHistories as Array<{ fromRank: string; toRank: string; reason: string; createdAt: string }>) || [];
  const tagRecords = (m.tagRecords as Array<{ bracket: string; suffix: string; fullTag: string; assignedAt: string }>) || [];
  const dirName = (code: string) => directions.find((d) => d.code === code)?.name || code;
  const availableDirs = directions.filter((d) => !execDirs.includes(d.code));

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/members')}>返回列表</Button>
        {(isSelf || isManagement() || isHrExec) && (
          <Button icon={<EditOutlined />} onClick={() => { editForm.setFieldsValue({ qqNickname: m.qqNickname, joinDate: m.joinDate ? dayjs(m.joinDate as string) : undefined, availableSlots: m.availableSlots, specializations: specs, steamId: m.steamId }); setEditOpen(true); }}>编辑资料</Button>
        )}
        {isSelf && (
          <Button danger onClick={async () => {
            Modal.confirm({
              title: '确认解绑？',
              content: '解绑后将清除你的登录账号和密码。队员信息（等级、专精、队标等）将保留。你可以用 Steam64 重新注册绑定。',
              okText: '确认解绑',
              okType: 'danger',
              cancelText: '取消',
              onOk: async () => {
                try {
                  const res = await client.post('/auth/unbind');
                  if (res.data.success) { message.success(res.data.message); navigate('/login', { replace: true }); }
                  else message.error(res.data.error);
                } catch { message.error('操作失败'); }
              },
            });
          }}>解绑账号</Button>
        )}
        {isManagement() && m.status !== 'retired' && (
          <>
            <Button icon={<ArrowUpOutlined />} onClick={() => setReasonOpen('promote')}
              disabled={!RANK_ORDER.includes(m.rank as MemberRank) || m.rank === MemberRank.ELITE}>晋升</Button>
            <Button icon={<ArrowDownOutlined />} onClick={() => setReasonOpen('demote')}
              disabled={!RANK_ORDER.includes(m.rank as MemberRank) || m.rank === MemberRank.RECRUIT}>降级</Button>
            <Button danger onClick={() => setReasonOpen('retire')}>退役</Button>
            {isManagement() && <Button icon={<PlusOutlined />} onClick={() => setAppointOpen(true)}>委任</Button>}
            {isManagement() && (
              <Button
                onClick={() => {
                  Modal.confirm({
                    title: '重置密码',
                    content: `确认重置 ${m.qqNickname} 的密码吗？新密码将随机生成。`,
                    okText: '确认重置',
                    onOk: async () => {
                      try {
                        const res = await client.post(`/members/${m.id}/reset-password`);
                        if (res.data.success) {
                          Modal.success({ title: '密码已重置', content: `新密码：${res.data.data.newPassword}`, okText: '知道了' });
                        } else message.error(res.data.error);
                      } catch { message.error('操作失败'); }
                    },
                  });
                }}
              >重置密码</Button>
            )}
          </>
        )}
        {canAddMember() && m.status !== 'retired' && (
          <Button danger type="primary" onClick={() => setKickOpen(true)}>踢出</Button>
        )}
      </Space>

      <Modal title="操作原因" open={!!reasonOpen} onOk={() => handleAction(reasonOpen!)} onCancel={() => setReasonOpen(null)}>
        <Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="请输入原因（选填）" rows={3} />
      </Modal>

      <Modal title="编辑资料" open={editOpen} onOk={() => editForm.submit()} onCancel={() => setEditOpen(false)}>
        <Form form={editForm} layout="vertical" onFinish={handleEdit}>
          <Form.Item name="qqNickname" label="游戏昵称" help="修改后队标前缀会自动更新"><Input /></Form.Item>
          <Form.Item name="joinDate" label="入队日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="availableSlots" label="一般上线时间"><Input placeholder="如: 每晚 20:00-23:00" /></Form.Item>
          {(isManagement() || isHrExec) && (
            <>
              <Form.Item name="steamId" label="Steam 64位ID" help="17位数字，7656119开头"><Input placeholder="7656119XXXXXXXXXX" /></Form.Item>
              <Form.Item name="specializations" label="专精方向（仅管理层/人事可修改）">
                <Select mode="multiple" options={Object.values(Specialization).map((s) => ({ value: s, label: SPECIALIZATION_LABELS[s] }))} />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>

      <Modal title="踢出成员" open={kickOpen} onOk={handleKick} onCancel={() => { setKickOpen(false); setKickReason(''); }}
        okText="确认踢出" okButtonProps={{ danger: true }}>
        <p>确认踢出 <strong>{m.qqNickname as string}</strong>？该成员将被删除并加入黑名单，永不录用。</p>
        <Input.TextArea value={kickReason} onChange={(e) => setKickReason(e.target.value)} placeholder="踢出原因（必填）" rows={3} />
      </Modal>

      <Modal title="委任执行组方向" open={appointOpen} onOk={handleAppoint} onCancel={() => { setAppointOpen(false); setAppointCode(''); }}>
        <Select
          style={{ width: '100%' }} placeholder="选择方向"
          value={appointCode || undefined} onChange={(v) => setAppointCode(v)}
          options={availableDirs.map((d) => ({ value: d.code, label: d.name }))}
        />
      </Modal>

      <Modal title="任命管理层" open={roleOpen} onOk={handleAssignRole} onCancel={() => { setRoleOpen(false); setRoleCode(''); }}>
        <p>仅精英可被任命。任命后该成员需重新登录生效。</p>
        <Select
          style={{ width: '100%' }} placeholder="选择角色"
          value={roleCode || undefined} onChange={(v) => setRoleCode(v)}
          options={[
            { value: 'captain', label: '队长', disabled: mgmtRoles.some((r) => r.role.code === 'captain') },
            { value: 'vice_captain', label: '副队长', disabled: mgmtRoles.some((r) => r.role.code === 'vice_captain') },
          ]}
        />
      </Modal>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="基本信息">
          <Descriptions column={1} size="middle" bordered>
            <Descriptions.Item label="队标">
              {(() => {
                const parts = ((m.gameId as string) || '').split(' ');
                let tags = parts.filter((p: string) => /^[=\-\[].*[=\-\]]$/.test(p));
                if (tags.length > 1) {
                  const rankOrder: Record<string, number> = { '=': 3, '-': 2, '[': 1 };
                  tags = [tags.reduce((a, b) => (rankOrder[a[0]] || 0) >= (rankOrder[b[0]] || 0) ? a : b)];
                }
                return tags.length > 0
                  ? <Space size={2}>{tags.map((t: string, i: number) => <code key={i} style={{ fontSize: 12 }}>{t}</code>)}</Space>
                  : <span style={{ color: '#ccc' }}>无</span>;
              })()}
            </Descriptions.Item>
            <Descriptions.Item label="游戏 ID"><span style={{ fontSize: 14 }}>{m.qqNickname as string}</span></Descriptions.Item>
            <Descriptions.Item label="Steam64"><code>{m.steamId as string || '-'}</code></Descriptions.Item>
            <Descriptions.Item label="等级">
                <StatusBadge status={RANK_STATUS[m.rank as string]}>{RANK_LABELS[m.rank as string]}</StatusBadge>
              </Descriptions.Item>
            <Descriptions.Item label="状态">{STATUS_LABELS[m.status as string] || (m.status as string)}</Descriptions.Item>
            <Descriptions.Item label="专精">
                <Space size={4}>
                  {specs.map((s) => (
                    <StatusBadge key={s} status={SPEC_STATUS[s]}>{SPECIALIZATION_LABELS[s as Specialization]}</StatusBadge>
                  ))}
                  {specs.length === 0 && '无'}
                </Space>
              </Descriptions.Item>
            <Descriptions.Item label="执行组方向">
              {execDirs.length > 0 ? (
                <Space size={4} wrap>
                  {execDirs.map((code) => (
                    <StatusBadge key={code} status="direction" closable={isManagement()} onClose={() => handleDismiss(code)}>{dirName(code)}</StatusBadge>
                  ))}
                </Space>
              ) : <span style={{ color: '#ccc' }}>未分配</span>}
            </Descriptions.Item>
            <Descriptions.Item label="管理层角色">
              {mgmtRoles.length > 0 ? (
                <Space size={4} wrap>
                  {mgmtRoles.map((ra) => (
                    <StatusBadge key={ra.role.code} status="role" closable={isManagement()} onClose={() => handleRemoveRole(ra.role.code)}>{ra.role.name}</StatusBadge>
                  ))}
                </Space>
              ) : <span style={{ color: '#ccc' }}>无</span>}
              {isManagement() && m.status !== 'retired' && m.rank === 'elite' && mgmtRoles.length === 0 && (
                <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => setRoleOpen(true)} style={{ marginLeft: 4 }}>任命</Button>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="入队日期">{m.joinDate as string}</Descriptions.Item>
            <Descriptions.Item label="一般上线时间">{(m.availableSlots as string) || '-'}</Descriptions.Item>
            <Descriptions.Item label="Squad 时长">
              {m.steamId ? (
                <span>
                  {m.squadPlaytime != null
                    ? `${(Math.round(Number(m.squadPlaytime) / 6) / 10)} 小时`
                    : <span style={{ color: '#999' }}>未查询</span>}
                  <Button
                    size="small"
                    type="link"
                    style={{ marginLeft: 6, fontSize: 11 }}
                    onClick={async () => {
                      try {
                        const res = await client.post(`/members/${m.id}/refresh-playtime`);
                        if (res.data.success) {
                          message.success(`已更新: ${res.data.data.playtimeHours} 小时`);
                          fetchMember();
                        } else message.error(res.data.error);
                      } catch { message.error('查询失败'); }
                    }}
                  >刷新</Button>
                </span>
              ) : <span style={{ color: '#ccc' }}>未绑定 Steam</span>}
            </Descriptions.Item>
          </Descriptions>
        </Card>

        {/* 管理层内部标签 */}
        {isManagement() && (
          <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="管理层标签" extra={<Button size="small" type="primary" onClick={handleSaveNotes} loading={savingNotes}>保存</Button>}>
            <Input.TextArea value={mgmtNotes} onChange={(e) => setMgmtNotes(e.target.value)}
              placeholder="内部备注，仅管理层可见。最长300字。" maxLength={300} rows={3} showCount />
          </Card>
        )}

        {/* 晋升时间线 */}
        {timeline.length > 0 && (
          <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="晋升路线">
            <Timeline items={timeline.map((e) => ({
              color: e.type === 'rank' ? 'blue' : e.type === 'tag' ? 'green' : 'orange',
              children: <div><strong>{e.label}</strong><span style={{ color: 'rgba(255,255,255,0.5)', marginLeft: 8, fontSize: 12 }}>{e.date}</span>{e.detail && <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>{e.detail}</div>}</div>,
            }))} />
          </Card>
        )}

        <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="队标记录">
          {tagRecords.length > 0 ? (
            <Timeline items={tagRecords.map((t) => ({ children: <span>获得 <code style={{  }}>{t.fullTag}</code> <span style={{ color: 'rgba(255,255,255,0.5)', marginLeft: 8 }}>{t.assignedAt}</span></span> }))} />
          ) : <div style={{ color: '#999', padding: '20px 0' }}>暂无队标记录</div>}
        </Card>

        {gameIdHistories.length > 0 && (
          <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="ID 改名记录">
            <Table dataSource={gameIdHistories} rowKey="changedAt" size="small" pagination={false}
              columns={[
                { title: '旧 ID', dataIndex: 'oldId', render: (v: string) => <code style={{  }}>{v}</code> },
                { title: '新 ID', dataIndex: 'newId', render: (v: string) => <code style={{  }}>{v}</code> },
                { title: '时间', dataIndex: 'changedAt' },
              ]} />
          </Card>
        )}

        {rankHistories.length > 0 && (
          <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" title="晋升记录">
            <Timeline items={rankHistories.map((h) => ({
              color: 'blue',
              children: <span>{RANK_LABELS[h.fromRank]} → {RANK_LABELS[h.toRank]} <span style={{ color: 'rgba(255,255,255,0.5)', marginLeft: 8 }}>{h.createdAt}</span><br /><span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>{h.reason}</span></span>,
            }))} />
          </Card>
        )}
      </div>
    </div>
  );
}
