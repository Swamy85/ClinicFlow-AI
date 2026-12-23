import mongoose from "mongoose";

export const getHealth = (req, res) => {
  const databaseConnected =
    mongoose.connection.readyState === 1;

  const status = databaseConnected ? "healthy" : "unhealthy";

  return res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected
      ? "ClinicFlow AI API is healthy"
      : "ClinicFlow AI database is unavailable",

    data: {
      status,
      database: databaseConnected ? "connected" : "disconnected",
      uptime: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
    },
  });
};