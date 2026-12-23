import Appointment from "../models/Appointment.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import PatientCommunication from "../models/PatientCommunication.js";
import User from "../models/User.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  COMMUNICATION_CHANNELS,
  COMMUNICATION_DELIVERY_STATUS,
  COMMUNICATION_TEMPLATES,
} from "../constants/receptionist.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import { isEmailConfigured } from "../config/email.js";
import { createAdministrativeMessageNotification } from "./notification.service.js";
import { recordStaffActivity } from "./staff.service.js";
import { sendPatientCommunicationEmail } from "./email.service.js";

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const formatAppointment = (appointment, timezone) => {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const dateFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const timeFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  return {
    date: dateFormatter.format(appointment.scheduledAt),
    time: `${timeFormatter.format(appointment.scheduledAt)} (${timezone})`,
    full: formatter.format(appointment.scheduledAt),
  };
};

export const serializeCommunication = (communication) => ({
  id: communication._id.toString(),
  category: communication.category,
  channel: communication.channel,
  subject: communication.subject,
  message: communication.message,
  deliveryStatus: communication.deliveryStatus,
  sentAt: communication.sentAt || null,
  failureReason: communication.deliveryStatus === COMMUNICATION_DELIVERY_STATUS.FAILED
    ? communication.failureReason || "The provider did not confirm delivery."
    : "",
  appointmentId: communication.appointmentId
    ? communication.appointmentId.toString()
    : null,
  createdAt: communication.createdAt,
});

const buildDedupeKey = ({
  channel,
  category,
  patientId,
  appointmentId,
  requestId,
}) => {
  if (appointmentId) {
    return `receptionist-communication:${channel}:${category}:${appointmentId}`;
  }
  return `receptionist-communication:${channel}:${category}:${patientId}:${requestId}`;
};

export const getCommunicationOptions = () => ({
  channels: {
    in_app: { available: true, label: "In-app notification" },
    email: {
      available: isEmailConfigured(),
      label: "Email",
      unavailableReason: isEmailConfigured()
        ? null
        : "Email delivery is not configured for this clinic.",
    },
    sms: {
      available: false,
      label: "SMS",
      unavailableReason: "SMS is not configured for this clinic.",
    },
  },
  templates: Object.entries(COMMUNICATION_TEMPLATES).map(
    ([key, template]) => ({
      category: key,
      label: template.label,
      requiresAppointment: template.requiresAppointment,
      channels: template.channels,
    })
  ),
});

export const sendReceptionistCommunication = async ({
  staffId,
  patientId,
  category,
  channel,
  appointmentId,
  requestId,
}) => {
  const template = COMMUNICATION_TEMPLATES[category];
  if (!template) {
    throw createServiceError("This message template is not available.", 400);
  }

  if (!template.channels.includes(channel)) {
    throw createServiceError(
      "This communication channel is not available for the selected template.",
      400
    );
  }

  if (channel === COMMUNICATION_CHANNELS.EMAIL && !isEmailConfigured()) {
    throw createServiceError(
      "Email delivery is not configured. Choose the in-app channel instead.",
      409
    );
  }

  const patient = await User.findOne({
    _id: patientId,
    role: USER_ROLES.PATIENT,
  })
    .select("_id fullName email")
    .lean();

  if (!patient) {
    throw createServiceError("Patient not found.", 404);
  }

  let appointment = null;
  let doctor = null;
  let timezone = "Asia/Kolkata";
  let rendered = {
    date: "",
    time: "",
    full: "",
  };

  if (template.requiresAppointment) {
    appointment = await Appointment.findOne({
      _id: appointmentId,
      patientId: patient._id,
    })
      .select("_id doctorId scheduledAt status")
      .lean();

    if (!appointment) {
      throw createServiceError(
        "Select an appointment that belongs to this patient.",
        404
      );
    }

    doctor = await User.findById(appointment.doctorId)
      .select("fullName")
      .lean();
    const availability = await DoctorAvailability.findOne({
      doctorId: appointment.doctorId,
    })
      .select("timezone")
      .lean();
    timezone = availability?.timezone || "Asia/Kolkata";
    rendered = formatAppointment(appointment, timezone);
  }

  const message = template.buildMessage({
    doctorName: doctor?.fullName || "your doctor",
    date: rendered.date,
    time: rendered.time,
  });

  const dedupeKey = buildDedupeKey({
    channel,
    category,
    patientId: patient._id.toString(),
    appointmentId: appointment?._id?.toString(),
    requestId,
  });

  const existing = await PatientCommunication.findOne({ dedupeKey })
    .select("+dedupeKey")
    .lean();

  if (existing) {
    return {
      communication: serializeCommunication(existing),
      duplicate: true,
      deliveryStatus: existing.deliveryStatus,
    };
  }

  let communication;
  try {
    communication = await PatientCommunication.create({
      patientId: patient._id,
      sentBy: staffId,
      appointmentId: appointment?._id || null,
      category,
      channel,
      subject: template.subject,
      message,
      deliveryStatus: COMMUNICATION_DELIVERY_STATUS.QUEUED,
      dedupeKey,
    });
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await PatientCommunication.findOne({ dedupeKey })
        .select("+dedupeKey")
        .lean();
      return {
        communication: serializeCommunication(duplicate),
        duplicate: true,
        deliveryStatus: duplicate?.deliveryStatus,
      };
    }
    throw error;
  }

  try {
    if (channel === COMMUNICATION_CHANNELS.IN_APP) {
      const notificationResult = await createAdministrativeMessageNotification({
        patientId: patient._id,
        title: template.subject,
        message,
        dedupeKey: `notification:${dedupeKey}`,
        appointmentId: appointment?._id || null,
        appointmentScheduledAt: appointment?.scheduledAt || null,
      });

      if (!notificationResult.created && !notificationResult.suppressed) {
        const duplicate = await PatientCommunication.findOne({ dedupeKey })
          .select("+dedupeKey")
          .lean();
        return {
          communication: serializeCommunication(duplicate || communication),
          duplicate: true,
          deliveryStatus: duplicate?.deliveryStatus || "sent",
        };
      }
    } else {
      await sendPatientCommunicationEmail({
        email: patient.email,
        fullName: patient.fullName,
        subject: template.subject,
        message,
      });
    }

    const sentAt = new Date();
    await PatientCommunication.updateOne(
      { _id: communication._id },
      {
        $set: {
          deliveryStatus: COMMUNICATION_DELIVERY_STATUS.SENT,
          sentAt,
          failureReason: "",
        },
      }
    );
    communication.deliveryStatus = COMMUNICATION_DELIVERY_STATUS.SENT;
    communication.sentAt = sentAt;
  } catch {
    await PatientCommunication.updateOne(
      { _id: communication._id },
      {
        $set: {
          deliveryStatus: COMMUNICATION_DELIVERY_STATUS.FAILED,
          failureReason: "The provider did not confirm delivery.",
        },
      }
    ).catch(() => {});
    throw createServiceError(
      "The communication provider did not confirm delivery. The attempt is recorded as failed.",
      502
    );
  }

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.COMMUNICATION,
    action: "patient_communication_sent",
    description: "Sent an approved administrative message to a patient.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.COMMUNICATION,
    referenceId: communication._id,
  });

  return {
    communication: serializeCommunication(communication),
    duplicate: false,
    deliveryStatus: communication.deliveryStatus,
  };
};

export const getPatientCommunicationHistory = async ({
  patientId,
  limit,
}) => {
  const patient = await User.findOne({
    _id: patientId,
    role: USER_ROLES.PATIENT,
  })
    .select("_id")
    .lean();

  if (!patient) {
    throw createServiceError("Patient not found.", 404);
  }

  const communications = await PatientCommunication.find({
    patientId: patient._id,
  })
    .select(
      "_id category channel subject message deliveryStatus sentAt failureReason appointmentId createdAt"
    )
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();

  return {
    communications: communications.map(serializeCommunication),
  };
};
