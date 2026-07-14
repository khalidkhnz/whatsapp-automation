"use client";

import { useState } from "react";
import { FileText, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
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
import { countVariables } from "~/lib/template";
import { TEMPLATE_STATUS_COLOR } from "../_components/status";
import { api } from "~/trpc/react";

type Category = "MARKETING" | "UTILITY" | "AUTHENTICATION";

export default function TemplatesPage() {
  const [open, setOpen] = useState(false);
  const utils = api.useUtils();
  const { data, isLoading } = api.template.all.useQuery();

  const create = api.template.create.useMutation({
    onSuccess: async () => {
      toast.success("Template created (draft)");
      setOpen(false);
      resetForm();
      await utils.template.all.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const submit = api.template.submit.useMutation({
    onSuccess: async () => {
      toast.success("Submitted for review");
      await utils.template.all.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const del = api.template.delete.useMutation({
    onSuccess: async () => utils.template.all.invalidate(),
  });

  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("MARKETING");
  const [language, setLanguage] = useState("en_US");
  const [headerText, setHeaderText] = useState("");
  const [body, setBody] = useState("");
  const [footer, setFooter] = useState("");

  function resetForm() {
    setName("");
    setCategory("MARKETING");
    setLanguage("en_US");
    setHeaderText("");
    setBody("");
    setFooter("");
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Templates</h1>
          <p className="text-sm text-slate-500">
            Message templates. Marketing sends require an approved template.
          </p>
        </div>
        <Button
          className="bg-emerald-600 hover:bg-emerald-700"
          onClick={() => setOpen(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          New template
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>New template</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input
                    value={name}
                    onChange={(e) =>
                      setName(
                        e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
                      )
                    }
                    placeholder="summer_sale"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Language</Label>
                  <Input
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as Category)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MARKETING">Marketing</SelectItem>
                    <SelectItem value="UTILITY">Utility</SelectItem>
                    <SelectItem value="AUTHENTICATION">
                      Authentication
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Header text (optional)</Label>
                <Input
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder="🎉 Big news"
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  Body{" "}
                  <span className="text-xs text-slate-400">
                    (use {"{{1}}"}, {"{{2}}"} for variables ·{" "}
                    {countVariables(body)} found)
                  </span>
                </Label>
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                  placeholder="Hi {{1}}, get 20% off this week only!"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Footer (optional)</Label>
                <Input
                  value={footer}
                  onChange={(e) => setFooter(e.target.value)}
                  placeholder="Reply STOP to opt out"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() =>
                  create.mutate({
                    name,
                    category,
                    language,
                    components: {
                      headerType: headerText ? "text" : "none",
                      headerText: headerText || undefined,
                      body,
                      footer: footer || undefined,
                    },
                  })
                }
                disabled={create.isPending || !name || !body}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Create draft
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : data && data.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((t) => (
            <Card key={t.id}>
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono font-semibold">{t.name}</p>
                    <p className="text-xs text-slate-500">
                      {t.category} · {t.language} · {t.variableCount} vars
                    </p>
                  </div>
                  <Badge className={TEMPLATE_STATUS_COLOR[t.status]}>
                    {t.status}
                  </Badge>
                </div>
                {t.components.headerText && (
                  <p className="text-sm font-semibold">
                    {t.components.headerText}
                  </p>
                )}
                <p className="whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">
                  {t.components.body}
                </p>
                {t.components.footer && (
                  <p className="text-xs text-slate-400">{t.components.footer}</p>
                )}
                <div className="flex gap-2 pt-1">
                  {t.status === "draft" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => submit.mutate({ id: t.id })}
                      disabled={submit.isPending}
                    >
                      <Send className="mr-2 h-3 w-3" />
                      Submit for review
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => del.mutate({ id: t.id })}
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
          <FileText className="h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">No templates yet.</p>
        </div>
      )}
    </div>
  );
}
