const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');
const {
  searchProducts,
  addReview,
  deleteReview,
  getProductReviews,
} = require('../controllers/product.controller');
const {
  reviewSchema,
  searchProductsQuerySchema,
} = require('../validation/product.validation');


// TASK 2: search + reviews routes
router.get('/search', validate(searchProductsQuerySchema), searchProducts);
router.get('/:id/reviews', getProductReviews);
router.post('/:id/reviews', protect, validate(reviewSchema), addReview);
router.delete('/:id/reviews/:rid', protect, deleteReview);

module.exports = router;
