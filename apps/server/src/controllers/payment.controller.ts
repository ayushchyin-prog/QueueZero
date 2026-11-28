import { Request, Response } from 'express';
import { PaymentStatus, prisma } from '@smart-canteen/database';
import { getPaymentGateway } from '../services/payment.service';
import { createAndSendNotification } from '../services/notification.service';
import { emitOrderStatusEvent } from '../sockets';
import { broadcastNowServing } from '../services/order.service';
import { recordAuditLog } from '../services/audit.service';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const createPaymentOrder = asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.body;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true },
  });

  if (!order || order.userId !== req.user!.id) {
    throw new AppError('Order not found.', 404, 'NOT_FOUND');
  }
  if (order.status === 'CANCELLED') {
    throw new AppError('Cannot pay for a cancelled order.', 400, 'ORDER_CANCELLED');
  }
  if (!order.payment) {
    throw new AppError('Payment record missing.', 500, 'PAYMENT_MISSING');
  }
  if (order.payment.status === 'SUCCESS') {
    return sendSuccess(res, { alreadyPaid: true, payment: order.payment }, 'Already paid');
  }

  const gateway = getPaymentGateway();
  const gatewayOrder = await gateway.createOrder(order.totalAmount, 'INR', order.orderNumber);

  await prisma.payment.update({
    where: { id: order.payment.id },
    data: {
      provider: gatewayOrder.provider,
      providerOrderId: gatewayOrder.providerOrderId,
    },
  });

  return sendSuccess(res, gatewayOrder, 'Payment initialized');
});

export const verifyPayment = asyncHandler(async (req: Request, res: Response) => {
  const { orderId, providerOrderId, providerPaymentId, providerSignature, simulateFailure } =
    req.body;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true, token: true, counter: true, canteen: true },
  });

  if (!order || order.userId !== req.user!.id) {
    throw new AppError('Order not found.', 404, 'NOT_FOUND');
  }
  if (!order.payment) {
    throw new AppError('Payment record missing.', 404, 'NOT_FOUND');
  }
  if (order.payment.status === 'SUCCESS') {
    return sendSuccess(res, order, 'Payment already verified');
  }

  if (simulateFailure) {
    await prisma.payment.update({
      where: { id: order.payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureReason: 'Simulated payment failure by user',
      },
    });
    throw new AppError('Payment failed. Please retry payment.', 402, 'PAYMENT_FAILED');
  }

  if (order.payment.providerOrderId && order.payment.providerOrderId !== providerOrderId) {
    throw new AppError('Payment order ID mismatch.', 400, 'PAYMENT_MISMATCH');
  }

  const gateway = getPaymentGateway();
  if (!gateway.verifySignature({ providerOrderId, providerPaymentId, providerSignature })) {
    await prisma.payment.update({
      where: { id: order.payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureReason: 'Signature verification failed',
      },
    });
    throw new AppError('Payment signature verification failed.', 400, 'INVALID_SIGNATURE');
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: order.payment!.id },
      data: {
        status: PaymentStatus.SUCCESS,
        providerOrderId,
        providerPaymentId,
        providerSignature,
        paidAt: now,
      },
    });

    if (order.status === 'PLACED') {
      return tx.order.update({
        where: { id: order.id },
        data: {
          status: 'RECEIVED',
          receivedAt: now,
          statusHistory: {
            create: {
              fromStatus: 'PLACED',
              toStatus: 'RECEIVED',
              changedById: req.user!.id,
              note: 'Payment verified — order sent to kitchen queue',
            },
          },
        },
        include: {
          items: true,
          payment: true,
          token: true,
          pickupSlot: true,
          counter: true,
          canteen: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        items: true,
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
  });

  await recordAuditLog({
    actorId: req.user!.id,
    action: 'PAYMENT_VERIFIED',
    entity: 'Payment',
    entityId: order.payment.id,
    newValue: { orderId: order.id, amount: order.totalAmount },
  });

  emitOrderStatusEvent({
    orderId: updated.id,
    orderNumber: updated.orderNumber,
    canteenId: updated.canteenId,
    userId: updated.userId,
    status: updated.status,
    tokenCode: updated.token?.tokenCode,
    counterName: updated.counter?.name,
    estimatedReadyAt: updated.estimatedReadyAt?.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });

  await broadcastNowServing(updated.canteenId);

  await createAndSendNotification({
    userId: updated.userId,
    type: 'PAYMENT_SUCCESS',
    title: `Order received successfully! Token ${updated.token?.tokenCode ?? ''}`,
    message: `Payment of ₹${updated.totalAmount} confirmed. Track live preparation status anytime.`,
    data: { orderId: updated.id, tokenCode: updated.token?.tokenCode },
  });

  return sendSuccess(res, updated, 'Payment verified & token activated');
});

export const submitUpiPayment = asyncHandler(async (req: Request, res: Response) => {
  const { orderId, utrNumber } = req.body as { orderId: string; utrNumber?: string };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true, token: true, counter: true, canteen: true },
  });

  if (!order || order.userId !== req.user!.id) {
    throw new AppError('Order not found.', 404, 'NOT_FOUND');
  }
  if (order.status === 'CANCELLED') {
    throw new AppError('Cannot submit payment for a cancelled order.', 400, 'ORDER_CANCELLED');
  }
  if (!order.payment) {
    throw new AppError('Payment record missing.', 404, 'NOT_FOUND');
  }
  if (order.payment.method !== 'UPI') {
    throw new AppError('This order does not use UPI payment.', 400, 'INVALID_PAYMENT_METHOD');
  }
  if (order.payment.status === 'SUCCESS') {
    return sendSuccess(res, order, 'Payment is already verified');
  }

  const now = new Date();
  const cleanUtr = utrNumber?.trim() || null;

  await prisma.payment.update({
    where: { id: order.payment.id },
    data: {
      status: PaymentStatus.PENDING_VERIFICATION,
      provider: 'upi_phonepe',
      utrNumber: cleanUtr,
      providerPaymentId: cleanUtr,
      upiSubmittedAt: now,
      failureReason: null,
    },
  });

  await recordAuditLog({
    actorId: req.user!.id,
    action: 'UPI_PAYMENT_SUBMITTED',
    entity: 'Payment',
    entityId: order.payment.id,
    newValue: { orderId: order.id, utrNumber: cleanUtr, status: 'PENDING_VERIFICATION' },
  });

  const refreshed = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: {
      items: true,
      payment: true,
      token: true,
      pickupSlot: true,
      counter: true,
      canteen: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  return sendSuccess(
    res,
    refreshed,
    'UPI payment submitted and marked as Pending Verification until confirmed by admin.'
  );
});

export const adminVerifyUpiPayment = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = String(req.params.paymentId);
  const { approved, note } = req.body as { approved: boolean; note?: string };

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      order: { include: { token: true, counter: true, canteen: true } },
    },
  });

  if (!payment || !payment.order) {
    throw new AppError('Payment record not found.', 404, 'NOT_FOUND');
  }
  if (payment.method !== 'UPI') {
    throw new AppError('Only UPI payments can be manually verified here.', 400, 'INVALID_PAYMENT_METHOD');
  }
  if (payment.status === 'SUCCESS') {
    return sendSuccess(res, payment.order, 'UPI payment already verified');
  }

  const now = new Date();

  if (!approved) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureReason: note?.trim() || 'UPI payment rejected by admin',
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'UPI_PAYMENT_REJECTED',
      entity: 'Payment',
      entityId: payment.id,
      newValue: { orderId: payment.orderId, note: note?.trim() || null },
    });

    await createAndSendNotification({
      userId: payment.order.userId,
      type: 'ORDER_PLACED',
      title: `UPI Verification Failed for ${payment.order.orderNumber}`,
      message: note?.trim() || 'Your UPI payment could not be verified. Please retry or pay at counter.',
      data: { orderId: payment.orderId },
    });

    return sendSuccess(res, { approved: false, orderId: payment.orderId }, 'UPI payment marked as failed');
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.SUCCESS,
        paidAt: now,
        failureReason: null,
      },
    });

    if (payment.order.status === 'PLACED') {
      return tx.order.update({
        where: { id: payment.orderId },
        data: {
          status: 'RECEIVED',
          receivedAt: now,
          statusHistory: {
            create: {
              fromStatus: 'PLACED',
              toStatus: 'RECEIVED',
              changedById: req.user!.id,
              note: note?.trim() || 'UPI payment verified by admin — sent to kitchen queue',
            },
          },
        },
        include: {
          items: true,
          payment: true,
          token: true,
          pickupSlot: true,
          counter: true,
          canteen: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { id: payment.orderId },
      include: {
        items: true,
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
  });

  await recordAuditLog({
    actorId: req.user!.id,
    action: 'UPI_PAYMENT_VERIFIED',
    entity: 'Payment',
    entityId: payment.id,
    newValue: { orderId: updated.id, amount: updated.totalAmount, utrNumber: payment.utrNumber },
  });

  emitOrderStatusEvent({
    orderId: updated.id,
    orderNumber: updated.orderNumber,
    canteenId: updated.canteenId,
    userId: updated.userId,
    status: updated.status,
    tokenCode: updated.token?.tokenCode,
    counterName: updated.counter?.name,
    estimatedReadyAt: updated.estimatedReadyAt?.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });

  await broadcastNowServing(updated.canteenId);

  await createAndSendNotification({
    userId: updated.userId,
    type: 'PAYMENT_SUCCESS',
    title: `UPI Verified! Token ${updated.token?.tokenCode ?? ''} Active`,
    message: `Your UPI payment of ₹${updated.totalAmount} has been verified. Order sent to kitchen.`,
    data: { orderId: updated.id, tokenCode: updated.token?.tokenCode },
  });

  return sendSuccess(res, updated, 'UPI payment verified & token activated');
});
