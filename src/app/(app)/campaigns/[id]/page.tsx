"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { formatDateTime, formatNumber, formatUSD } from "~/lib/format";
import { CAMPAIGN_STATUS_COLOR } from "../../_components/status";
import { api } from "~/trpc/react";

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading } = api.campaign.get.useQuery(
    { id: params.id },
    { refetchInterval: 4000 },
  );

  if (isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (!data?.campaign)
    return <p className="text-sm text-slate-500">Campaign not found.</p>;

  const { campaign, template, recipients } = data;

  const metrics = [
    { label: "Recipients", value: formatNumber(campaign.totalRecipients) },
    { label: "Sent", value: formatNumber(campaign.sentCount) },
    { label: "Delivered", value: formatNumber(campaign.deliveredCount) },
    { label: "Read", value: formatNumber(campaign.readCount) },
    { label: "Failed", value: formatNumber(campaign.failedCount) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/campaigns">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{campaign.name}</h1>
          <p className="text-sm text-slate-500">
            Template: {template?.name ?? "—"} · Created{" "}
            {formatDateTime(campaign.createdAt)}
          </p>
        </div>
        <Badge className={CAMPAIGN_STATUS_COLOR[campaign.status]}>
          {campaign.status}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map((m) => (
          <Card key={m.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">
                {m.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{m.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-500">
              Estimated cost
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {formatUSD(Number(campaign.estimatedCost))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-500">
              Actual cost
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">
            {formatUSD(Number(campaign.actualCost))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recipients</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Cost</TableHead>
                <TableHead>Sent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recipients.length > 0 ? (
                recipients.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-sm">
                      {r.contactId.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.status}</Badge>
                    </TableCell>
                    <TableCell>{formatUSD(Number(r.cost))}</TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {r.sentAt ? formatDateTime(r.sentAt) : "—"}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="py-8 text-center text-slate-500"
                  >
                    No recipients materialized yet (draft campaign).
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
