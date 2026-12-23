
import mongoose from "mongoose";

import AppointmentSlotLock from "../models/AppointmentSlotLock.js";
import LabReport from "../models/LabReport.js";
import DiagnosticReport from "../models/DiagnosticReport.js";
import Prescription from "../models/Prescription.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import Appointment from "../models/Appointment.js";
import ClinicConfiguration from "../models/ClinicConfiguration.js";
import Notification from "../models/Notification.js";

const connectDB = async () => {
  try {
    const connection = await mongoose.connect(
      process.env.MONGODB_URI
    );

    console.log("MongoDB connected successfully");

    console.log(
      `Database: ${connection.connection.name}`
    );

    // Ensure appointment reservation indexes exist
    // before the API starts accepting requests.
    await AppointmentSlotLock.createIndexes();

    console.log(
      "Appointment slot-lock indexes initialized successfully"
    );

    // Ensure lab-report indexes exist before the API starts
    // accepting requests.
    await LabReport.createIndexes();

    console.log("Lab report indexes initialized successfully");

    await DiagnosticReport.createIndexes();

    console.log("Diagnostic report indexes initialized successfully");

    await Prescription.createIndexes();

    console.log("Prescription indexes initialized successfully");

    await Invoice.createIndexes();

    console.log("Invoice indexes initialized successfully");

    await Payment.createIndexes();

    console.log("Payment indexes initialized successfully");

    await Appointment.createIndexes();
    await Notification.createIndexes();
    await ClinicConfiguration.createIndexes();
    console.log("Appointment reminder indexes initialized successfully");

    return connection;
  } catch (error) {
    console.error(
      "MongoDB connection or index initialization failed:",
      error.message
    );

    throw error;
  }
};

export default connectDB;
