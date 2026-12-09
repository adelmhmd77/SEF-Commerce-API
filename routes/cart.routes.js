const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cart.controller');
const {
    addItemSchema,
    updateItemSchema,
    couponSchema
} = require('../validation/cart.validation');
const { protect } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate'); 

router.get('/', protect, cartController.getCart);
router.post('/items', protect, validate(addItemSchema), cartController.addItem);
router.patch('/items', protect, validate(updateItemSchema), cartController.updateItem);
router.delete('/items/:productId', protect, cartController.removeItem);

router.post('/coupon', protect, validate(couponSchema), cartController.applyCoupon);
router.delete('/coupon', protect, cartController.removeCoupon);
router.delete('/clear', protect, cartController.clearCart);

module.exports = router;