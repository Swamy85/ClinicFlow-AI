import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../../services/api";
import PatientAIAssistantPage from "./PatientAIAssistantPage";

vi.mock("../../hooks/useAuth", () => ({
  default: () => ({ user: { fullName: "Test Patient" } }),
}));

vi.mock("../../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../../components/notifications/PatientPortalHeaderActions", () => ({
  default: () => null,
}));

vi.mock("./PatientAppointmentsPage", () => ({
  PatientPortalSidebar: () => null,
}));

const statusData = {
  enabled: true,
  available: true,
  provider: "ollama",
};

const mockStatus = (overrides = {}) => {
  api.get.mockResolvedValue({
    data: { data: { ...statusData, ...overrides } },
  });
};

const chatResponse = ({
  reply = "Your next appointment is on Tuesday.",
  grounded = true,
  sources = ["appointments"],
  conversationId = "conversation-1",
} = {}) => ({
  data: {
    data: {
      reply,
      grounded,
      sources,
      conversationId,
    },
  },
});

const renderPage = async () => {
  render(
    <MemoryRouter>
      <PatientAIAssistantPage />
    </MemoryRouter>
  );

  return screen.findByLabelText("Message the ClinicFlow assistant");
};

const getSendButton = () =>
  screen.getByRole("button", { name: "Send message" });

beforeEach(() => {
  vi.resetAllMocks();
  mockStatus();
});

describe("PatientAIAssistantPage message sending", () => {
  it("types a message, enables Send, and posts the real chat payload", async () => {
    api.post.mockResolvedValue(chatResponse());
    const user = userEvent.setup();
    const input = await renderPage();

    expect(getSendButton()).toBeDisabled();

    await user.type(input, "When is my next appointment?");

    expect(input).toHaveValue("When is my next appointment?");
    expect(getSendButton()).toBeEnabled();

    await user.click(getSendButton());

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    expect(api.post).toHaveBeenCalledWith(
      "/patient/ai/chat",
      { message: "When is my next appointment?" },
      { timeout: 90_000 }
    );
  });

  it("submits on Enter without a page reload and renders the assistant reply", async () => {
    api.post.mockResolvedValue(
      chatResponse({ reply: "Your appointment is on Tuesday." })
    );
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "When is my next appointment?{Enter}");

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByText("Your appointment is on Tuesday.")
    ).toBeInTheDocument();
    expect(screen.getByText("Based on your records")).toBeInTheDocument();
    expect(
      screen.getByText("When is my next appointment?", { selector: "p" })
    ).toBeInTheDocument();
  });

  it("rejects empty or whitespace-only messages", async () => {
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "   ");

    expect(getSendButton()).toBeDisabled();

    await user.type(input, "{Enter}");

    expect(api.post).not.toHaveBeenCalled();
  });

  it("maps authentication failures to a clear message and restores the draft", async () => {
    api.post.mockRejectedValue({ response: { status: 401 } });
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    expect(
      await screen.findByText(/session has expired/i)
    ).toBeInTheDocument();
    expect(input).toHaveValue("hello");
    expect(input).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /retry message/i })
    ).toBeInTheDocument();
  });

  it("maps Ollama-unavailable responses to a clear error", async () => {
    api.post.mockRejectedValue({ response: { status: 503 } });
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    expect(
      await screen.findByText(/temporarily unavailable/i)
    ).toBeInTheDocument();
    expect(input).toHaveValue("hello");
  });

  it("shows the backend message when the assistant is disabled", async () => {
    api.post.mockRejectedValue({
      response: {
        status: 503,
        data: {
          success: false,
          message: "The patient AI assistant is currently disabled.",
        },
      },
    });
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    expect(
      await screen.findByText("The patient AI assistant is currently disabled.")
    ).toBeInTheDocument();
    expect(input).toHaveValue("hello");
    expect(input).toBeEnabled();
  });

  it("disables the composer when the status endpoint reports the assistant is disabled", async () => {
    mockStatus({ enabled: false });

    const input = await renderPage();

    expect(input).toBeDisabled();
    expect(screen.getByText("Assistant disabled")).toBeInTheDocument();
    expect(
      screen.getByText(/assistant is currently disabled/i)
    ).toBeInTheDocument();
  });

  it("maps timeout responses without losing the message", async () => {
    api.post.mockRejectedValue({
      code: "ECONNABORTED",
      message: "timeout of 90000ms exceeded",
    });
    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    expect(
      await screen.findByText(/request timed out/i)
    ).toBeInTheDocument();
    expect(input).toHaveValue("hello");
    expect(getSendButton()).toBeEnabled();
  });

  it("retries a failed message without duplicating the user bubble", async () => {
    api.post
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce(
        chatResponse({ reply: "Recovered response", grounded: false })
      );

    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    const retryButton = await screen.findByRole("button", {
      name: /retry message/i,
    });

    await user.click(retryButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText("Recovered response")).toBeInTheDocument();
    expect(screen.getAllByText("hello")).toHaveLength(1);
    expect(screen.queryByText(/temporarily unavailable/i)).not.toBeInTheDocument();
  });

  it("resets the loading state after a successful response", async () => {
    let resolveRequest;
    api.post.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "hello");
    await user.click(getSendButton());

    expect(await screen.findByText("One moment…")).toBeInTheDocument();
    expect(input).toBeDisabled();
    expect(getSendButton()).toBeDisabled();

    await act(async () => {
      resolveRequest(chatResponse({ reply: "Finished response" }));
    });

    expect(await screen.findByText("Finished response")).toBeInTheDocument();
    expect(screen.queryByText("One moment…")).not.toBeInTheDocument();
    expect(input).toBeEnabled();
  });

  it("prevents duplicate submissions while a request is in progress", async () => {
    let resolveRequest;
    api.post.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const input = await renderPage();

    fireEvent.change(input, { target: { value: "hello" } });
    const form = input.closest("form");

    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      resolveRequest(chatResponse({ reply: "Only once" }));
    });

    expect(await screen.findByText("Only once")).toBeInTheDocument();
    expect(screen.getAllByText("hello")).toHaveLength(1);
  });

  it("preserves the conversation identifier for follow-up messages", async () => {
    api.post
      .mockResolvedValueOnce(
        chatResponse({ reply: "First reply", conversationId: "conversation-42" })
      )
      .mockResolvedValueOnce(
        chatResponse({ reply: "Second reply", conversationId: "conversation-42" })
      );

    const user = userEvent.setup();
    const input = await renderPage();

    await user.type(input, "first");
    await user.click(getSendButton());
    expect(await screen.findByText("First reply")).toBeInTheDocument();

    expect(
      await screen.findByRole("button", { name: /new conversation/i })
    ).toBeInTheDocument();

    await user.type(input, "second");
    await user.click(getSendButton());

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(2);
    });

    expect(api.post).toHaveBeenNthCalledWith(
      2,
      "/patient/ai/chat",
      { message: "second", conversationId: "conversation-42" },
      { timeout: 90_000 }
    );
    expect(await screen.findByText("Second reply")).toBeInTheDocument();
  });

  it("does not permanently disable the composer when status reports provider unavailability", async () => {
    mockStatus({ available: false });
    api.post.mockResolvedValue(chatResponse({ reply: "Still works" }));

    const user = userEvent.setup();
    const input = await renderPage();

    expect(input).toBeEnabled();

    await user.type(input, "hello");
    expect(getSendButton()).toBeEnabled();

    await user.click(getSendButton());

    expect(await screen.findByText("Still works")).toBeInTheDocument();
  });
});

describe("PatientAIAssistantPage health overview drawer", () => {
  it("opens and closes the overview from the floating control", async () => {
    await renderPage();

    const fab = document.querySelector(".patient-ai-overview-fab");
    const overview = document.querySelector(".patient-ai-overview");

    expect(fab).not.toBeNull();
    expect(overview).not.toBeNull();
    expect(fab).toHaveAttribute("aria-expanded", "false");
    expect(fab).toHaveAttribute("aria-label", "Open health overview");
    expect(overview).not.toHaveClass("is-open");

    fireEvent.click(fab);

    expect(fab).toHaveAttribute("aria-expanded", "true");
    expect(fab).toHaveAttribute("aria-label", "Close health overview");
    expect(overview).toHaveClass("is-open");
  });

  it("closes the overview when Escape is pressed", async () => {
    await renderPage();

    const fab = document.querySelector(".patient-ai-overview-fab");
    const overview = document.querySelector(".patient-ai-overview");

    fireEvent.click(fab);
    expect(overview).toHaveClass("is-open");

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(overview).not.toHaveClass("is-open");
    });
  });
});
