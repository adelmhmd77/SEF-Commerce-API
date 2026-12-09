const joi = require('joi')

const updateProfileSchema = joi.object({
    username: joi.string().min(3).max(30),
    phone: joi.string().pattern(/^[0-9+]+$/),
    avatar: joi.string().uri(),
}).min(1).messages({
    'object.min': 'Request body can not be empty'
})

const addUserSchema = joi.object({
    username: joi.string().min(3).max(30).required(),
    email: joi.string().email().required(),
    password: joi.string().min(6).required(),
    role: joi.string().valid('admin', 'customer').default('customer'),
    phone: joi.string().pattern(/^[0-9+]+$/).required()
})

const changePasswordSchema = joi.object({
    currentPassword : joi.string().required(),
    newPassword : joi.string().min(8).required(),
})

module.exports = {
    updateProfileSchema,
    changePasswordSchema,
    addUserSchema
}