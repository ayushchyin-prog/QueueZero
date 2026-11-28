import { prisma } from '@smart-canteen/database';
import { logger } from '../config/logger';

export async function recordAuditLog(input: {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  oldValue?: unknown;
  newValue?: unknown;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        oldValue: input.oldValue ? (input.oldValue as object) : undefined,
        newValue: input.newValue ? (input.newValue as object) : undefined,
      },
    });
  } catch (err) {
    logger.error('Failed to record audit log', {
      action: input.action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
