const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 30000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn; // مهم جداً ترجع الاتصال
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    throw error; // ارمي الخطأ عشان يظهر في الـ Logs
  }
};

module.exports = connectDB;