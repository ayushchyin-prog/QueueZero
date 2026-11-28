import { Router } from 'express';
import * as engCtrl from '../controllers/engagement.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createReviewSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);
router.get('/notifications', engCtrl.listNotifications);
router.patch('/notifications/:id/read', engCtrl.markNotificationRead);
router.get('/favorites', engCtrl.listFavorites);
router.post('/favorites/:menuItemId', engCtrl.toggleFavorite);
router.post('/reviews', validate({ body: createReviewSchema }), engCtrl.createReview);

export default router;
