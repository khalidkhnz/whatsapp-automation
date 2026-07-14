"use client";

import Papa from "papaparse";
import { useRef, useState } from "react";
import { Trash2, Upload, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { formatNumber } from "~/lib/format";
import { isWindowOpen, windowMinutesLeft } from "~/lib/window";
import { CONSENT_COLOR } from "../_components/status";
import { api } from "~/trpc/react";

export default function ContactsPage() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const utils = api.useUtils();

  const { data, isLoading } = api.contact.list.useQuery({ search, limit: 100 });

  const create = api.contact.create.useMutation({
    onSuccess: async () => {
      toast.success("Contact saved");
      setOpen(false);
      await utils.contact.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const del = api.contact.delete.useMutation({
    onSuccess: async () => {
      await utils.contact.list.invalidate();
    },
  });
  const importMut = api.contact.import.useMutation({
    onSuccess: async (r) => {
      toast.success(`Imported ${r.imported}, skipped ${r.skipped}`);
      await utils.contact.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // Add-contact form state.
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("US");
  const [consent, setConsent] = useState<"opted_in" | "opted_out" | "unknown">(
    "opted_in",
  );

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const rows = result.data
          .map((row) => {
            const phoneVal =
              row.phone ?? row.Phone ?? row.number ?? row.Number ?? row.mobile;
            return {
              phone: (phoneVal ?? "").toString(),
              name: (row.name ?? row.Name ?? "").toString() || undefined,
              email: (row.email ?? row.Email ?? "").toString() || undefined,
            };
          })
          .filter((r) => r.phone.trim().length > 0);
        if (rows.length === 0) {
          toast.error("No phone column found in CSV");
          return;
        }
        importMut.mutate({ rows, defaultCountry: country });
      },
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Contacts</h1>
          <p className="text-sm text-slate-500">
            {data ? `${formatNumber(data.total)} total` : "Your audience"}
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleImport}
            className="hidden"
          />
          <Button
            variant="outline"
            onClick={() => fileRef.current?.click()}
            disabled={importMut.isPending}
          >
            <Upload className="mr-2 h-4 w-4" />
            Import CSV
          </Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700"
            onClick={() => setOpen(true)}
          >
            <UserPlus className="mr-2 h-4 w-4" />
            Add contact
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add contact</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Phone (with country code)</Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+14155552671"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Name</Label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Default country</Label>
                    <Input
                      value={country}
                      onChange={(e) => setCountry(e.target.value.toUpperCase())}
                      maxLength={2}
                      placeholder="US"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Email (optional)</Label>
                  <Input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Consent</Label>
                  <Select
                    value={consent}
                    onValueChange={(v) => setConsent(v as typeof consent)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="opted_in">Opted in</SelectItem>
                      <SelectItem value="unknown">Unknown</SelectItem>
                      <SelectItem value="opted_out">Opted out</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button
                  onClick={() =>
                    create.mutate({
                      phone,
                      name,
                      email,
                      defaultCountry: country,
                      consentStatus: consent,
                    })
                  }
                  disabled={create.isPending || !phone}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Save
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name, phone or email…"
        className="max-w-sm"
      />

      <div className="rounded-lg border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Consent</TableHead>
              <TableHead>Window</TableHead>
              <TableHead className="w-10"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                  Loading…
                </TableCell>
              </TableRow>
            ) : data && data.items.length > 0 ? (
              data.items.map((c) => {
                const open = isWindowOpen(c.windowExpiresAt);
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      {c.name ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {c.phoneE164}
                    </TableCell>
                    <TableCell>{c.countryCode ?? "—"}</TableCell>
                    <TableCell>
                      <Badge className={CONSENT_COLOR[c.consentStatus]}>
                        {c.consentStatus.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {open ? (
                        <span className="text-xs font-medium text-emerald-600">
                          🟢 {windowMinutesLeft(c.windowExpiresAt)}m left
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          🔴 template-only
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => del.mutate({ id: c.id })}
                      >
                        <Trash2 className="h-4 w-4 text-slate-400" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                  No contacts yet. Add one or import a CSV.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
