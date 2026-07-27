import { useEffect, useState } from 'react';
import { Card, Col, Row, Typography, Space } from 'antd';
import {
  TeamOutlined, UserAddOutlined, CalendarOutlined, RiseOutlined,
  ThunderboltOutlined, TrophyOutlined, CrownOutlined,
} from '@ant-design/icons';
import { MemberRank, RANK_LABELS, RANK_COLORS } from '@st-squad/shared';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';

const { Title, Text } = Typography;

const RANK_ORDER = [MemberRank.ELITE, MemberRank.MEMBER, MemberRank.RESERVE, MemberRank.RECRUIT];

interface DashboardStats {
  total: number;
  byRank: Record<string, number>;
  newThisMonth: number;
  activityRate: number;
  eventsThisMonth: number;
  mgmtCount: number;
  execCount: number;
  recentMatches: number;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    client.get('/members/stats')
      .then((res) => { if (res.data.success) setStats(res.data.data); else setError(true); })
      .catch(() => setError(true));
  }, []);

  if (error) return <div style={{ padding: 40, textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>数据加载失败，请刷新重试</div>;
  if (!stats) return <div style={{ padding: 40, textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>加载中...</div>;

  const pyramidData = RANK_ORDER.map((rank) => ({
    rank,
    label: RANK_LABELS[rank],
    count: stats.byRank[rank] || 0,
    color: RANK_COLORS[rank],
    width: rank === MemberRank.ELITE ? 30 : rank === MemberRank.MEMBER ? 50 : rank === MemberRank.RESERVE ? 70 : 90,
  }));

  return (
    <div>
      {/* 战队横幅 */}
      <div
        className="hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-300"
        style={{
        background: 'linear-gradient(135deg, rgb(35 35 35 / 24%) 0%, rgb(43 58 58 / 15%) 50%, rgb(31 77 77 / 16%) 100%)',
        borderRadius: 12, padding: '28px 32px', marginBottom: 20,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
            <img src="/logo.png" alt="ST" style={{ width: 52, height: 52, objectFit: 'contain' }} />
            <div>
              <Title level={3} style={{ margin: 0, color: '#e8e6e3', letterSpacing: 3, fontWeight: 700 }}>SPECIAL TACTICS TEAM</Title>
              <Text style={{ color: '#8892a4', fontSize: 13, letterSpacing: 1 }}>战术小队战队管理系统</Text>
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 40, fontWeight: 800, color: '#c9a227', lineHeight: 1 }}>{stats.total}</div>
          <Text style={{ color: '#8892a4', fontSize: 12 }}>战队总兵力</Text>
        </div>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {[
          { title: '本月新增', value: stats.newThisMonth, suffix: '人', icon: <UserAddOutlined />, color: '#52c41a', bg: 'rgba(82,196,26,0.15)', onClick: () => navigate('/members') },
          { title: '本月活动', value: stats.eventsThisMonth, suffix: '场', icon: <CalendarOutlined />, color: '#ff7a45', bg: 'rgba(255,122,69,0.15)', onClick: () => navigate('/events') },
          { title: '近30天活跃率', value: stats.activityRate, suffix: '%', icon: <RiseOutlined />, color: '#40a9ff', bg: 'rgba(64,169,255,0.15)' },
          { title: '近期赛事', value: stats.recentMatches, suffix: '场', icon: <TrophyOutlined />, color: '#b37feb', bg: 'rgba(179,127,235,0.15)', onClick: () => navigate('/competitive') },
        ].map((item, i) => (
          <Col xs={24} sm={12} lg={6} key={i}>
            <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200" hoverable={!!item.onClick} onClick={item.onClick}
              style={{ borderLeft: `4px solid ${item.color}`, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              styles={{ body: { padding: '20px 24px' } }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <Text type="secondary" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{item.title}</Text>
                  <div style={{ fontSize: 28, fontWeight: 700, color: item.color, marginTop: 4, lineHeight: 1 }}>
                    {item.value}{item.suffix && <span style={{ fontSize: 14, fontWeight: 400, marginLeft: 2 }}>{item.suffix}</span>}
                  </div>
                </div>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: item.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: item.color }}>
                  {item.icon}
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* 编制金字塔 */}
      <Card className="hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
        title={<Space><ThunderboltOutlined style={{ color: '#c9a227' }} /><span style={{ letterSpacing: 2 }}>编制金字塔</span></Space>}
        style={{ borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
        styles={{ body: { padding: '24px 32px' } }}
      >
        {/* 管理层 + 执行组标签 */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginBottom: 16 }}>
          <div className="hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-default" style={{ textAlign: 'center', background: 'linear-gradient(135deg, #c9a22722, #c9a22711)', borderRadius: 8, padding: '8px 20px', border: '1px solid #c9a22744' }}>
            <CrownOutlined style={{ color: '#c9a227', fontSize: 18, marginBottom: 4 }} />
            <div style={{ fontWeight: 700, color: '#c9a227', fontSize: 13 }}>管理层</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#c9a227' }}>{stats.mgmtCount}<span style={{ fontSize: 12, fontWeight: 400 }}>人</span></div>
          </div>
          <div className="hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-default" style={{ textAlign: 'center', background: 'linear-gradient(135deg, #c44d3422, #c44d3411)', borderRadius: 8, padding: '8px 20px', border: '1px solid #c44d3444' }}>
            <ThunderboltOutlined style={{ color: '#c44d34', fontSize: 18, marginBottom: 4 }} />
            <div style={{ fontWeight: 700, color: '#c44d34', fontSize: 13 }}>执行组</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#c44d34' }}>{stats.execCount}<span style={{ fontSize: 12, fontWeight: 400 }}>人</span></div>
          </div>
        </div>

        {/* 四层金字塔 */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          {pyramidData.map((item) => (
            <div key={item.rank} style={{ textAlign: 'center', width: `${item.width}%`, transition: 'width 0.3s' }}>
              <div
                className="hover:scale-105 transition-transform duration-200 cursor-default"
                style={{
                background: `linear-gradient(180deg, ${item.color}dd, ${item.color})`,
                borderRadius: 6, padding: '10px 0', marginBottom: 4,
                boxShadow: `0 2px 8px ${item.color}44`,
                opacity: item.count > 0 ? 1 : 0.35,
              }}>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, letterSpacing: 1 }}>{item.label}</div>
                <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 20, fontWeight: 800 }}>{item.count}<span style={{ fontSize: 12, fontWeight: 400 }}>人</span></div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
