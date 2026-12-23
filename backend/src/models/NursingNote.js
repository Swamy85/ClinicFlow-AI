import mongoose from "mongoose";

const amendmentSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5_000,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    amendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    amendedAt: { type: Date, required: true },
  },
  { _id: true }
);

// Nursing notes are an internal nursing record. They are intentionally separate
// from the doctor-authored ClinicalNote collection and are never exposed by the
// Patient Portal. The original content and author are immutable; corrections are
// appended to the amendments history.
const nursingNoteSchema = new mongoose.Schema(
  {
    nursingAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NursingAssignment",
      required: true,
      index: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      index: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    nurseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5_000,
    },
    amendments: {
      type: [amendmentSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

nursingNoteSchema.index({
  nursingAssignmentId: 1,
  createdAt: -1,
  _id: -1,
});
nursingNoteSchema.index({ nurseId: 1, createdAt: -1 });
nursingNoteSchema.index({ patientId: 1, createdAt: -1 });

const NursingNote = mongoose.model("NursingNote", nursingNoteSchema);

export default NursingNote;
