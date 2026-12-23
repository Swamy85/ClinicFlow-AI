import { getPublicClinicProfile } from "../services/clinicConfiguration.service.js";

export const getPublicClinicProfileController = async (req, res) => {
  const data = await getPublicClinicProfile();

  res.status(200).json({
    success: true,
    message: "Clinic profile retrieved successfully.",
    data,
  });
};
