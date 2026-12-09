const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");
const { adminOnly } = require("../middleware/role.middleware");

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

const Joi = require("joi");
const validate = require("../middleware/validate");

const upload = require("../middleware/upload.middleware");

// Task 2: /search goes above /:id.
router.get("/search", validate(searchProductsQuerySchema), searchProducts);
router.get("/", validate(searchProductsQuerySchema), searchProducts);
router.post(
  "/",
  protect,
  adminOnly,
  upload.array("images", 5),
  validate(createProductSchema),
  createProduct,
);

const productIdParams = Joi.object({
  id: Joi.string().hex().length(24).required(),
});
const reviewIdParams = productIdParams.keys({
  rid: Joi.string().hex().length(24).required(),
});

router.get(
  "/:id",
  validate({ params: productIdParams }),
  getProductById,
);
router.get(
  "/:id/reviews",
  validate({ params: productIdParams }),
  getProductReviews,
);
router.post(
  "/:id/reviews",
  protect,
  validate({ params: productIdParams }),
  validate(reviewSchema),
  addReview,
);
router.delete(
  "/:id/reviews/:rid",
  protect,
  validate({ params: reviewIdParams }),
  deleteReview,
);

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

module.exports = router;
