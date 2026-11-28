import { Router } from 'express';
import * as authCtrl from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adminLoginSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
} from '../validators/schemas';

const router = Router();

router.post('/register', validate({ body: registerSchema }), authCtrl.register);
router.post('/login', validate({ body: loginSchema }), authCtrl.login);
router.post('/admin-login', validate({ body: adminLoginSchema }), authCtrl.adminLogin);
router.post('/refresh', validate({ body: refreshSchema }), authCtrl.refresh);
router.post('/logout', authCtrl.logout);
router.get('/me', authenticate, authCtrl.me);

export default router;
