import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import ClinicConfiguration from "../models/ClinicConfiguration.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";
import { ADMIN_TIMEZONE } from "../constants/admin.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { USER_ROLES } from "../constants/roles.js";
import { resolveRange } from "./adminDashboard.service.js";

const safeActivity = (row, view) => ({
  id: String(row._id), category: row.category, action: row.action,
  description: view === "clinical" ? "Clinical record access event" : String(row.description || "").slice(0, 300), createdAt: row.createdAt,
  outcome: row.outcome || null,
  ...(view === "configuration" ? { changes: (row.changes || []).map((change) => ({
    field: String(change.field || "").slice(0, 120),
    previousValue: String(change.previousValue || "").slice(0, 300),
    newValue: String(change.newValue || "").slice(0, 300),
  })) } : {}),
  actor: row.actorId ? { id: String(row.actorId._id || row.actorId),
    fullName: row.actorId.fullName || null, role: row.actorId.role || null,
    designation: row.actorId.designation || null } : null,
  reference: row.referenceType && row.referenceId ? { type: row.referenceType, id: String(row.referenceId) } : null,
});
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const searchAdminAudit = async ({ page, limit, category, action, role, designation, userId, q, from, to, view }) => {
  const range = from ? resolveRange({ from, to }) : null;
  const filter = {};
  if (view === "clinical") filter.category = "clinical_access";
  else if (view === "staff") filter.actorId = { $in: await User.find({ role: USER_ROLES.STAFF, ...(designation ? { designation } : {}) }).distinct("_id") };
  else if (view === "configuration") filter.category = "configuration";
  if (category) filter.category = category;
  if (action) filter.action = action;
  if (userId) filter.actorId = new mongoose.Types.ObjectId(userId);
  if (range) filter.createdAt = { $gte: range.from, $lt: range.to };
  if (q) { const term = escapeRegex(q); filter.$or = [{ action: { $regex: term, $options: "i" } }, { description: { $regex: term, $options: "i" } }, { referenceType: { $regex: term, $options: "i" } }]; }
  if (role || (designation && view !== "staff")) {
    const actorIds = await User.find({ ...(role ? { role } : {}), ...(designation ? { designation } : {}) }).distinct("_id");
    const idSet = new Set(actorIds.map(String));
    if (filter.actorId?.$in) filter.actorId.$in = filter.actorId.$in.filter((id) => idSet.has(String(id)));
    else filter.actorId = { $in: actorIds };
  }
  const [rows, total] = await Promise.all([
    StaffActivity.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)
      .populate({ path: "actorId", select: "fullName role designation" }).lean(),
    StaffActivity.countDocuments(filter),
  ]);
  return { range: range ? { from: range.fromDate, to: range.toDate, timezone: ADMIN_TIMEZONE } : null,
    ...(view === "configuration" ? { historicalCoverage: "Configuration history begins with recorded updates; earlier values were not captured." } : {}),
    activities: rows.map((row) => safeActivity(row, view)), pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getAdminAppointmentReport = async ({ from, to, doctorId, status, type }) => {
  const range = resolveRange({ from, to });
  const match = { scheduledAt: { $gte: range.from, $lt: range.to } };
  if (doctorId) match.doctorId = new mongoose.Types.ObjectId(doctorId);
  if (status) match.status = status;
  if (type) match.type = type;
  const groups = await Appointment.aggregate([
    { $match: match },
    { $facet: {
      statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
      doctors: [{ $group: { _id: "$doctorId", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 50 }, { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "doctor" } }, { $unwind: { path: "$doctor", preserveNullAndEmptyArrays: true } }, { $project: { doctorId: "$_id", name: "$doctor.fullName", count: 1 } }],
      daily: [{ $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$scheduledAt", timezone: ADMIN_TIMEZONE } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
      total: [{ $count: "count" }],
    } },
  ]);
  const result = groups[0] || { statuses: [], doctors: [], daily: [], total: [] };
  const daily = result.daily.map((x) => ({ date: x._id, count: x.count }));
  const weeklyMap = new Map(); const monthlyMap = new Map();
  for (const item of daily) {
    const date = new Date(`${item.date}T00:00:00.000Z`);
    const weekday = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() - weekday + 1);
    const week = date.toISOString().slice(0, 10);
    weeklyMap.set(week, (weeklyMap.get(week) || 0) + item.count);
    const month = item.date.slice(0, 7);
    monthlyMap.set(month, (monthlyMap.get(month) || 0) + item.count);
  }
  return { range: { from: range.fromDate, to: range.toDate, timezone: ADMIN_TIMEZONE }, total: result.total[0]?.count || 0,
    statusBreakdown: Object.values(APPOINTMENT_STATUS).map((value) => ({ status: value, count: result.statuses.find((x) => x._id === value)?.count || 0 })),
    byDoctor: result.doctors.map((x) => ({ doctorId: String(x.doctorId), doctor: x.name || "Unavailable", count: x.count })),
    daily, weekly: [...weeklyMap].map(([weekStart, count]) => ({ weekStart, count })), monthly: [...monthlyMap].map(([month, count]) => ({ month, count })) };
};

export const getAdminConfigurationHistory = async (query) => searchAdminAudit({ ...query, view: "configuration" });
export const getAdminStaffActivity = async (query) => searchAdminAudit({ ...query, view: "staff" });
export const getAdminClinicalAudit = async (query) => searchAdminAudit({ ...query, view: "clinical" });
export const getConfigurationAuditCoverage = async () => ({ historicalCoverage: "Events recorded from Phase 8 configuration audit rollout onward; older history was not captured.", currentConfigurationUpdatedAt: (await ClinicConfiguration.findOne().select("updatedAt").lean())?.updatedAt || null });
