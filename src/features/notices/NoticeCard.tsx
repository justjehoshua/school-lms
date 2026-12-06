import type { ReactNode } from 'react';
import { Pin } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { formatDateTime } from '@/utils/format';
import type { Notice } from '@/services/noticeService';

export function NoticeCard({ notice, audience, actions }: { notice: Notice; audience: string; actions?: ReactNode }) {
  const expired = !!notice.expires_at && new Date(notice.expires_at) < new Date();
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {notice.pinned && <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><Pin className="h-3.5 w-3.5" aria-hidden /> Pinned</span>}
            <Badge tone={notice.class_id ? 'blue' : 'green'}>{audience}</Badge>
            {expired && <Badge tone="gray">Expired</Badge>}
          </div>
          <h2 className="mt-1.5 text-lg font-semibold text-slate-900">{notice.title}</h2>
          <p className="text-sm text-slate-500">{notice.author_name} · {formatDateTime(notice.created_at)}</p>
        </div>
        {actions}
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700">{notice.body}</p>
    </Card>
  );
}
