import "dotenv/config";

import app from "./app.js";
import connectDB from "./config/database.js";
import logger from "./config/logger.js";
import { startAppointmentReminderScheduler } from "./services/appointmentReminder.service.js";
import { startConversationCleanupScheduler } from "./modules/patientAI/services/conversationRetention.service.js";

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try {
    await connectDB();
    startAppointmentReminderScheduler();
    startConversationCleanupScheduler();

    app.listen(PORT, () => {
      logger.info(
        {
          port: PORT,
          environment: process.env.NODE_ENV || "development",
        },
        "ClinicFlow AI API started successfully"
      );
    });
  } catch (error) {
    logger.fatal(
      { err: error },
      "ClinicFlow AI server startup failed"
    );

    process.exit(1);
  }
};

startServer();
