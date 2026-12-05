
const Joi = require("joi");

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
        !images.every(
          (id) => typeof id === "string" && id.trim()
        )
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

module.exports = {
  updateProductSchema,
};
