import { Router } from 'express';
import * as payCtrl from '../controllers/payment.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createPaymentSchema, verifyPaymentSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);
router.post('/create', validate({ body: createPaymentSchema }), payCtrl.createPaymentOrder);
router.post('/verify', validate({ body: verifyPaymentSchema }), payCtrl.verifyPayment);

export default router;
