import React, { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  CheckCircle,
  XCircle,
  AlertCircle,
  Clock,
  MinusCircle,
  Info,
  Shield,
  Award,
  Target,
  Zap,
  Crosshair,
  Sword,
  Wrench,
  Plane,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MemberRank } from '@st-squad/shared';

export type StatusType =
  | 'success' | 'error' | 'warning' | 'info' | 'pending' | 'default'
  | 'elite' | 'member' | 'reserve' | 'recruit'
  | 'spec-i' | 'spec-c' | 'spec-v' | 'spec-h'
  | 'direction' | 'role';

interface StatusConfig {
  icon: React.ElementType;
  iconUrl?: string;
  classNames: string;
  role: 'status' | 'alert' | 'none';
}

const STATUS_MAP: Record<StatusType, StatusConfig> = {
  success: {
    icon: CheckCircle,
    classNames: 'bg-green-500/10 text-green-600 border-green-500/20 hover:bg-green-500/20',
    role: 'status',
  },
  error: {
    icon: XCircle,
    classNames: 'bg-red-500/10 text-red-600 border-red-500/20 hover:bg-red-500/20',
    role: 'alert',
  },
  warning: {
    icon: AlertCircle,
    classNames: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20 hover:bg-yellow-500/20',
    role: 'alert',
  },
  info: {
    icon: Info,
    classNames: 'bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20',
    role: 'status',
  },
  pending: {
    icon: Clock,
    classNames: 'bg-orange-500/10 text-orange-600 border-orange-500/20 hover:bg-orange-500/20',
    role: 'status',
  },
  default: {
    icon: MinusCircle,
    classNames: 'bg-secondary text-secondary-foreground border-secondary-border hover:bg-secondary/80',
    role: 'none',
  },
  // ── 等级 ──
  elite: {
    icon: Award,
    classNames: 'bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20',
    role: 'status',
  },
  member: {
    icon: Shield,
    classNames: 'bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20',
    role: 'status',
  },
  reserve: {
    icon: Clock,
    classNames: 'bg-slate-500/10 text-slate-600 border-slate-500/20 hover:bg-slate-500/20',
    role: 'status',
  },
  recruit: {
    icon: Target,
    classNames: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20',
    role: 'status',
  },
  // ── 专精 ──
  'spec-i': {
    icon: Crosshair,
    iconUrl: '/spec-infantry.png',
    classNames: 'bg-red-500/10 text-red-600 border-red-500/20 hover:bg-red-500/20',
    role: 'status',
  },
  'spec-c': {
    icon: Sword,
    iconUrl: '/小队长.png',
    classNames: 'bg-purple-500/10 text-purple-600 border-purple-500/20 hover:bg-purple-500/20',
    role: 'status',
  },
  'spec-v': {
    icon: Wrench,
    iconUrl: '/载具组员.png',
    classNames: 'bg-orange-500/10 text-orange-600 border-orange-500/20 hover:bg-orange-500/20',
    role: 'status',
  },
  'spec-h': {
    icon: Plane,
    iconUrl: '/飞行员.png',
    classNames: 'bg-sky-500/10 text-sky-600 border-sky-500/20 hover:bg-sky-500/20',
    role: 'status',
  },
  direction: {
    icon: Zap,
    classNames: 'bg-orange-500/10 text-orange-600 border-orange-500/20 hover:bg-orange-500/20',
    role: 'status',
  },
  role: {
    icon: Award,
    classNames: 'bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20',
    role: 'status',
  },
};

/** 等级 → StatusType 映射 */
export const RANK_STATUS: Record<string, StatusType> = {
  [MemberRank.ELITE]: 'elite',
  [MemberRank.MEMBER]: 'member',
  [MemberRank.RESERVE]: 'reserve',
  [MemberRank.RECRUIT]: 'recruit',
};

/** 专精字母 → StatusType 映射 */
export const SPEC_STATUS: Record<string, StatusType> = {
  'I': 'spec-i',
  'C': 'spec-c',
  'V': 'spec-v',
  'H': 'spec-h',
};

export interface StatusBadgeProps {
  children: React.ReactNode;
  status: StatusType;
  className?: string;
  hideIcon?: boolean;
  closable?: boolean;
  onClose?: () => void;
}

const StatusBadge: React.FC<StatusBadgeProps> = ({
  children,
  status,
  className,
  hideIcon = false,
  closable = false,
  onClose,
}) => {
  const config = useMemo(() => STATUS_MAP[status] || STATUS_MAP['default'], [status]);
  const IconComponent = config.icon;

  return (
    <Badge
      className={cn(
        'inline-flex items-center gap-2 font-medium text-base h-7 px-3 py-0 border transition-all duration-200 cursor-default',
        config.classNames,
        className,
      )}
      role={config.role}
      aria-live={config.role === 'alert' ? 'assertive' : 'polite'}
    >
      {!hideIcon && config.iconUrl ? (
        <img src={config.iconUrl} alt="" className="h-4 w-4 object-contain" aria-hidden="true" />
      ) : !hideIcon ? (
        <IconComponent className="h-4 w-4" aria-hidden="true" />
      ) : null}
      <span className="truncate">{children}</span>
      {closable && onClose && (
        <span
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="inline-flex items-center cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
          role="button"
          aria-label="移除"
        >
          <XCircle className="h-4 w-4" />
        </span>
      )}
    </Badge>
  );
};

export default StatusBadge;
