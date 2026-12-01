const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cart.controller');
const { couponSchema } = require('../validation/cart.validation');
const { protect } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate'); 

router.post('/coupon', protect, validate(couponSchema), cartController.applyCoupon);
router.delete('/coupon', protect, cartController.removeCoupon);
router.delete('/clear', protect, cartController.clearCart);

module.exports = router;