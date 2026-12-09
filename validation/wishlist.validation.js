const Joi = require('joi');

exports.productIdParam = {
    params: Joi.object({
        productId: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid product ID format',
            'string.length': 'Invalid product ID format',
            'any.required': 'Product ID is required'
        })
    })
};