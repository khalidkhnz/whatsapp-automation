"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";
import { timeAgo } from "~/lib/format";
import { api } from "~/trpc/react";

export default function InboxPage() {
  const utils = api.useUtils();
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [templateId, setTemplateId] = useState("");

  const conversations = api.inbox.conversations.useQuery();
  const templates = api.template.approved.useQuery();
  const thread = api.inbox.thread.useQuery(
    { contactId: selected! },
    { enabled: !!selected, refetchInterval: 5000 },
  );

  const send = api.inbox.send.useMutation({
    onSuccess: async () => {
      setText("");
      await utils.inbox.thread.invalidate();
      await utils.inbox.conversations.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const windowOpen = thread.data?.windowOpen ?? false;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Inbox</h1>

      <div className="grid h-[70vh] grid-cols-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* Conversation list */}
        <div className="col-span-1 overflow-y-auto border-r border-slate-200">
          {conversations.data && conversations.data.length > 0 ? (
            conversations.data.map((c) => (
              <button
                key={c.contact.id}
                onClick={() => setSelected(c.contact.id)}
                className={cn(
                  "flex w-full flex-col items-start gap-0.5 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50",
                  selected === c.contact.id && "bg-emerald-50",
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="truncate font-medium">
                    {c.contact.name ?? c.contact.phoneE164}
                  </span>
                  <span className="text-xs text-slate-400">
                    {timeAgo(c.lastMessage.createdAt)}
                  </span>
                </div>
                <span className="truncate text-xs text-slate-500">
                  {c.lastMessage.direction === "out" ? "You: " : ""}
                  {c.lastMessage.body ?? c.lastMessage.type}
                </span>
                {c.windowOpen && (
                  <span className="text-[10px] font-medium text-emerald-600">
                    🟢 window open
                  </span>
                )}
              </button>
            ))
          ) : (
            <p className="p-4 text-sm text-slate-500">
              No conversations yet. They appear here after you message a contact
              or receive an inbound reply.
            </p>
          )}
        </div>

        {/* Thread */}
        <div className="col-span-2 flex flex-col">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
              Select a conversation
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="font-medium">
                  {thread.data?.contact.name ??
                    thread.data?.contact.phoneE164}
                </span>
                {windowOpen ? (
                  <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                    🟢 Free window open
                  </Badge>
                ) : (
                  <Badge className="bg-slate-100 text-slate-600 hover:bg-slate-100">
                    🔴 Template-only
                  </Badge>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
                {thread.data?.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "max-w-[75%] rounded-lg px-3 py-2 text-sm",
                      m.direction === "out"
                        ? "self-end bg-emerald-500 text-white"
                        : "self-start bg-slate-100 text-slate-800",
                    )}
                  >
                    {m.body ?? m.type}
                    {m.isAutomated && (
                      <span className="ml-2 text-[10px] opacity-70">auto</span>
                    )}
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 p-3">
                {windowOpen ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!text.trim()) return;
                      send.mutate({
                        contactId: selected,
                        mode: "text",
                        body: text,
                      });
                    }}
                  >
                    <Input
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Type a free-form reply…"
                    />
                    <Button
                      type="submit"
                      disabled={send.isPending}
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                ) : (
                  <div className="flex gap-2">
                    <Select
                      value={templateId}
                      onValueChange={(v) => setTemplateId(v ?? "")}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Send an approved template…" />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.data?.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      disabled={!templateId || send.isPending}
                      onClick={() =>
                        send.mutate({
                          contactId: selected,
                          mode: "template",
                          templateId,
                        })
                      }
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      Send
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
