const express = require("express");
const router = express.Router();
const Joi = require("joi");

const { protect } = require("../middleware/auth.middleware");
const { adminOnly } = require("../middleware/role.middleware");
const validate = require("../middleware/validate");
const upload = require("../middleware/upload.middleware");

const {
  searchProducts,
  addReview,
  deleteReview,
  getProductReviews,
  updateProduct,
  deleteProduct,
} = require("../controllers/product.controller");

const {
  reviewSchema,
  searchProductsQuerySchema,
  updateProductSchema,
} = require("../validation/product.validation");
// Update Product
router.put(
  "/update/:id",
  protect,
  adminOnly,
  validate({
    params: Joi.object({
      id: Joi.string().hex().length(24).required(),
    }),
  }),
  upload.array("images", 5),
  validate({
    body: updateProductSchema,
  }),
  updateProduct,
);
// Delete Product
router.delete(
  "/:id",
  protect,
  adminOnly,
  validate({
    params: Joi.object({
      id: Joi.string().hex().length(24).required(),
    }),
  }),
  deleteProduct,
);




// TASK 2: search + reviews routes
router.get('/search', validate(searchProductsQuerySchema), searchProducts);
router.get('/:id/reviews', getProductReviews);
router.post('/:id/reviews', protect, validate(reviewSchema), addReview);
router.delete('/:id/reviews/:rid', protect, deleteReview);


module.exports = router;
