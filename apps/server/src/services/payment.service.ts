import crypto from 'crypto';
import { env } from '../config/env';

export interface GatewayOrderResult {
  provider: string;
  providerOrderId: string;
  amount: number;
  currency: string;
  keyId?: string;
  isSimulation: boolean;
  demoPaymentCredentials?: {
    providerPaymentId: string;
    providerSignature: string;
  };
}

export interface PaymentGatewayAdapter {
  readonly providerName: string;
  createOrder(amount: number, currency: string, receipt: string): Promise<GatewayOrderResult>;
  verifySignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }): boolean;
}

class MockPaymentGateway implements PaymentGatewayAdapter {
  readonly providerName = 'mock';
  private readonly secret: string;

  constructor(secret: string) {
    this.secret = secret;
  }

  private sign(providerOrderId: string, providerPaymentId: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest('hex');
  }

  async createOrder(
    amount: number,
    currency: string,
    receipt: string
  ): Promise<GatewayOrderResult> {
    const providerOrderId = `order_sim_${receipt}_${crypto.randomBytes(3).toString('hex')}`;
    const providerPaymentId = `pay_sim_${crypto.randomBytes(5).toString('hex')}`;
    return {
      provider: this.providerName,
      providerOrderId,
      amount,
      currency,
      isSimulation: true,
      demoPaymentCredentials: {
        providerPaymentId,
        providerSignature: this.sign(providerOrderId, providerPaymentId),
      },
    };
  }

  verifySignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }): boolean {
    const expected = this.sign(input.providerOrderId, input.providerPaymentId);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(input.providerSignature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

class RazorpayPaymentGateway implements PaymentGatewayAdapter {
  readonly providerName = 'razorpay';
  private readonly keyId: string;
  private readonly keySecret: string;

  constructor(keyId: string, keySecret: string) {
    this.keyId = keyId;
    this.keySecret = keySecret;
  }

  private sign(providerOrderId: string, providerPaymentId: string): string {
    return crypto
      .createHmac('sha256', this.keySecret)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest('hex');
  }

  async createOrder(
    amount: number,
    currency: string,
    receipt: string
  ): Promise<GatewayOrderResult> {
    const providerOrderId = `order_rzp_${receipt}_${crypto.randomBytes(3).toString('hex')}`;
    return {
      provider: this.providerName,
      providerOrderId,
      amount,
      currency,
      keyId: this.keyId,
      isSimulation: false,
    };
  }

  verifySignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }): boolean {
    const expected = this.sign(input.providerOrderId, input.providerPaymentId);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(input.providerSignature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export function getPaymentGateway(): PaymentGatewayAdapter {
  if (env.PAYMENT_PROVIDER === 'razorpay' && env.PAYMENT_KEY && env.PAYMENT_SECRET) {
    return new RazorpayPaymentGateway(env.PAYMENT_KEY, env.PAYMENT_SECRET);
  }
  return new MockPaymentGateway(env.PAYMENT_SECRET || env.QR_SIGNING_SECRET);
}
