
const Joi = require("joi");

// Create product validation
const createProductSchema = Joi.object({
  name: Joi.string().trim().min(3).max(200).required(),

  shortDescription: Joi.string().trim().max(500).required(),

  description: Joi.string().trim().required(),

  price: Joi.number().min(0).required(),

  discountPrice: Joi.number().min(0).empty(""),

  stock: Joi.number().integer().min(0).required(),

  sku: Joi.string().trim().uppercase().empty(""),

  category: Joi.string().trim().lowercase().required(),

  subcategory: Joi.string().trim().lowercase().empty(""),

  brand: Joi.string().trim().empty(""),

  tags: Joi.alternatives()
    .try(
      Joi.string().trim(),
      Joi.array().items(Joi.string().trim())
    )
    .empty(""),

  featured: Joi.boolean(),

  isActive: Joi.boolean().default(true),
});

// Update product validation
const updateProductSchema = Joi.object({
  name: Joi.string().trim().min(3).max(200),

  shortDescription: Joi.string().trim().max(500),

  description: Joi.string().trim(),

  price: Joi.number().min(0),

  discountPrice: Joi.number().min(0),

  stock: Joi.number().integer().min(0),

  sku: Joi.string().trim(),

  category: Joi.string().trim(),

  subcategory: Joi.string().trim(),

  brand: Joi.string().trim(),

  featured: Joi.boolean(),

  isActive: Joi.boolean(),

  tags: Joi.alternatives().try(
    Joi.string(),
    Joi.array().items(Joi.string().trim())
  ),

  deleteImages: Joi.string().custom((value, helpers) => {
    try {
      const images = JSON.parse(value);

      if (
        !Array.isArray(images) ||
        !images.every((id) => typeof id === "string" && id.trim())
      ) {
        return helpers.error("any.invalid");
      }

      return value;
    } catch {
      return helpers.error("any.invalid");
    }
  }),
})
  .min(1)
  .messages({
    "object.min": "Request body cannot be empty",
    "any.invalid": "deleteImages must be a valid JSON array of strings",
  });

// Search validation
const SEARCH_SORT_VALUES = [
  "newest",
  "oldest",
  "price_asc",
  "price_desc",
  "rating",
  "name",
];

// Review validation
const reviewSchema = Joi.object({
  rating: Joi.number().integer().min(1).max(5).required().messages({
    "number.base": "Rating must be a number",
    "number.integer": "Rating must be a whole number",
    "number.min": "Rating must be at least 1",
    "number.max": "Rating must be at most 5",
    "any.required": "Rating is required",
  }),

  comment: Joi.string().trim().max(500).allow("").optional().messages({
    "string.base": "Comment must be a string",
    "string.max": "Comment must not exceed 500 characters",
  }),
});

// Search products query validation
const searchProductsQuerySchema = {
  query: Joi.object({
    q: Joi.string().trim().max(100).empty(""),

    category: Joi.string().trim().lowercase().empty(""),

    subcategory: Joi.string().trim().lowercase().empty(""),

    brand: Joi.string().trim().empty(""),

    tags: Joi.string().trim().empty(""),

    minPrice: Joi.number().min(0).empty(""),

    maxPrice: Joi.number().min(0).empty(""),

    sort: Joi.string()
      .valid(...SEARCH_SORT_VALUES)
      .empty(""),

    page: Joi.number().integer().min(1).default(1).empty(""),

    limit: Joi.number().integer().min(1).max(100).default(10).empty(""),
  }),
};

module.exports = {
  createProductSchema,
  updateProductSchema,
  reviewSchema,
  searchProductsQuerySchema,
};
