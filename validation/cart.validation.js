const Joi = require('joi');

const productId = Joi.string().hex().length(24).required();

exports.addItemSchema = {
    body: Joi.object({
        productId,
        quantity: Joi.number().integer().min(1).default(1)
    })
};

exports.updateItemSchema = {
    body: Joi.object({
        productId,
        quantity: Joi.number().integer().min(1).required()
    })
};

exports.couponSchema = {
    body: Joi.object({
        code: Joi.string().required().messages({
            'string.empty': 'Coupon code is required',
            'any.required': 'Coupon code is required'
        })
    })
};