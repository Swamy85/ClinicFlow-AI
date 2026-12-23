import {
  getDoctorProfile,
  updateDoctorProfile,
} from "../services/doctorProfile.service.js";
import {
  CONSULTATION_CURRENCY,
  CONSULTATION_FEE_TYPES,
  DOCTOR_PROFILE_LIMITS,
  DOCTOR_SPECIALTIES,
} from "../constants/doctorProfile.js";

const profileOptions = {
  specialties: DOCTOR_SPECIALTIES,
  consultationFeeTypes: CONSULTATION_FEE_TYPES,
  limits: DOCTOR_PROFILE_LIMITS,
  currency: CONSULTATION_CURRENCY,
};

export const getMyDoctorProfile = async (req, res) => {
  const profile = await getDoctorProfile(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Doctor profile retrieved successfully.",
    data: { profile, options: profileOptions },
  });
};

export const updateMyDoctorProfile = async (req, res) => {
  const profile = await updateDoctorProfile(req.user.id, req.body);

  return res.status(200).json({
    success: true,
    message: "Doctor profile updated successfully.",
    data: { profile, options: profileOptions },
  });
};
