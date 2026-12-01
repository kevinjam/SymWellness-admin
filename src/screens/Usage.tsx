import { useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  Flame,
  MessageSquareText,
  Pill,
  ScanLine,
  Salad,
  Sparkles,
  Sprout,
  FileText,
  PhoneCall,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { admin } from '../lib/endpoints';
import { fmtCurrency, fmtNumber, titleCase } from '../lib/format';
import { useResource } from '../lib/useResource';
import { Avatar, Card, CardHeader, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, Td, Th } from '../ui/kit';
import { BarChart, Donut, HBars } from '../ui/charts';
import { StatCard } from '../ui/stat';
import { PlanBadge } from '../ui/status';
import type { Tone } from '../ui/kit';

const META: Record<string, { icon: LucideIcon; color: string; tone: Tone; blurb: string }> = {
  thesis: { icon: MessageSquareText, color: 'var(--brand)', tone: 'brand', blurb: 'Messages sent in Thesis' },
  calorieScan: { icon: Flame, color: 'var(--warn)', tone: 'warn', blurb: 'Meals analysed (Pro / trial)' },
  scanner: { icon: ScanLine, color: 'var(--violet)', tone: 'violet', blurb: 'Supplement & label scans' },
  prescription: { icon: Pill, color: 'var(--info)', tone: 'info', blurb: 'Prescription scans' },
  wellnessNotes: { icon: FileText, color: 'var(--ok)', tone: 'ok', blurb: 'Wellness notes generated' },
  mealPlanner: { icon: Salad, color: 'var(--ok)', tone: 'ok', blurb: 'Meal plans generated' },
  mindfulness: { icon: Sprout, color: 'var(--violet)', tone: 'violet', blurb: 'Mindfulness searches' },
};

const AI_FEATURE_LABELS: Record<string, string> = {
  supplementsReview: 'Supplement scan',
  calorieScan: 'Calorie scan',
  aiChat: 'Thesis chat',
  wellnessNotes: 'Wellness notes',
  aiDiet: 'HealGoal diet',
  advancedInsights: 'Advanced insights',
};

const TIER_COLORS = ['var(--brand)', 'var(--info)', 'var(--violet)', 'var(--ok)', 'var(--warn)', 'var(--ink-3)'];

function aiFeatureLabel(key: string) {
  return AI_FEATURE_LABELS[key] ?? titleCase(key.replace(/([A-Z])/g, ' $1').trim());
}

export function Usage({ navigate }: { navigate: (path: string) => void }) {
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useResource((s) => admin.usage(days, s), [days]);
  const costsRes = useResource((s) => admin.aiCosts(days, s), [days]);

  const c = costsRes.data;
  const totalCalls = useMemo(() => (c ? c.byFeature.reduce((s, x) => s + x.calls, 0) : undefined), [c]);
  const avgDailyUsd = useMemo(() => {
    if (!c || !c.daily.length) return undefined;
    const sum = c.daily.reduce((s, d) => s + d.usd, 0);
    return sum / c.daily.length;
  }, [c]);
  const dailyChart = useMemo(
    () => (c ? c.daily.map((d) => ({ date: d.date, count: d.usd })) : []),
    [c],
  );
  const tierSlices = useMemo(
    () =>
      (c?.byTier ?? []).map((t, i) => ({
        label: titleCase(t.tier || 'unknown'),
        value: t.usd,
        color: TIER_COLORS[i % TIER_COLORS.length],
      })),
    [c],
  );
  const featureBars = useMemo(
    () =>
      (c?.byFeature ?? [])
        .slice()
        .sort((a, b) => b.usd - a.usd)
        .map((f) => ({
          label: aiFeatureLabel(f.feature),
          value: f.usd,
          hint: `${fmtNumber(f.calls)} calls`,
        })),
    [c],
  );

  const rangeCtrl = (
    <Segmented
      options={[
        { label: '7 days', value: 7 },
        { label: '30 days', value: 30 },
        { label: '90 days', value: 90 },
      ]}
      value={days}
      onChange={setDays}
    />
  );

  return (
    <div className="rise">
      <PageHeader
        title="Usage & AI"
        description="Feature volume and OpenAI spend in USD (from the usage ledger)."
        actions={rangeCtrl}
      />

      <p className="mb-3 text-[13px] font-medium text-ink-2">AI spend</p>
      {costsRes.error && !c ? (
        <Card className="mb-4">
          <ErrorState error={costsRes.error} onRetry={costsRes.reload} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total AI cost"
              value={fmtCurrency(c?.totalUsd)}
              icon={BadgeDollarSign}
              tone="brand"
              loading={costsRes.loading}
              hint={c ? `Since ${c.since.slice(0, 10)}` : undefined}
              spark={c?.daily.map((d) => d.usd)}
            />
            <StatCard
              label="API calls"
              value={fmtNumber(totalCalls)}
              icon={PhoneCall}
              tone="info"
              loading={costsRes.loading}
              hint="Billable AI requests"
            />
            <StatCard
              label="Avg / day"
              value={fmtCurrency(avgDailyUsd)}
              icon={BadgeDollarSign}
              tone="violet"
              loading={costsRes.loading}
              hint={`Across ${days} days`}
            />
            <StatCard
              label="Features"
              value={fmtNumber(c?.byFeature.length)}
              icon={Sparkles}
              tone="ok"
              loading={costsRes.loading}
              hint="Distinct gated features"
            />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Daily spend" subtitle={`OpenAI estimated USD · last ${days} days`} />
              {costsRes.loading ? (
                <Skeleton className="h-36 w-full" />
              ) : dailyChart.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-3">No AI usage recorded in this period.</p>
              ) : (
                <BarChart data={dailyChart} color="var(--brand)" height={120} formatValue={(n) => fmtCurrency(n)} />
              )}
            </Card>

            <Card>
              <CardHeader title="By plan tier" subtitle="Share of spend" />
              {costsRes.loading ? (
                <Skeleton className="mx-auto size-40 rounded-full" />
              ) : tierSlices.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-3">No tier data yet.</p>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <Donut
                    slices={tierSlices}
                    centerValue={fmtCurrency(c?.totalUsd, true)}
                    centerLabel="total"
                  />
                  <ul className="w-full space-y-2 text-[13px]">
                    {c?.byTier.map((t, i) => (
                      <li key={t.tier} className="flex justify-between gap-2">
                        <span className="flex items-center gap-2 font-medium text-ink">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ background: TIER_COLORS[i % TIER_COLORS.length] }}
                          />
                          {titleCase(t.tier || 'unknown')}
                        </span>
                        <span className="num text-ink-2">
                          {fmtCurrency(t.usd)} · {fmtNumber(t.calls)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader title="By feature" subtitle="Estimated USD per product surface" />
            {costsRes.loading ? (
              <Skeleton className="h-32 w-full" />
            ) : featureBars.length === 0 ? (
              <p className="pb-4 text-sm text-ink-3">No feature breakdown yet.</p>
            ) : (
              <HBars rows={featureBars} formatValue={(n) => fmtCurrency(n)} />
            )}
          </Card>

          <Card padded={false} className="mt-4">
            <div className="p-5 pb-0">
              <CardHeader
                title="Top AI spenders"
                subtitle={`Highest estimated OpenAI cost in the last ${days} days`}
              />
            </div>
            {costsRes.loading ? (
              <div className="p-5">
                <Skeleton className="h-40 w-full" />
              </div>
            ) : !c || c.topUsers.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No AI usage yet"
                body="Spend will appear once Pro and trial users run gated AI features."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead className="border-y border-line bg-panel-2/60">
                    <tr>
                      <Th>#</Th>
                      <Th>User</Th>
                      <Th>Plan</Th>
                      <Th className="text-right">Calls</Th>
                      <Th className="text-right">Cost</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {c.topUsers.map((u, i) => (
                      <tr
                        key={u.userId}
                        className="cursor-pointer hover:bg-panel-2/70"
                        onClick={() => navigate(`users/${u.userId}`)}
                        onKeyDown={(e) => e.key === 'Enter' && navigate(`users/${u.userId}`)}
                        tabIndex={0}
                        role="link"
                      >
                        <Td className="num w-12 text-ink-3">{i + 1}</Td>
                        <Td>
                          <div className="flex items-center gap-3">
                            <Avatar name={u.name ?? u.userId} size={32} />
                            <div className="min-w-0">
                              <div className="truncate font-medium">{u.name ?? 'Unknown user'}</div>
                              {u.email ? (
                                <div className="truncate text-[13px] text-ink-3">{u.email}</div>
                              ) : null}
                            </div>
                          </div>
                        </Td>
                        <Td>{u.plan ? <PlanBadge plan={u.plan} /> : '–'}</Td>
                        <Td className="num text-right">{fmtNumber(u.calls)}</Td>
                        <Td className="num text-right font-semibold">{fmtCurrency(u.usd)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <p className="mb-3 mt-8 text-[13px] font-medium text-ink-2">Feature activity</p>

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {loading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i}>
                    <Skeleton className="h-40 w-full" />
                  </Card>
                ))
              : data?.features.map((f) => {
                  const m = META[f.key] ?? META.thesis;
                  return (
                    <Card key={f.key}>
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[13px] font-medium text-ink-3">{f.label}</p>
                          <p className="num mt-1 text-[28px] font-semibold leading-none tracking-tight text-ink">
                            {fmtNumber(f.total)}
                          </p>
                          <p className="mt-1.5 text-xs text-ink-3">{m.blurb}</p>
                        </div>
                        <span
                          className="grid size-10 place-items-center rounded-xl bg-panel-2"
                          style={{ color: m.color }}
                        >
                          <m.icon className="size-5" />
                        </span>
                      </div>
                      <BarChart data={f.series} color={m.color} height={96} />
                    </Card>
                  );
                })}
          </div>

          <Card padded={false} className="mt-4">
            <div className="p-5 pb-0">
              <CardHeader title="Most active in Thesis" subtitle={`Top accounts by messages in the last ${days} days`} />
            </div>
            {loading ? (
              <div className="p-5">
                <Skeleton className="h-40 w-full" />
              </div>
            ) : !data || data.topUsers.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No Thesis activity yet"
                body="Activity will appear here once people start chatting."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead className="border-y border-line bg-panel-2/60">
                    <tr>
                      <Th>#</Th>
                      <Th>User</Th>
                      <Th>Plan</Th>
                      <Th className="text-right">Messages</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.topUsers.map((u, i) => (
                      <tr
                        key={u.userId}
                        className="cursor-pointer hover:bg-panel-2/70"
                        onClick={() => navigate(`users/${u.userId}`)}
                        onKeyDown={(e) => e.key === 'Enter' && navigate(`users/${u.userId}`)}
                        tabIndex={0}
                        role="link"
                      >
                        <Td className="num w-12 text-ink-3">{i + 1}</Td>
                        <Td>
                          <div className="flex items-center gap-3">
                            <Avatar name={u.name} size={32} />
                            <div className="min-w-0">
                              <div className="truncate font-medium">{u.name}</div>
                              <div className="truncate text-[13px] text-ink-3">{u.email}</div>
                            </div>
                          </div>
                        </Td>
                        <Td>
                          <PlanBadge plan={u.plan} />
                        </Td>
                        <Td className="num text-right font-semibold">{fmtNumber(u.messages)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}