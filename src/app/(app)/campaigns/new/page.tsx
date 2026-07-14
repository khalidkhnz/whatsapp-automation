"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { formatNumber, formatUSD } from "~/lib/format";
import { api } from "~/trpc/react";

const ALL_CONTACTS = "__all__";

export default function NewCampaignPage() {
  const router = useRouter();
  const utils = api.useUtils();

  const templates = api.template.approved.useQuery();
  const lists = api.list.all.useQuery();

  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState<string>("");
  const [listId, setListId] = useState<string>(ALL_CONTACTS);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"draft" | "now" | "schedule">("now");
  const [scheduledAt, setScheduledAt] = useState("");

  const selectedTemplate = useMemo(
    () => templates.data?.find((t) => t.id === templateId),
    [templates.data, templateId],
  );

  const estimate = api.campaign.estimate.useQuery(
    {
      templateId,
      listId: listId === ALL_CONTACTS ? undefined : listId,
    },
    { enabled: !!templateId },
  );

  const create = api.campaign.create.useMutation({
    onError: (e) => toast.error(e.message),
  });
  const processJobs = api.campaign.processDueJobs.useMutation();

  async function handleSubmit() {
    if (!name || !templateId) {
      toast.error("Give the campaign a name and pick a template");
      return;
    }
    try {
      const campaign = await create.mutateAsync({
        name,
        templateId,
        listId: listId === ALL_CONTACTS ? undefined : listId,
        variableValues: vars,
        mode,
        scheduledAt:
          mode === "schedule" && scheduledAt
            ? new Date(scheduledAt).toISOString()
            : undefined,
      });
      if (mode === "now") {
        const res = await processJobs.mutateAsync();
        toast.success(`Campaign launched — sent ${res.processed} message(s)`);
      } else if (mode === "schedule") {
        toast.success("Campaign scheduled");
      } else {
        toast.success("Draft saved");
      }
      await utils.campaign.all.invalidate();
      router.push(campaign ? `/campaigns/${campaign.id}` : "/campaigns");
    } catch {
      // handled by onError
    }
  }

  const noTemplates = templates.data && templates.data.length === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/campaigns">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">New campaign</h1>
      </div>

      {noTemplates && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-6 text-sm text-amber-800">
            You need an <strong>approved</strong> template to send. Create one on
            the{" "}
            <Link href="/templates" className="underline">
              Templates
            </Link>{" "}
            page and submit it for review.
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Campaign name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Summer sale blast"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Template</Label>
              <Select
                value={templateId}
                onValueChange={(v) => setTemplateId(v ?? "")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select approved template" />
                </SelectTrigger>
                <SelectContent>
                  {templates.data?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Audience</Label>
              <Select value={listId} onValueChange={(v) => setListId(v ?? ALL_CONTACTS)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CONTACTS}>All contacts</SelectItem>
                  {lists.data?.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name} ({l.memberCount})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedTemplate && selectedTemplate.variableCount > 0 && (
            <div className="space-y-2 rounded-md border border-slate-200 p-3">
              <Label className="text-xs text-slate-500">
                Template variables
              </Label>
              {Array.from({ length: selectedTemplate.variableCount }).map(
                (_, i) => {
                  const key = String(i + 1);
                  return (
                    <div key={key} className="flex items-center gap-2">
                      <span className="w-12 font-mono text-xs text-slate-400">
                        {`{{${key}}}`}
                      </span>
                      <Input
                        value={vars[key] ?? ""}
                        onChange={(e) =>
                          setVars((v) => ({ ...v, [key]: e.target.value }))
                        }
                        placeholder={`Value for {{${key}}}`}
                      />
                    </div>
                  );
                },
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-500" />
            Estimated reach &amp; cost
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!templateId ? (
            <p className="text-sm text-slate-500">
              Select a template to preview reach and cost.
            </p>
          ) : estimate.isLoading ? (
            <p className="text-sm text-slate-500">Calculating…</p>
          ) : estimate.data ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 p-4">
                <div>
                  <p className="text-sm text-slate-500">Recipients</p>
                  <p className="text-2xl font-bold">
                    {formatNumber(estimate.data.recipientCount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">
                    Estimated cost ({estimate.data.category})
                  </p>
                  <p className="text-2xl font-bold text-emerald-700">
                    {formatUSD(estimate.data.estimate.total)}
                  </p>
                </div>
              </div>
              {estimate.data.estimate.lines.length > 0 && (
                <div className="space-y-1 text-sm">
                  {estimate.data.estimate.lines.map((line) => (
                    <div
                      key={line.country}
                      className="flex justify-between text-slate-600"
                    >
                      <span>
                        {line.country} · {formatNumber(line.count)} ×{" "}
                        {formatUSD(line.rate)}
                      </span>
                      <span>{formatUSD(line.subtotal)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delivery</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>When to send</Label>
            <Select
              value={mode}
              onValueChange={(v) => setMode(v as typeof mode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="now">Send now</SelectItem>
                <SelectItem value="schedule">Schedule for later</SelectItem>
                <SelectItem value="draft">Save as draft</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mode === "schedule" && (
            <div className="space-y-1.5">
              <Label>Scheduled time</Label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
          )}
          <Button
            onClick={handleSubmit}
            disabled={create.isPending || processJobs.isPending}
            className="w-full bg-emerald-600 hover:bg-emerald-700"
          >
            {mode === "now"
              ? "Launch campaign"
              : mode === "schedule"
                ? "Schedule campaign"
                : "Save draft"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
