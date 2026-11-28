import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authCtrl from '../controllers/auth.controller';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adminLoginSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
} from '../validators/schemas';

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 10000 : 20,
  skip: () => env.NODE_ENV !== 'production',
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/register', validate({ body: registerSchema }), authCtrl.register);
router.post('/login', loginLimiter, validate({ body: loginSchema }), authCtrl.login);
router.post('/admin-login', loginLimiter, validate({ body: adminLoginSchema }), authCtrl.adminLogin);
router.post('/refresh', validate({ body: refreshSchema }), authCtrl.refresh);
router.post('/logout', authCtrl.logout);
router.get('/me', authenticate, authCtrl.me);

export default router;
