import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { emitMenuAvailabilityEvent } from '../sockets';
import { recordAuditLog } from '../services/audit.service';

export const listCanteens = asyncHandler(async (_req: Request, res: Response) => {
  const canteens = await prisma.canteen.findMany({
    where: { isActive: true },
    include: { counters: { where: { isActive: true }, orderBy: { code: 'asc' } } },
    orderBy: { name: 'asc' },
  });
  return sendSuccess(res, canteens, 'Canteens fetched');
});

export const listCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  return sendSuccess(res, categories, 'Categories fetched');
});

export const listMenuItems = asyncHandler(async (req: Request, res: Response) => {
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();
  const canteenId = req.query.canteenId ? String(req.query.canteenId) : undefined;
  const vegOnly = req.query.veg === 'true';
  const availableOnly = req.query.available === 'true';

  const items = await prisma.menuItem.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      ...(vegOnly ? { isVeg: true } : {}),
      ...(availableOnly ? { isAvailable: true } : {}),
      ...(category === 'todays-special'
        ? {
            OR: [
              { category: { slug: 'todays-special' } },
              { tags: { has: "Today's Special" } },
            ],
          }
        : category
          ? { category: { slug: category } }
          : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { tags: { has: search } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      canteen: { select: { id: true, name: true, code: true } },
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
  });

  return sendSuccess(res, items, 'Menu items fetched');
});

export const getMenuItemById = asyncHandler(async (req: Request, res: Response) => {
  const item = await prisma.menuItem.findUnique({
    where: { id: String(req.params.id) },
    include: { category: true, canteen: true },
  });
  if (!item) throw new AppError('Menu item not found.', 404, 'NOT_FOUND');
  return sendSuccess(res, item, 'Menu item fetched');
});

export const getPickupSlots = asyncHandler(async (req: Request, res: Response) => {
  const canteenId = req.query.canteenId ? String(req.query.canteenId) : undefined;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const slots = await prisma.pickupSlot.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      isActive: true,
      slotDate: { gte: today, lt: tomorrow },
    },
    orderBy: { startTime: 'asc' },
  });

  const now = new Date();
  const formatted = slots
    .filter((slot) => {
      const [hours, minutes] = slot.startTime.split(':').map(Number);
      const startsAt = new Date(slot.slotDate);
      startsAt.setHours(hours, minutes, 0, 0);
      return startsAt > now;
    })
    .map((s) => ({
      ...s,
      availableCount: Math.max(0, s.maxCapacity - s.bookedCount),
      isFull: s.bookedCount >= s.maxCapacity,
    }));

  return sendSuccess(res, formatted, 'Pickup slots fetched');
});

export const toggleAvailability = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const existing = await prisma.menuItem.findUnique({ where: { id } });
  if (!existing) throw new AppError('Menu item not found.', 404, 'NOT_FOUND');

  if (
    (req.user!.role === 'STAFF' || req.user!.role === 'MANAGER') &&
    req.user!.canteenId &&
    existing.canteenId !== req.user!.canteenId
  ) {
    throw new AppError('Cannot modify menu for another canteen.', 403, 'FORBIDDEN');
  }

  const updated = await prisma.menuItem.update({
    where: { id },
    data: { isAvailable: req.body.isAvailable },
    include: { category: true },
  });

  emitMenuAvailabilityEvent(updated.canteenId, updated.id, updated.isAvailable);
  await recordAuditLog({
    actorId: req.user!.id,
    action: 'MENU_AVAILABILITY_UPDATED',
    entity: 'MenuItem',
    entityId: updated.id,
    oldValue: { isAvailable: existing.isAvailable },
    newValue: { isAvailable: updated.isAvailable, name: updated.name },
  });

  return sendSuccess(res, updated, `${updated.name} marked ${updated.isAvailable ? 'Available' : 'Out of Stock'}`);
});

export const createMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const { canteenId, categoryId, name, description, price, prepTimeMins, isVeg, imageUrl } = req.body;
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
  const created = await prisma.menuItem.create({
    data: {
      canteenId,
      categoryId,
      name,
      slug,
      description,
      price,
      prepTimeMins,
      isVeg,
      imageUrl: imageUrl ?? null,
    },
    include: { category: true },
  });
  return sendSuccess(res, created, 'Menu item created', 201);
});

export const toggleTodaysSpecial = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { isSpecial } = req.body as { isSpecial: boolean };

  const existing = await prisma.menuItem.findUnique({
    where: { id },
    include: { category: true },
  });
  if (!existing) throw new AppError('Menu item not found.', 404, 'NOT_FOUND');

  const tagLabel = "Today's Special";
  const nextTags = isSpecial
    ? Array.from(new Set([...existing.tags, tagLabel]))
    : existing.tags.filter((t) => t !== tagLabel);

  const updated = await prisma.menuItem.update({
    where: { id },
    data: { tags: nextTags },
    include: { category: true },
  });

  emitMenuAvailabilityEvent(updated.canteenId, updated.id, updated.isAvailable);
  await recordAuditLog({
    actorId: req.user!.id,
    action: 'MENU_SPECIAL_UPDATED',
    entity: 'MenuItem',
    entityId: updated.id,
    oldValue: { tags: existing.tags },
    newValue: { tags: updated.tags, isSpecial },
  });

  return sendSuccess(
    res,
    updated,
    `${updated.name} ${isSpecial ? "added to Today's Special" : "removed from Today's Special"}`
  );
});
