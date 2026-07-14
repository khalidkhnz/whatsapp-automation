"use client";

import Link from "next/link";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { formatDateTime, formatNumber, formatUSD } from "~/lib/format";
import { CAMPAIGN_STATUS_COLOR } from "../_components/status";
import { api } from "~/trpc/react";

export default function CampaignsPage() {
  const utils = api.useUtils();
  const { data, isLoading } = api.campaign.all.useQuery();

  const cancel = api.campaign.cancel.useMutation({
    onSuccess: async () => {
      toast.success("Campaign canceled");
      await utils.campaign.all.invalidate();
    },
  });
  const del = api.campaign.delete.useMutation({
    onSuccess: async () => utils.campaign.all.invalidate(),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Campaigns</h1>
          <p className="text-sm text-slate-500">
            Bulk sends with cost estimates and scheduling.
          </p>
        </div>
        <Link href="/campaigns/new">
          <Button className="bg-emerald-600 hover:bg-emerald-700">
            <Plus className="mr-2 h-4 w-4" />
            New campaign
          </Button>
        </Link>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Recipients</TableHead>
              <TableHead>Sent</TableHead>
              <TableHead>Est. cost</TableHead>
              <TableHead>Actual</TableHead>
              <TableHead>Scheduled</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-slate-500">
                  Loading…
                </TableCell>
              </TableRow>
            ) : data && data.length > 0 ? (
              data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/campaigns/${c.id}`}
                      className="hover:underline"
                    >
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge className={CAMPAIGN_STATUS_COLOR[c.status]}>
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatNumber(c.totalRecipients)}</TableCell>
                  <TableCell>{formatNumber(c.sentCount)}</TableCell>
                  <TableCell>{formatUSD(Number(c.estimatedCost))}</TableCell>
                  <TableCell>{formatUSD(Number(c.actualCost))}</TableCell>
                  <TableCell className="text-xs text-slate-500">
                    {c.scheduledAt ? formatDateTime(c.scheduledAt) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {(c.status === "scheduled" || c.status === "sending") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => cancel.mutate({ id: c.id })}
                      >
                        Cancel
                      </Button>
                    )}
                    {(c.status === "draft" ||
                      c.status === "completed" ||
                      c.status === "canceled" ||
                      c.status === "failed") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => del.mutate({ id: c.id })}
                      >
                        Delete
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Send className="h-7 w-7 text-slate-300" />
                    <p className="text-sm text-slate-500">No campaigns yet.</p>
                    <Link href="/campaigns/new">
                      <Button
                        size="sm"
                        className="bg-emerald-600 hover:bg-emerald-700"
                      >
                        Create campaign
                      </Button>
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
