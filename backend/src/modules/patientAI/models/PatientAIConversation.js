import mongoose from "mongoose";

const aiMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const patientAIConversationSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "New conversation",
    },
    messages: { type: [aiMessageSchema], default: [] },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
    messageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Efficient patient-scoped reads, newest conversation first.
patientAIConversationSchema.index({ patientId: 1, updatedAt: -1 });
patientAIConversationSchema.index({ patientId: 1, lastMessageAt: -1 });

const PatientAIConversation = mongoose.model(
  "PatientAIConversation",
  patientAIConversationSchema
);

export default PatientAIConversation;
