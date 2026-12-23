import User from "../models/User.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const publicDoctorFields = (doctor) => ({
  id: doctor._id.toString(),
  fullName: doctor.fullName,
  designation: doctor.designation || null,
  acceptingAppointments: typeof doctor.acceptingAppointments === "boolean"
    ? doctor.acceptingAppointments
    : null,
});

export const searchDoctors = async ({ search = "", acceptingAppointments, page = 1, limit = 12 }) => {
  const match = {
    role: USER_ROLES.DOCTOR,
    status: ACCOUNT_STATUS.ACTIVE,
    isEmailVerified: true,
  };
  if (search) match.fullName = { $regex: escapeRegex(search), $options: "i" };

  const skip = (page - 1) * limit;
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: DoctorAvailability.collection.name,
        localField: "_id",
        foreignField: "doctorId",
        as: "availability",
      },
    },
    {
      $unwind: {
        path: "$availability",
        preserveNullAndEmptyArrays: true,
      },
    },
  ];
  if (typeof acceptingAppointments === "boolean") {
    pipeline.push({ $match: { "availability.isAcceptingAppointments": acceptingAppointments } });
  }
  pipeline.push({
    $facet: {
      doctors: [
        { $sort: { fullName: 1, _id: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            _id: 1,
            fullName: 1,
            designation: 1,
            acceptingAppointments: { $ifNull: ["$availability.isAcceptingAppointments", null] },
          },
        },
      ],
      totals: [{ $count: "total" }],
    },
  });

  const [result = { doctors: [], totals: [] }] = await User.aggregate(pipeline);
  const total = result.totals[0]?.total || 0;
  return {
    doctors: result.doctors.map(publicDoctorFields),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getPublicDoctorById = async (doctorId) => {
  const doctor = await User.findOne({
    _id: doctorId,
    role: USER_ROLES.DOCTOR,
    status: ACCOUNT_STATUS.ACTIVE,
    isEmailVerified: true,
  })
    .select("_id fullName designation")
    .lean();
  if (!doctor) return null;

  const availability = await DoctorAvailability.findOne({ doctorId: doctor._id })
    .select("isAcceptingAppointments")
    .lean();
  return {
    ...publicDoctorFields({
    ...doctor,
    acceptingAppointments: typeof availability?.isAcceptingAppointments === "boolean"
      ? availability.isAcceptingAppointments
      : null,
    }),
    timezone: availability?.timezone || "Asia/Kolkata",
    slotDurationMinutes: availability?.slotDurationMinutes || null,
  };
};
