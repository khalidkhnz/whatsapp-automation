export const CAMPAIGN_STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 hover:bg-slate-100",
  scheduled: "bg-blue-100 text-blue-700 hover:bg-blue-100",
  sending: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  completed: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
  failed: "bg-red-100 text-red-700 hover:bg-red-100",
  canceled: "bg-slate-100 text-slate-500 hover:bg-slate-100",
};

export const TEMPLATE_STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 hover:bg-slate-100",
  pending: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  approved: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
  rejected: "bg-red-100 text-red-700 hover:bg-red-100",
  paused: "bg-slate-100 text-slate-500 hover:bg-slate-100",
};

export const CONSENT_COLOR: Record<string, string> = {
  opted_in: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
  opted_out: "bg-red-100 text-red-700 hover:bg-red-100",
  unknown: "bg-slate-100 text-slate-600 hover:bg-slate-100",
};
