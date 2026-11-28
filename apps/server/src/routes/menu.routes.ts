import { Router } from 'express';
import * as menuCtrl from '../controllers/menu.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createMenuItemSchema,
  toggleMenuAvailabilitySchema,
  toggleMenuSpecialSchema,
} from '../validators/schemas';

const router = Router();

router.get('/', menuCtrl.listMenuItems);
router.get('/canteens/all', menuCtrl.listCanteens);
router.get('/categories/all', menuCtrl.listCategories);
router.get('/slots/available', menuCtrl.getPickupSlots);
router.get('/:id', menuCtrl.getMenuItemById);

router.post(
  '/',
  authenticate,
  requireRole('MANAGER', 'ADMIN'),
  validate({ body: createMenuItemSchema }),
  menuCtrl.createMenuItem
);
router.patch(
  '/:id/availability',
  authenticate,
  requireRole('STAFF', 'MANAGER', 'ADMIN'),
  validate({ body: toggleMenuAvailabilitySchema }),
  menuCtrl.toggleAvailability
);
router.patch(
  '/:id/special',
  authenticate,
  requireRole('MANAGER', 'ADMIN'),
  validate({ body: toggleMenuSpecialSchema }),
  menuCtrl.toggleTodaysSpecial
);

export default router;
