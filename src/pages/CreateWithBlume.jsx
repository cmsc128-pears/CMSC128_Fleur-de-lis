// CreateWithBlume.jsx — full-page AI bouquet assistant & visual preview gallery

import { useEffect, useRef, useState } from "react";
import blumeAvatar from "../assets/images/blume.png";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import sendIcon from "../assets/icons/send.svg";
import useUserProfile from "../services/userUserProfile";
import { peso } from "../data/bouquet";
import { INITIAL_BLUME_PROMPT, getNextMockTurn } from "../data/blumeMockFlow";
import "./CreateWithBlume.css";

const STARTER_ROWS = [
  ["Birthday", "Wedding"],
  ["Congratulations", "Just Because"],
];

// Returns first + last initials (e.g. "Juan Antonio Cruz" -> "JC")
function getUserInitials(profile, fallback = "FN") {
  const fullName = [profile?.firstName, profile?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!fullName) return fallback;

  const words = fullName.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0][0].toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export default function CreateWithBlume({ isGuest = false }) {
  const { profile } = useUserProfile();
  const userInitials = getUserInitials(profile, isGuest ? "G" : "FN");

  const [activeTab, setActiveTab] = useState("chat");
  const [conversationTitle, setConversationTitle] = useState("Conversation #1");
  const [messages, setMessages] = useState([]);
  const [quickChips, setQuickChips] = useState([]);
  const [flowStep, setFlowStep] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [inputText, setInputText] = useState("");

  const chatListRef = useRef(null);
  const inputRef = useRef(null);
  const msgCounterRef = useRef(0);
  const nextMsgId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  // Auto-resize textarea up to ~4-5 lines, then scroll vertically
  const resizeTextarea = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  const hasStarted = messages.length > 0;
  const maxCredits = isGuest ? 1 : 5;
  const usedCredits = 0;

  // Hide the bottom navbar when the mobile virtual keyboard is open
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const checkKeyboard = () => {
      const keyboardVisible = vv.height < window.innerHeight - 120;
      setIsKeyboardOpen(keyboardVisible);
    };

    checkKeyboard();
    vv.addEventListener("resize", checkKeyboard);
    return () => vv.removeEventListener("resize", checkKeyboard);
  }, []);

  // Auto-scroll to the latest message whenever the thread or keyboard state updates
  useEffect(() => {
    if (activeTab === "chat" && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [messages, isTyping, activeTab, isKeyboardOpen]);

  // Sends a message (from input bar or quick-reply chip) through the guided mock flow
  const sendMessage = (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed || isTyping) return;

    const initialEntries =
      messages.length === 0
        ? [{ id: nextMsgId("b"), sender: "blume", type: "text", text: INITIAL_BLUME_PROMPT }]
        : [];
    const userMsg = { id: nextMsgId("u"), sender: "user", type: "text", text: trimmed };

    setMessages((prev) => [...prev, ...initialEntries, userMsg]);
    setInputText("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    setQuickChips([]);
    setIsTyping(true);

    const turn = getNextMockTurn(flowStep, trimmed);

    setTimeout(() => {
      if (turn.suggestedTitle) setConversationTitle(turn.suggestedTitle);
      setMessages((prev) => [
        ...prev,
        { id: nextMsgId("b"), sender: "blume", ...turn.reply },
      ]);
      setQuickChips(turn.quickChips);
      setFlowStep(turn.nextStep);
      setIsTyping(false);
    }, 450);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  return (
    <main className={`ai-create-page${isKeyboardOpen ? " is-keyboard-open" : ""}`}>
      {/* page title */}
      <h1 className="ai-create-title">Create with Blume</h1>

      {/* segmented tab switcher */}
      <div className="ai-create-tabs" role="tablist" aria-label="Blume views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "chat"}
          className={`ai-create-tab${activeTab === "chat" ? " is-active" : ""}`}
          onClick={() => setActiveTab("chat")}
        >
          Chat Assistant
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "preview"}
          className={`ai-create-tab${activeTab === "preview" ? " is-active" : ""}`}
          onClick={() => setActiveTab("preview")}
        >
          Visual Preview
        </button>
      </div>

      {/* conversation bar & image credit pill */}
      <div className="ai-create-toolbar">
        <button
          type="button"
          className="ai-create-convo-btn"
          aria-label="Open conversations"
        >
          <img src={sidebarIcon} alt="" className="ai-create-toolbar-icon" aria-hidden="true" />
          <span className="ai-create-convo-title">{conversationTitle}</span>
        </button>

        {activeTab === "chat" && (
          <div className="ai-create-credit-pill" title="Daily AI bouquet image credits">
            <img src={imageGenIcon} alt="" className="ai-create-credit-icon" aria-hidden="true" />
            <span>
              {usedCredits} of {maxCredits}
            </span>
          </div>
        )}
      </div>

      {/* green rounded stage */}
      <section
        className="ai-create-stage"
        aria-label={activeTab === "chat" ? "Blume chat" : "Blume gallery"}
      >
        {activeTab === "chat" ? (
          <>
            {!hasStarted ? (
              /* welcome screen before first message */
              <div className="ai-create-welcome">
                <img src={blumeAvatar} alt="" className="ai-create-hero-img" aria-hidden="true" />
                <h2 className="ai-create-hero-title">Hi, I&rsquo;m Blume!</h2>
                <p className="ai-create-hero-sub">
                  I&rsquo;d love to help you create the perfect flower arrangement.
                </p>

                <div className="ai-create-starter-chips">
                  {STARTER_ROWS.map((row, rowIndex) => (
                    <div
                      key={row[0]}
                      className={`ai-create-starter-row ${
                        rowIndex === 0 ? "is-offset-left" : "is-offset-right"
                      }`}
                    >
                      {row.map((occasion) => (
                        <button
                          key={occasion}
                          type="button"
                          className="ai-create-chip"
                          onClick={() => sendMessage(occasion)}
                        >
                          {occasion}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* active guided chat thread */
              <div className="ai-create-messages" ref={chatListRef}>
                {messages.map((msg) =>
                  msg.sender === "blume" ? (
                    <div key={msg.id} className="ai-create-msg-row is-bot">
                      <span className="ai-create-avatar" aria-hidden="true">
                        <img src={blumeAvatar} alt="" className="ai-create-avatar-img" />
                      </span>

                      {msg.type === "proposal" ? (
                        /* formatted bouquet proposal recap card */
                        <div className="ai-create-bubble is-bot is-proposal">
                          <h3 className="ai-create-proposal-title">
                            🌸 {msg.proposal.title}
                          </h3>
                          <p className="ai-create-proposal-intro">{msg.proposal.intro}</p>

                          <ul className="ai-create-proposal-list">
                            {msg.proposal.items.map((item) => (
                              <li key={item.name}>
                                <strong>{item.name}:</strong>{" "}
                                <strong>{peso.format(item.price)}</strong> —{" "}
                                <em>{item.note}</em>
                              </li>
                            ))}
                          </ul>

                          <p className="ai-create-proposal-total">
                            <strong>Estimated Total:</strong> {peso.format(msg.proposal.total)} 🌷
                          </p>
                          <p className="ai-create-proposal-closing">{msg.proposal.closing}</p>

                          <p className="ai-create-proposal-confirm">
                            <strong>Would you like to continue with image generation now?</strong>{" "}
                            Generating an image takes up 1 token.
                          </p>
                        </div>
                      ) : (
                        <div className="ai-create-bubble is-bot">{msg.text}</div>
                      )}
                    </div>
                  ) : (
                    <div key={msg.id} className="ai-create-msg-row is-user">
                      <div className="ai-create-bubble is-user">{msg.text}</div>
                      <span className="ai-create-user-badge" aria-hidden="true">
                        {userInitials}
                      </span>
                    </div>
                  )
                )}

                {/* typing indicator */}
                {isTyping && (
                  <div className="ai-create-msg-row is-bot" role="status" aria-label="Blume is typing">
                    <span className="ai-create-avatar" aria-hidden="true">
                      <img src={blumeAvatar} alt="" className="ai-create-avatar-img" />
                    </span>
                    <div className="ai-create-bubble is-bot is-typing">
                      <span className="ai-create-typing-dot" />
                      <span className="ai-create-typing-dot" />
                      <span className="ai-create-typing-dot" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* horizontal quick-reply chips above input bar */}
            {hasStarted && quickChips.length > 0 && !isTyping && (
              <div className="ai-create-quick-chips" aria-label="Suggested replies">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="ai-create-quick-chip"
                    onClick={() => sendMessage(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* bottom input bar */}
            <form className="ai-create-form" onSubmit={handleSubmit}>
              <textarea
                ref={inputRef}
                rows={1}
                className="ai-create-input"
                placeholder={hasStarted ? "Ask Blume..." : "What's the occasion?"}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  resizeTextarea(e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(inputText);
                  }
                }}
                aria-label="Message Blume"
              />
              <button
                type="submit"
                className="ai-create-send-btn"
                disabled={!inputText.trim() || isTyping}
                aria-label="Send message"
              >
                <img src={sendIcon} alt="" className="ai-create-send-icon" aria-hidden="true" />
              </button>
            </form>
          </>
        ) : (
          /* visual preview gallery tab (header stays pinned at top) */
          <div className="ai-create-gallery">
            <header className="ai-create-gallery-header">
              <h2 className="ai-create-hero-title">Blume&rsquo;s Gallery</h2>
              <p className="ai-create-hero-sub">
                I kept all our bouquet creations right here so
                <br />
                you can look back anytime.
              </p>
            </header>

            <div className="ai-create-gallery-empty">
              <img
                src={blumeAvatar}
                alt=""
                className="ai-create-gallery-logo"
                aria-hidden="true"
              />
              <p className="ai-create-empty-note">
                Start chatting with Blume to generate your first bouquet preview.
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
