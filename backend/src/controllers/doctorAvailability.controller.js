
import DoctorAvailability from "../models/DoctorAvailability.js";
import {
  getCurrentAvailability,
  getDoctorAvailableSlots,
} from "../services/doctorAvailability.service.js";
import {
  cancelDoctorLeave,
  createDoctorLeave,
  scheduleOptions,
  serializeDoctorAvailability,
  updateDoctorLeave,
  updateDoctorSchedule,
} from "../services/doctorSchedule.service.js";
import { doctorAvailabilityRequestSchema } from "../validators/doctors.validators.js";

export const getDoctorAvailabilityForDate = async (req, res) => {
  const parsed = doctorAvailabilityRequestSchema.safeParse({
    ...req.query,
    doctorId: req.params.doctorId,
  });
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid doctor availability request.",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const availability = await getDoctorAvailableSlots(parsed.data);
  return res.status(200).json({
    success: true,
    message: "Doctor availability retrieved successfully.",
    data: { availability },
  });
};

const respondWithConflict = (res, error) => {
  if (!Array.isArray(error.conflicts) || error.conflicts.length === 0) {
    return false;
  }

  res.status(409).json({
    success: false,
    message: error.message,
    conflicts: error.conflicts,
  });
  return true;
};

const scheduleResponse = (availability, message) => ({
  success: true,
  message,
  data: {
    availability,
    currentAvailability: getCurrentAvailability(availability),
    options: scheduleOptions,
  },
});

export const getMyAvailability = async (req, res) => {
  const record = await DoctorAvailability.findOne({
    doctorId: req.user.id,
  }).lean();

  const availability = serializeDoctorAvailability(record);

  res.status(200).json(
    scheduleResponse(
      availability,
      record
        ? "Doctor availability retrieved successfully."
        : "No availability schedule has been configured yet."
    )
  );
};

export const updateMyAvailability = async (req, res) => {
  try {
    const availability = await updateDoctorSchedule(
      req.user.id,
      req.body
    );

    return res.status(200).json(
      scheduleResponse(
        availability,
        "Doctor availability updated successfully."
      )
    );
  } catch (error) {
    if (respondWithConflict(res, error)) return undefined;
    throw error;
  }
};

export const updateMyAvailabilityStatus = async (req, res) => {
  const { isAcceptingAppointments } = req.body;

  const record = await DoctorAvailability.findOneAndUpdate(
    {
      doctorId: req.user.id,
    },
    {
      $set: {
        isAcceptingAppointments,
      },
      $setOnInsert: {
        doctorId: req.user.id,
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  const availability = serializeDoctorAvailability(record);

  res.status(200).json(
    scheduleResponse(
      availability,
      isAcceptingAppointments
        ? "You are now accepting new appointments."
        : "You are no longer accepting new appointments."
    )
  );
};

export const createMyLeave = async (req, res) => {
  try {
    const availability = await createDoctorLeave(
      req.user.id,
      req.body
    );

    return res.status(201).json(
      scheduleResponse(availability, "Leave applied successfully.")
    );
  } catch (error) {
    if (respondWithConflict(res, error)) return undefined;
    throw error;
  }
};

export const updateMyLeave = async (req, res) => {
  try {
    const availability = await updateDoctorLeave(
      req.user.id,
      req.params.leaveId,
      req.body
    );

    return res.status(200).json(
      scheduleResponse(availability, "Leave updated successfully.")
    );
  } catch (error) {
    if (respondWithConflict(res, error)) return undefined;
    throw error;
  }
};

export const cancelMyLeave = async (req, res) => {
  try {
    const availability = await cancelDoctorLeave(
      req.user.id,
      req.params.leaveId
    );

    return res.status(200).json(
      scheduleResponse(availability, "Leave cancelled successfully.")
    );
  } catch (error) {
    if (respondWithConflict(res, error)) return undefined;
    throw error;
  }
};
