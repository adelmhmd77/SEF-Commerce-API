const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");
const { adminOnly } = require("../middleware/role.middleware");

const {
  updateProduct,
  deleteProduct,
} = require("../controllers/product.controller");

const { updateProductSchema } = require("../validation/product.validation");

const Joi = require("joi");
const validate = require("../middleware/validate");

const upload = require("../middleware/upload.middleware");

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
