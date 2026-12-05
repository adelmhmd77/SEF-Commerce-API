const Joi = require('joi');


//TASK 2: search query + review validation
const SEARCH_SORT_VALUES = [
  'newest',
  'oldest',
  'price_asc',
  'price_desc',
  'rating',
  'name',
];

// rating 1-5 (required), comment up to 500 characters (optional).
const reviewSchema = Joi.object({
  rating: Joi.number().integer().min(1).max(5).required().messages({
    'number.base': 'Rating must be a number',
    'number.integer': 'Rating must be a whole number',
    'number.min': 'Rating must be at least 1',
    'number.max': 'Rating must be at most 5',
    'any.required': 'Rating is required',
  }),
  comment: Joi.string().trim().max(500).allow('').optional().messages({
    'string.base': 'Comment must be a string',
    'string.max': 'Comment must not exceed 500 characters',
  }),
});

const searchProductsQuerySchema = {
  query: Joi.object({
    q: Joi.string().trim().max(100).empty(''),
    category: Joi.string().trim().lowercase().empty(''), 
    subcategory: Joi.string().trim().lowercase().empty(''), 
    brand: Joi.string().trim().empty(''),
    tags: Joi.string().trim().empty(''), 
    minPrice: Joi.number().min(0).empty(''),
    maxPrice: Joi.number().min(0).empty(''),
    sort: Joi.string()
      .valid(...SEARCH_SORT_VALUES)
      .empty(''),
    page: Joi.number().integer().min(1).default(1).empty(''),
    limit: Joi.number().integer().min(1).max(100).default(10).empty(''),
  }),
};


module.exports = {
  reviewSchema,
  searchProductsQuerySchema,
};
