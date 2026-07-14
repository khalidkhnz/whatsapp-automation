import { nanoid } from "nanoid";

import { env } from "~/env";

/**
 * Thin WhatsApp Cloud API provider. Behind a small interface so an alternative
 * transport could be added later without touching call sites.
 */

export interface SendResult {
  waMessageId: string;
  simulated: boolean;
}

export interface OutboundTemplate {
  to: string; // E.164, with or without leading "+"
  templateName: string;
  language: string;
  /** Values for {{1}}..{{n}} in the template body, in order. */
  bodyParams?: string[];
  /** Text value for a {{1}} in a text header, if any. */
  headerParam?: string;
}

export interface OutboundText {
  to: string;
  body: string;
}

/** Global simulate flag (per-send override still possible). */
export function isSimulateEnabled(): boolean {
  return env.WHATSAPP_SIMULATE === "true";
}

function graphUrl(phoneNumberId: string): string {
  return `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}/messages`;
}

function toDigits(to: string): string {
  return to.replace(/[^\d]/g, "");
}

interface GraphSendResponse {
  messages?: { id: string }[];
  error?: { message?: string; code?: number };
}

export class WhatsAppClient {
  private readonly phoneNumberId: string;
  private readonly accessToken: string;
  private readonly simulate: boolean;

  constructor(cfg: {
    phoneNumberId: string;
    accessToken: string;
    simulate?: boolean;
  }) {
    this.phoneNumberId = cfg.phoneNumberId;
    this.accessToken = cfg.accessToken;
    this.simulate = cfg.simulate ?? isSimulateEnabled();
  }

  private async post(body: unknown): Promise<SendResult> {
    if (this.simulate) {
      return { waMessageId: `wamid.SIM.${nanoid(20)}`, simulated: true };
    }
    const res = await fetch(graphUrl(this.phoneNumberId), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as GraphSendResponse;
    if (!res.ok || json.error) {
      throw new Error(
        json.error?.message ?? `WhatsApp send failed (HTTP ${res.status})`,
      );
    }
    const id = json.messages?.[0]?.id;
    if (!id) throw new Error("WhatsApp send returned no message id");
    return { waMessageId: id, simulated: false };
  }

  async sendTemplate(msg: OutboundTemplate): Promise<SendResult> {
    const components: unknown[] = [];
    if (msg.headerParam) {
      components.push({
        type: "header",
        parameters: [{ type: "text", text: msg.headerParam }],
      });
    }
    if (msg.bodyParams && msg.bodyParams.length > 0) {
      components.push({
        type: "body",
        parameters: msg.bodyParams.map((text) => ({ type: "text", text })),
      });
    }
    return this.post({
      messaging_product: "whatsapp",
      to: toDigits(msg.to),
      type: "template",
      template: {
        name: msg.templateName,
        language: { code: msg.language },
        ...(components.length ? { components } : {}),
      },
    });
  }

  async sendText(msg: OutboundText): Promise<SendResult> {
    return this.post({
      messaging_product: "whatsapp",
      to: toDigits(msg.to),
      type: "text",
      text: { preview_url: false, body: msg.body },
    });
  }
}
