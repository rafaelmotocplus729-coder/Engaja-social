import { NextResponse } from 'next/server';
import { db } from '@/prisma/db';

export async function GET() {
  try {
    const [flowStats, activeFlowsStats, contactStats, channelAccounts] =
      await Promise.all([
        db.orm.public.AutomationFlow.aggregate((agg) => ({
          totalExecutions: agg.sum('executions'),
          totalClicks: agg.sum('linkClicks'),
          totalLeads: agg.sum('leadsCaptured'),
        })),
        db.orm.public.AutomationFlow
          .where({ active: true })
          .aggregate((agg) => ({
            activeFlowsCount: agg.count(),
          })),
        db.orm.public.Contact.aggregate((agg) => ({
          totalContacts: agg.count(),
        })),
        db.orm.public.ChannelAccount
          .select('id', 'channel', 'accountName', 'accountId', 'webhookActive', 'createdAt', 'updatedAt')
          .orderBy((a) => a.createdAt.asc())
          .all(),
      ]);

    return NextResponse.json({
      totalExecutions: flowStats.totalExecutions ?? 0,
      totalClicks: flowStats.totalClicks ?? 0,
      totalLeads: flowStats.totalLeads ?? 0,
      totalContacts: contactStats.totalContacts,
      activeFlowsCount: activeFlowsStats.activeFlowsCount,
      channelAccounts: channelAccounts.map((acc) => ({
        id: acc.id,
        channel: acc.channel,
        accountName: acc.accountName,
        accountId: acc.accountId,
        webhookActive: acc.webhookActive,
        createdAt: acc.createdAt.toISOString(),
        updatedAt: acc.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('[GET /api/dashboard]', err);
    return NextResponse.json(
      { error: 'Failed to load dashboard metrics' },
      { status: 500 }
    );
  }
}
