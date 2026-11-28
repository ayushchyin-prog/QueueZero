import { Router } from 'express';
import * as orderCtrl from '../controllers/order.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createOrderSchema, verifyPickupSchema } from '../validators/schemas';

const router = Router();

// Public live Now Serving display endpoint (exposes only token codes & counters)
router.get('/now-serving/live', orderCtrl.getNowServing);

router.use(authenticate);
router.post('/', validate({ body: createOrderSchema }), orderCtrl.placeOrder);
router.get('/my-orders', orderCtrl.getMyOrders);
router.get('/gifts/my', orderCtrl.getMyGiftCards);
router.post('/gifts/:cardId/scratch', orderCtrl.scratchGift);
router.get('/:id', orderCtrl.getOrderById);
router.post('/:id/cancel', orderCtrl.cancelOrder);
router.post(
  '/:id/verify-pickup',
  requireRole('STAFF', 'MANAGER', 'ADMIN'),
  validate({ body: verifyPickupSchema }),
  orderCtrl.verifyPickupByOrderRoute
);

export default router;
