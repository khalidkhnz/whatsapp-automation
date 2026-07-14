"use client";

import { useState } from "react";
import { Bot, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/trpc/react";

type Trigger = "welcome" | "keyword" | "away" | "default";

export default function AutomationsPage() {
  const utils = api.useUtils();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = api.autoReply.all.useQuery();
  const templates = api.template.approved.useQuery();

  const create = api.autoReply.create.useMutation({
    onSuccess: async () => {
      toast.success("Rule created");
      setOpen(false);
      reset();
      await utils.autoReply.all.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const toggle = api.autoReply.toggle.useMutation({
    onSuccess: async () => utils.autoReply.all.invalidate(),
  });
  const del = api.autoReply.delete.useMutation({
    onSuccess: async () => utils.autoReply.all.invalidate(),
  });

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<Trigger>("keyword");
  const [matchValue, setMatchValue] = useState("");
  const [responseType, setResponseType] = useState<"text" | "template">("text");
  const [responseText, setResponseText] = useState("");
  const [responseTemplateId, setResponseTemplateId] = useState("");
  const [requiresWindow, setRequiresWindow] = useState(true);

  function reset() {
    setName("");
    setTrigger("keyword");
    setMatchValue("");
    setResponseType("text");
    setResponseText("");
    setResponseTemplateId("");
    setRequiresWindow(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Automations</h1>
          <p className="text-sm text-slate-500">
            Auto-reply rules. Keyword rules match incoming text; a default rule
            catches everything else.
          </p>
        </div>
        <Button
          className="bg-emerald-600 hover:bg-emerald-700"
          onClick={() => setOpen(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          New rule
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New auto-reply rule</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Trigger</Label>
                  <Select
                    value={trigger}
                    onValueChange={(v) => setTrigger(v as Trigger)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="keyword">Keyword</SelectItem>
                      <SelectItem value="default">Default (catch-all)</SelectItem>
                      <SelectItem value="welcome">Welcome</SelectItem>
                      <SelectItem value="away">Away</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Response type</Label>
                  <Select
                    value={responseType}
                    onValueChange={(v) =>
                      setResponseType(v as "text" | "template")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Text</SelectItem>
                      <SelectItem value="template">Template</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {trigger === "keyword" && (
                <div className="space-y-1.5">
                  <Label>Keywords (comma-separated)</Label>
                  <Input
                    value={matchValue}
                    onChange={(e) => setMatchValue(e.target.value)}
                    placeholder="price, pricing, cost"
                  />
                </div>
              )}
              {responseType === "text" ? (
                <div className="space-y-1.5">
                  <Label>Response text</Label>
                  <Textarea
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    rows={3}
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Response template</Label>
                  <Select
                    value={responseTemplateId}
                    onValueChange={(v) => setResponseTemplateId(v ?? "")}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Approved template" />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.data?.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={requiresWindow}
                  onCheckedChange={(v) => setRequiresWindow(!!v)}
                />
                Only fire inside the free 24h window (free-form messages)
              </label>
            </div>
            <DialogFooter>
              <Button
                onClick={() =>
                  create.mutate({
                    name,
                    trigger,
                    matchValue: matchValue || undefined,
                    responseType,
                    responseText: responseText || undefined,
                    responseTemplateId: responseTemplateId || undefined,
                    requiresWindow,
                    isActive: true,
                    priority: 0,
                  })
                }
                disabled={create.isPending || !name}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Create rule
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : data && data.length > 0 ? (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex items-center justify-between py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.name}</span>
                    <Badge variant="outline">{r.trigger}</Badge>
                    {r.requiresWindow && (
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                        window-only
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {r.trigger === "keyword" && r.matchValue
                      ? `Matches: ${r.matchValue} → `
                      : ""}
                    {r.responseType === "text"
                      ? r.responseText
                      : "sends a template"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={r.isActive ? "default" : "outline"}
                    className={r.isActive ? "bg-emerald-600" : ""}
                    onClick={() =>
                      toggle.mutate({ id: r.id, isActive: !r.isActive })
                    }
                  >
                    {r.isActive ? "Active" : "Paused"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => del.mutate({ id: r.id })}
                  >
                    <Trash2 className="h-4 w-4 text-slate-400" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 py-16 text-center">
          <Bot className="h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">No auto-reply rules yet.</p>
        </div>
      )}
    </div>
  );
}
