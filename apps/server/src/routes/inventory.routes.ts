import { Router } from 'express';
import * as invCtrl from '../controllers/inventory.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { adjustInventorySchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, requireRole('STAFF', 'MANAGER', 'ADMIN'));
router.get('/', invCtrl.listInventory);
router.patch('/:id', validate({ body: adjustInventorySchema }), invCtrl.adjustInventory);

export default router;
