const express = require('express');
const router = express.Router();
const wishlistController = require('../controllers/wishlist.controller');
const { productIdParam } = require('../validation/wishlist.validation');
const { protect } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');

router.get('/my', protect, wishlistController.getMyWishlist);
router.post('/add/:productId', protect, validate(productIdParam), wishlistController.addToWishlist);
router.delete('/remove/:productId', protect, validate(productIdParam), wishlistController.removeFromWishlist);
router.delete('/clear', protect, wishlistController.clearWishlist);

module.exports = router;