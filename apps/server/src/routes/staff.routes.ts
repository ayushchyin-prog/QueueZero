import { Router } from 'express';
import * as staffCtrl from '../controllers/staff.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createWasteRecordSchema,
  updateOrderStatusSchema,
  verifyPickupSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate, requireRole('STAFF', 'MANAGER', 'ADMIN'));

router.get('/orders', staffCtrl.getStaffOrders);
router.get('/kitchen', staffCtrl.getKitchenDisplayOrders);
router.patch(
  '/orders/:id/status',
  validate({ body: updateOrderStatusSchema }),
  staffCtrl.updateOrderStatus
);
router.post(
  '/orders/verify-pickup',
  validate({ body: verifyPickupSchema }),
  staffCtrl.verifyPickup
);
router.get('/waste', staffCtrl.listWasteRecords);
router.post('/waste', validate({ body: createWasteRecordSchema }), staffCtrl.createWasteRecord);

export default router;
