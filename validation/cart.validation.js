const Joi = require('joi');

exports.couponSchema = {
    body: Joi.object({
        code: Joi.string().required().messages({
            'string.empty': 'Coupon code is required',
            'any.required': 'Coupon code is required'
        })
    })
};