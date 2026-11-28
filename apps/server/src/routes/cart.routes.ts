import { Router } from 'express';
import * as cartCtrl from '../controllers/cart.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { cartAddItemSchema, cartUpdateItemSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);
router.get('/', cartCtrl.getCart);
router.post('/items', validate({ body: cartAddItemSchema }), cartCtrl.addCartItem);
router.patch('/items/:itemId', validate({ body: cartUpdateItemSchema }), cartCtrl.updateCartItem);
router.delete('/items/:itemId', cartCtrl.removeCartItem);
router.delete('/', cartCtrl.clearCart);

export default router;

