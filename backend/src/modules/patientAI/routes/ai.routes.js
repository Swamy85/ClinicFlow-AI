import express from "express";

import {
  chatController,
  listConversationsController,
  getConversationController,
  deleteConversationController,
  aiStatusController,
} from "../controllers/ai.controller.js";
import { authenticate } from "../../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../../middleware/authorize.middleware.js";
import { USER_ROLES } from "../../../constants/roles.js";
import validate from "../../../middleware/validate.middleware.js";
import { ChatMessageSchema } from "../validators/ai.validators.js";

const router = express.Router();

// All patient AI routes require an authenticated patient.
router.use(authenticate, authorizeRoles(USER_ROLES.PATIENT));

// Chat endpoint.
router.post("/chat", validate(ChatMessageSchema), chatController);

// AI assistant status.
router.get("/status", aiStatusController);

// Conversation history (query/param validation handled in controllers).
router.get("/conversations", listConversationsController);
router.get("/conversations/:conversationId", getConversationController);
router.delete("/conversations/:conversationId", deleteConversationController);

export default router;
