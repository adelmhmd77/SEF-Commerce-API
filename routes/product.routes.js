
const express = require("express");
const router = express.Router();
const Joi = require("joi");

const { protect } = require("../middleware/auth.middleware");
const { adminOnly } = require("../middleware/role.middleware");
const validate = require("../middleware/validate");
const upload = require("../middleware/upload.middleware");

const {
  createProduct,
  updateProduct,
  deleteProduct,
  searchProducts,
  getProductById,
  addReview,
  deleteReview,
  getProductReviews,
} = require("../controllers/product.controller");

const {
  createProductSchema,
  updateProductSchema,
  reviewSchema,
  searchProductsQuerySchema,
} = require("../validation/product.validation");

// Validate MongoDB product ID
const productIdParams = Joi.object({
  id: Joi.string().hex().length(24).required(),
});

// Validate product ID and review ID
const reviewIdParams = productIdParams.keys({
  rid: Joi.string().hex().length(24).required(),
});

// Search and filter products
// Keep /search before /:id
router.get(
  "/search",
  validate(searchProductsQuerySchema),
  searchProducts
);

// Get all active products
router.get(
  "/",
  validate(searchProductsQuerySchema),
  searchProducts
);

// Create product (Admin only)
router.post(
  "/",
  protect,
  adminOnly,
  upload.array("images", 5),
  validate(createProductSchema),
  createProduct
);

// Get product by ID
router.get(
  "/:id",
  validate({ params: productIdParams }),
  getProductById
);

// Get product reviews
router.get(
  "/:id/reviews",
  validate({ params: productIdParams }),
  getProductReviews
);

// Add review
router.post(
  "/:id/reviews",
  protect,
  validate({ params: productIdParams }),
  validate(reviewSchema),
  addReview
);

// Delete review
router.delete(
  "/:id/reviews/:rid",
  protect,
  validate({ params: reviewIdParams }),
  deleteReview
);

// Update product (Admin only)
router.put(
  "/update/:id",
  protect,
  adminOnly,
  validate({
    params: productIdParams,
  }),
  upload.array("images", 5),
  validate({
    body: updateProductSchema,
  }),
  updateProduct
);

// Delete product (Admin only)
router.delete(
  "/:id",
  protect,
  adminOnly,
  validate({
    params: productIdParams,
  }),
  deleteProduct
);

module.exports = router;
