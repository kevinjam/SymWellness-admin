import { useState } from 'react';
import { Mail, AlertTriangle } from 'lucide-react';
import { admin } from '../lib/endpoints';
import { fmtNumber, fmtRelative, titleCase } from '../lib/format';
import { useResource } from '../lib/useResource';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Pagination,
  Segmented,
  Select,
  Skeleton,
  Td,
  Th,
  type Tone,
} from '../ui/kit';
import { BarChart, HBars } from '../ui/charts';
import { StatCard } from '../ui/stat';

const STATUS: Record<string, { tone: Tone; label: string }> = {
  sent: { tone: 'ok', label: 'Sent' },
  failed: { tone: 'bad', label: 'Failed' },
  claimed: { tone: 'warn', label: 'In progress' },
};

export function EmailNotificationsPanel({ onOpenUser }: { onOpenUser: (userId: string) => void }) {
  const [days, setDays] = useState(30);
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, error, loading, reload } = useResource(
    (s) =>
      admin.emailActivity(
        {
          days,
          page,
          limit: 25,
          ...(kind ? { kind } : {}),
          ...(status ? { status } : {}),
        },
        s
      ),
    [days, kind, status, page]
  );

  const kindBars =
    data?.summary.byKind.map((k) => ({
      label: k.label,
      value: k.sent,
      hint: k.failed > 0 ? `${fmtNumber(k.failed)} failed` : undefined,
    })) ?? [];

  return (
    <div className="rise-delay">
      {!data?.configured && (
        <div className="mb-5 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          Brevo email is not configured on the server (missing API key or sender). Nothing will send until{' '}
          <code className="text-xs">BREVO_API_KEY</code> and <code className="text-xs">BREVO_SENDER_EMAIL</code> are set.
        </div>
      )}
      {data && !data.lifecycleEnabled && (
        <div className="mb-5 rounded-xl bg-panel-2 px-4 py-3 text-sm text-ink-2 hairline">
          Lifecycle campaigns (onboarding, win-back, signup inactive) are <b>off</b>. Set{' '}
          <code className="text-xs">LIFECYCLE_EMAILS_ENABLED=true</code> on the backend to run them on the hourly schedule.
          Active campaigns when enabled: {data.lifecycleCampaigns.join(', ') || '—'}.
        </div>
      )}
      {data && data.summary.staleClaims > 0 && (
        <div className="mb-5 flex items-start gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            <b>{fmtNumber(data.summary.staleClaims)}</b> email sends appear stuck in “claimed” for over 2 hours (likely a
            crashed send). They will be retried on the next lifecycle run.
          </span>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          options={[
            { label: '7 days', value: 7 },
            { label: '30 days', value: 30 },
            { label: '90 days', value: 90 },
          ]}
          value={days}
          onChange={(v) => {
            setDays(v);
            setPage(1);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Select
            className="min-w-[160px]"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All email types</option>
            {(data?.kinds ?? []).map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </Select>
          <Select
            className="min-w-[130px]"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="claimed">In progress</option>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Sent"
          value={fmtNumber(data?.summary.sent)}
          icon={Mail}
          tone="ok"
          loading={loading}
          hint={data ? `Since ${data.since.slice(0, 10)}` : undefined}
        />
        <StatCard
          label="Failed"
          value={fmtNumber(data?.summary.failed)}
          icon={AlertTriangle}
          tone={data && data.summary.failed > 0 ? 'bad' : 'neutral'}
          loading={loading}
        />
        <StatCard
          label="Welcome (accounts)"
          value={fmtNumber(data?.summary.welcomeAccountFlags)}
          icon={Mail}
          tone="brand"
          loading={loading}
          hint="Users with welcomeEmailSentAt"
        />
        <StatCard
          label="In progress"
          value={fmtNumber(data?.summary.claimed)}
          icon={Mail}
          tone="warn"
          loading={loading}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="By campaign" subtitle="Successful sends in the period" />
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : kindBars.length === 0 ? (
            <p className="pb-2 text-sm text-ink-3">No email activity in this period yet.</p>
          ) : (
            <HBars rows={kindBars} />
          )}
        </Card>
        <Card>
          <CardHeader title="Daily volume" subtitle="All successful sends" />
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : !data?.daily.length ? (
            <p className="pb-2 text-sm text-ink-3">No sends yet.</p>
          ) : (
            <BarChart data={data.daily.map((d) => ({ date: d.date, count: d.count }))} height={120} />
          )}
        </Card>
      </div>

      <Card padded={false} className="mt-4">
        <div className="p-5 pb-3">
          <CardHeader
            title="Delivery log"
            subtitle="Welcome, onboarding, win-back, trial ending, and other ledgered emails (privacy: subject lines are not stored)."
          />
        </div>
        {error && !data ? (
          <div className="p-5">
            <ErrorState error={error} onRetry={reload} />
          </div>
        ) : loading ? (
          <div className="border-t border-line p-5">
            <Skeleton className="h-48 w-full" />
          </div>
        ) : !data || data.entries.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No email log entries"
            body="Lifecycle and welcome sends appear here once Brevo accepts them."
          />
        ) : (
          <>
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[880px]">
                <thead className="border-b border-line bg-panel-2/60">
                  <tr>
                    <Th>Recipient</Th>
                    <Th>Type</Th>
                    <Th>Key</Th>
                    <Th>Status</Th>
                    <Th>Sent</Th>
                    <Th>Brevo ID</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.entries.map((e) => {
                    const typeLabel =
                      data.kinds.find((k) => k.key === e.kind)?.label ?? titleCase(e.kind.replace(/_/g, ' '));
                    return (
                      <tr key={e.id} className="hover:bg-panel-2/70">
                        <Td>
                          <button
                            type="button"
                            className="text-left"
                            onClick={() => e.userId && onOpenUser(e.userId)}
                          >
                            <div className="font-medium text-brand">{e.name || 'Unknown user'}</div>
                            <div className="text-[13px] text-ink-3">{e.email || e.userId}</div>
                          </button>
                        </Td>
                        <Td className="text-ink-2">{typeLabel}</Td>
                        <Td className="max-w-[200px] truncate font-mono text-xs text-ink-3" title={e.key}>
                          {e.key}
                        </Td>
                        <Td>
                          <Badge tone={STATUS[e.status]?.tone ?? 'neutral'} dot>
                            {STATUS[e.status]?.label ?? e.status}
                          </Badge>
                          {e.error ? (
                            <div className="mt-1 max-w-[220px] truncate text-xs text-bad" title={e.error}>
                              {e.error}
                            </div>
                          ) : null}
                        </Td>
                        <Td className="text-ink-2 text-[13px]">
                          {e.sentAt ? fmtRelative(e.sentAt) : fmtRelative(e.createdAt)}
                        </Td>
                        <Td className="max-w-[120px] truncate font-mono text-xs text-ink-3" title={e.messageId}>
                          {e.messageId || '—'}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              pages={data.pages}
              total={data.total}
              noun="emails"
              onChange={setPage}
            />
          </>
        )}
      </Card>
    </div>
  );
}