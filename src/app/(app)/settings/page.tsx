"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Plug } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/trpc/react";

export default function SettingsPage() {
  const utils = api.useUtils();
  const { data: conn } = api.waba.get.useQuery();

  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const connect = api.waba.connect.useMutation({
    onSuccess: async () => {
      toast.success("WhatsApp connection saved");
      await utils.waba.get.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const disconnect = api.waba.disconnect.useMutation({
    onSuccess: async () => {
      toast.success("Disconnected");
      await utils.waba.get.invalidate();
    },
  });

  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [displayPhone, setDisplayPhone] = useState("");
  const [defaultCountry, setDefaultCountry] = useState("US");
  const [accessToken, setAccessToken] = useState("");
  const [appSecret, setAppSecret] = useState("");

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-slate-500">
          Connect your WhatsApp Business account (Cloud API).
        </p>
      </div>

      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-6 text-sm text-blue-900">
          Sends run in <strong>simulate mode</strong> unless{" "}
          <code className="rounded bg-white px-1">WHATSAPP_SIMULATE</code> is set
          to <code>false</code>. In simulate mode you can run the whole app end
          to end without a live WABA — messages get fake IDs and costs are still
          estimated.
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plug className="h-5 w-5 text-emerald-500" />
            WhatsApp connection
            {conn && (
              <Badge className="ml-2 bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Connected
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            From Meta &gt; WhatsApp &gt; API Setup: your Phone number ID, WABA ID
            and a permanent access token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {conn ? (
            <div className="space-y-3">
              <div className="rounded-md border border-slate-200 p-3 text-sm">
                <p>
                  <span className="text-slate-500">Phone number ID:</span>{" "}
                  <span className="font-mono">{conn.phoneNumberId}</span>
                </p>
                {conn.displayPhone && (
                  <p>
                    <span className="text-slate-500">Display phone:</span>{" "}
                    {conn.displayPhone}
                  </p>
                )}
                <p>
                  <span className="text-slate-500">Default country:</span>{" "}
                  {conn.defaultCountry}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => disconnect.mutate()}
                disabled={disconnect.isPending}
              >
                Disconnect
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Phone number ID</Label>
                  <Input
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>WABA ID</Label>
                  <Input
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Display phone</Label>
                  <Input
                    value={displayPhone}
                    onChange={(e) => setDisplayPhone(e.target.value)}
                    placeholder="+1 555 010 1234"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Default country</Label>
                  <Input
                    value={defaultCountry}
                    onChange={(e) =>
                      setDefaultCountry(e.target.value.toUpperCase())
                    }
                    maxLength={2}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Permanent access token</Label>
                <Input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="EAAG…"
                />
              </div>
              <div className="space-y-1.5">
                <Label>App secret (optional, for webhook signatures)</Label>
                <Input
                  type="password"
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                />
              </div>
              <Button
                onClick={() =>
                  connect.mutate({
                    label: "Default",
                    phoneNumberId,
                    wabaId: wabaId || undefined,
                    displayPhone: displayPhone || undefined,
                    defaultCountry,
                    accessToken,
                    appSecret: appSecret || undefined,
                  })
                }
                disabled={connect.isPending || !phoneNumberId || !accessToken}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Save connection
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {conn && (
        <Card>
          <CardHeader>
            <CardTitle>Webhook setup</CardTitle>
            <CardDescription>
              Configure this in Meta &gt; WhatsApp &gt; Configuration.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <Label className="text-xs text-slate-500">Callback URL</Label>
              <p className="font-mono break-all rounded bg-slate-50 p-2">
                {origin}/api/webhook/whatsapp
              </p>
            </div>
            <div>
              <Label className="text-xs text-slate-500">Verify token</Label>
              <p className="font-mono break-all rounded bg-slate-50 p-2">
                {conn.webhookVerifyToken}
              </p>
            </div>
            <p className="text-xs text-slate-500">
              Subscribe to the <strong>messages</strong> field to receive inbound
              replies and delivery statuses.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
