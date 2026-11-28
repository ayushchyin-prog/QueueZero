import { Router } from 'express';
import * as analyticsCtrl from '../controllers/analytics.controller';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.use(authenticate, requireRole('STAFF', 'MANAGER', 'ADMIN'));
router.get('/sales', analyticsCtrl.getSalesAnalytics);
router.get('/peak-hours', analyticsCtrl.getPeakHours);
router.get('/forecast', analyticsCtrl.getForecast);
router.get('/audit-logs', requireRole('MANAGER', 'ADMIN'), analyticsCtrl.getAuditLogs);
router.get('/admin-overview', requireRole('MANAGER', 'ADMIN'), analyticsCtrl.getAdminOverview);

export default router;
