import crypto from 'crypto';
import QRCode from 'qrcode';
import { env } from '../config/env';

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = String(crypto.randomInt(10000, 99999));
  return `SC-${year}-${suffix}`;
}

export function formatSequentialToken(sequenceNumber: number): string {
  const num = 100 + sequenceNumber;
  return `A${num}`;
}

export function createQrSignature(orderId: string, tokenCode: string): string {
  const nonce = crypto.randomBytes(12).toString('hex');
  return crypto
    .createHmac('sha256', env.QR_SIGNING_SECRET)
    .update(`${orderId}:${tokenCode}:${nonce}`)
    .digest('hex');
}

export interface QrPayload {
  v: 1;
  t: string;
  s: string;
}

export function buildQrPayloadString(tokenCode: string, qrSignature: string): string {
  // Never store sensitive student information inside QR codes.
  const payload: QrPayload = { v: 1, t: tokenCode, s: qrSignature };
  return JSON.stringify(payload);
}

export function parseQrInput(rawInput: string): { tokenCode?: string; qrSignature?: string } {
  const trimmed = rawInput.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<QrPayload>;
      if (parsed.t && parsed.s) {
        return { tokenCode: String(parsed.t).toUpperCase(), qrSignature: String(parsed.s) };
      }
    } catch {
      return {};
    }
  }
  if (/^[A-Z0-9]{3,12}$/i.test(trimmed)) {
    return { tokenCode: trimmed.toUpperCase() };
  }
  if (/^[a-f0-9]{64}$/i.test(trimmed)) {
    return { qrSignature: trimmed };
  }
  return {};
}

export async function generateQrDataUrl(tokenCode: string, qrSignature: string): Promise<string> {
  return QRCode.toDataURL(buildQrPayloadString(tokenCode, qrSignature), {
    width: 240,
    margin: 2,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
}

export function roundCurrency(amount: number): number {
  return Math.round(amount * 100) / 100;
}
