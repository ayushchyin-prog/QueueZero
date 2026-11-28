import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { emitInventoryEvent, emitMenuAvailabilityEvent } from '../sockets';
import { recordAuditLog } from '../services/audit.service';

export const listInventory = asyncHandler(async (req: Request, res: Response) => {
  const queryCanteen = req.query.canteenId ? String(req.query.canteenId) : undefined;
  const canteenId =
    req.user!.role === 'ADMIN' ? queryCanteen : req.user!.canteenId ?? queryCanteen;

  const items = await prisma.inventoryItem.findMany({
    where: canteenId ? { canteenId } : undefined,
    include: {
      canteen: { select: { id: true, name: true } },
      linkedMenus: { select: { id: true, name: true, isAvailable: true } },
      transactions: {
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { createdBy: { select: { name: true } } },
      },
    },
    orderBy: { name: 'asc' },
  });

  const enriched = items.map((item) => ({
    ...item,
    status: item.currentStock <= 0 ? 'OUT_OF_STOCK' : item.currentStock <= item.minStock ? 'LOW' : 'HEALTHY',
    isLowStock: item.currentStock <= item.minStock,
  }));

  return sendSuccess(res, enriched, 'Inventory fetched');
});

export const adjustInventory = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { type, quantityDelta, reason } = req.body;

  const existing = await prisma.inventoryItem.findUnique({
    where: { id },
    include: { linkedMenus: true },
  });
  if (!existing) throw new AppError('Inventory item not found.', 404, 'NOT_FOUND');

  if (
    (req.user!.role === 'STAFF' || req.user!.role === 'MANAGER') &&
    req.user!.canteenId &&
    existing.canteenId !== req.user!.canteenId
  ) {
    throw new AppError('Cannot modify inventory for another canteen.', 403, 'FORBIDDEN');
  }

  const signedDelta =
    type === 'USAGE' || type === 'WASTE'
      ? -Math.abs(quantityDelta)
      : type === 'RESTOCK'
      ? Math.abs(quantityDelta)
      : quantityDelta;

  const newStock = Math.max(0, Math.round((existing.currentStock + signedDelta) * 100) / 100);

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.update({
      where: { id },
      data: { currentStock: newStock },
      include: { linkedMenus: true, canteen: { select: { id: true, name: true } } },
    });

    await tx.inventoryTransaction.create({
      data: {
        inventoryItemId: id,
        type,
        quantityDelta: signedDelta,
        previousStock: existing.currentStock,
        newStock,
        reason: reason || `${type} update`,
        createdById: req.user!.id,
      },
    });

    // Automatically disable ordering when linked inventory reaches 0
    if (newStock <= 0 && existing.linkedMenus.length > 0) {
      await tx.menuItem.updateMany({
        where: { inventoryItemId: id },
        data: { isAvailable: false },
      });
    } else if (newStock > 0 && existing.currentStock <= 0 && existing.linkedMenus.length > 0) {
      await tx.menuItem.updateMany({
        where: { inventoryItemId: id },
        data: { isAvailable: true },
      });
    }

    return item;
  });

  if (newStock <= 0 || (newStock > 0 && existing.currentStock <= 0)) {
    for (const m of existing.linkedMenus) {
      emitMenuAvailabilityEvent(updated.canteenId, m.id, newStock > 0);
    }
  }

  await recordAuditLog({
    actorId: req.user!.id,
    action: 'INVENTORY_ADJUSTED',
    entity: 'InventoryItem',
    entityId: id,
    oldValue: { currentStock: existing.currentStock },
    newValue: { currentStock: newStock, type, reason },
  });

  emitInventoryEvent(updated.canteenId, updated);

  return sendSuccess(
    res,
    {
      ...updated,
      status: newStock <= 0 ? 'OUT_OF_STOCK' : newStock <= updated.minStock ? 'LOW' : 'HEALTHY',
      isLowStock: newStock <= updated.minStock,
    },
    'Inventory updated'
  );
});
