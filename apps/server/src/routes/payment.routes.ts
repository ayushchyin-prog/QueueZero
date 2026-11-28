import { Router } from 'express';
import * as payCtrl from '../controllers/payment.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adminVerifyUpiSchema,
  createPaymentSchema,
  submitUpiPaymentSchema,
  verifyPaymentSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);
router.post('/create', validate({ body: createPaymentSchema }), payCtrl.createPaymentOrder);
router.post('/verify', validate({ body: verifyPaymentSchema }), payCtrl.verifyPayment);
router.post('/upi/submit', validate({ body: submitUpiPaymentSchema }), payCtrl.submitUpiPayment);
router.post(
  '/:paymentId/verify-upi',
  requireRole('STAFF', 'MANAGER', 'ADMIN'),
  validate({ body: adminVerifyUpiSchema }),
  payCtrl.adminVerifyUpiPayment
);

export default router;
