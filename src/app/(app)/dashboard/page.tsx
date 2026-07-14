"use client";

import Link from "next/link";
import {
  Clock,
  DollarSign,
  MessageSquare,
  Send,
  Users,
} from "lucide-react";

import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { formatNumber, formatUSD } from "~/lib/format";
import { CAMPAIGN_STATUS_COLOR } from "../_components/status";
import { api } from "~/trpc/react";

export default function DashboardPage() {
  const { data, isLoading } = api.dashboard.overview.useQuery();

  const stats = [
    {
      label: "Contacts",
      value: data ? formatNumber(data.contacts) : "—",
      icon: Users,
    },
    {
      label: "Campaigns",
      value: data ? formatNumber(data.campaigns) : "—",
      icon: Send,
    },
    {
      label: "Messages sent",
      value: data ? formatNumber(data.messagesSent) : "—",
      icon: MessageSquare,
    },
    {
      label: "Open windows",
      value: data ? formatNumber(data.openWindows) : "—",
      icon: Clock,
    },
    {
      label: "Cost spent",
      value: data ? formatUSD(data.costSpent) : "—",
      icon: DollarSign,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-500">
          Overview of your WhatsApp marketing activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">
                  {s.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <div className="text-2xl font-bold">{s.value}</div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent campaigns</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : data && data.recentCampaigns.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.recentCampaigns.map((c) => (
                <Link
                  key={c.id}
                  href={`/campaigns/${c.id}`}
                  className="flex items-center justify-between py-3 hover:bg-slate-50"
                >
                  <div>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatNumber(c.totalRecipients)} recipients ·{" "}
                      {formatUSD(Number(c.estimatedCost))} est.
                    </p>
                  </div>
                  <Badge className={CAMPAIGN_STATUS_COLOR[c.status]}>
                    {c.status}
                  </Badge>
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              No campaigns yet.{" "}
              <Link href="/campaigns/new" className="text-emerald-600 underline">
                Create your first campaign
              </Link>
              .
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
