// BlumeChatPanel.jsx — welcome screen, guided chat thread, proposal recap & in-chat preview card

import { useEffect, useRef, useState } from "react";
import blumeAvatar from "../../assets/images/blume.png";
import sendIcon from "../../assets/icons/send.svg";
import { peso } from "../../data/bouquet";
import "./BlumeChatPanel.css";

const STARTER_ROWS = [
  ["Birthday", "Wedding"],
  ["Congratulations", "Just Because"],
];

// Converts **bold** and *italic* markers into <strong> and <em>
function renderInlineText(text = "") {
  const parts = String(text).split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

// Renders summary item note while always bolding any "not available in shop" notice
function renderSummaryNote(note = "") {
  const highlighted = String(note).replace(
    /(?<!\*\*)(\(?not available in (?:the )?(?:fleur )?shop[^)]*\)?)(?!\*\*)/gi,
    "**$1**"
  );
  return renderInlineText(highlighted);
}

// Converts headings (###), bullet lists (-), and paragraphs into chat elements (matches FloatingBlume)
function renderFormattedMessage(text = "") {
  const lines = String(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const blocks = [];
  let listItems = [];

  const flushList = (key) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`list_${key}`} className="blume-chat-msg-list">
          {listItems}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line, idx) => {
    if (/^#{1,4}\s+/.test(line)) {
      flushList(idx);
      const headingText = line.replace(/^#{1,4}\s+/, "");
      blocks.push(
        <h4 key={`h_${idx}`} className="blume-chat-msg-heading">
          {renderInlineText(headingText)}
        </h4>
      );
    } else if (/^[-•*]\s+/.test(line)) {
      const itemText = line.replace(/^[-•*]\s+/, "");
      listItems.push(<li key={`li_${idx}`}>{renderInlineText(itemText)}</li>);
    } else {
      flushList(idx);
      blocks.push(
        <p key={`p_${idx}`} className="blume-chat-msg-para">
          {renderInlineText(line)}
        </p>
      );
    }
  });

  flushList("end");
  return blocks;
}

export default function BlumeChatPanel({
  messages,
  quickChips,
  isTyping,
  isGeneratingImage,
  isKeyboardOpen,
  userInitials,
  onSendMessage,
  onStop,
  onRetryMessage,
  onRetryPreview,
  onExpandImage,
  onBackFromPreview,
  onContinuePreview,
}) {
  const [inputText, setInputText] = useState("");
  const chatListRef = useRef(null);
  const inputRef = useRef(null);

  const hasStarted = messages.length > 0;
  const isBusy = isTyping || isGeneratingImage;
  const latestMsg = messages[messages.length - 1];
  const showingPreviewCard = latestMsg?.type === "preview";

  // Auto-resize textarea up to ~4-5 lines, then scroll vertically
  const resizeTextarea = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  // Auto-scroll to latest message whenever thread or keyboard updates
  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [messages, isTyping, isGeneratingImage, isKeyboardOpen]);

  const submitText = (text) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    setInputText("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    onSendMessage(trimmed);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitText(inputText);
  };

  return (
    <div className="blume-chat-panel">
      {!hasStarted ? (
        /* welcome screen before first message */
        <div className="blume-chat-welcome">
          <img src={blumeAvatar} alt="" className="blume-chat-hero-img" aria-hidden="true" />
          <h2 className="blume-chat-hero-title">Hi, I&rsquo;m Blume!</h2>
          <p className="blume-chat-hero-sub">
            I&rsquo;d love to help you create the
            <br />
            perfect flower arrangement.
          </p>

          <div className="blume-chat-starter-chips">
            {STARTER_ROWS.map((row, rowIndex) => (
              <div
                key={row[0]}
                className={`blume-chat-starter-row ${
                  rowIndex === 0 ? "is-offset-left" : "is-offset-right"
                }`}
              >
                {row.map((occasion) => (
                  <button
                    key={occasion}
                    type="button"
                    className="blume-chat-chip"
                    onClick={() => submitText(occasion)}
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
        <div className="blume-chat-messages" ref={chatListRef}>
          {messages.map((msg) =>
            msg.sender === "blume" ? (
              <div key={msg.id} className="blume-chat-row is-bot">
                <span className="blume-chat-avatar" aria-hidden="true">
                  <img src={blumeAvatar} alt="" className="blume-chat-avatar-img" />
                </span>

                {msg.type === "summary" ? (
                  /* bouquet summary bubble + separate confirmation bubble */
                  <div className="blume-chat-summary-group">
                    <div className="blume-chat-bubble is-bot is-summary">
                      <h3 className="blume-chat-summary-title">🌸 {msg.summary.title}</h3>
                      <p className="blume-chat-summary-intro">{msg.summary.intro}</p>

                      <ul className="blume-chat-summary-list">
                        {msg.summary.items.map((item) => (
                          <li key={item.name}>
                            <strong>{item.name}:</strong>{" "}
                            <strong>{peso.format(item.price)}</strong> — <em>{renderSummaryNote(item.note)}</em>
                          </li>
                        ))}
                      </ul>

                      <p className="blume-chat-summary-total">
                        <strong>Estimated Total:</strong> {peso.format(msg.summary.total)} 🌷
                      </p>
                      <p className="blume-chat-summary-closing">{msg.summary.closing}</p>
                    </div>

                    <div className="blume-chat-bubble is-bot is-confirm">
                      <strong>Would you like to continue with image generation now?</strong>{" "}
                      Generating an image takes up 1 token.
                    </div>
                  </div>
                ) : msg.type === "preview" ? (
                  /* generated 3:4 bouquet preview card inside chat */
                  <div className="blume-chat-preview-group">
                    <div className="blume-chat-bubble is-bot is-full">{msg.text}</div>
                    <button
                      type="button"
                      className="blume-chat-preview-frame"
                      onClick={() =>
                        onExpandImage?.({
                          imageUrl: msg.imageUrl,
                          title: msg.summary?.title || "Generated bouquet preview",
                        })
                      }
                      aria-label="View full-size bouquet preview"
                    >
                      <img
                        src={msg.imageUrl}
                        alt={msg.summary?.title || "Generated bouquet preview"}
                        className="blume-chat-preview-img"
                      />
                    </button>
                  </div>
                ) : (
                  <div className="blume-chat-bubble is-bot">
                    {renderFormattedMessage(msg.text)}
                    {msg.isError && msg.retryable && (
                      <div className="blume-chat-retry-row">
                        <button
                          type="button"
                          className="blume-chat-retry-btn"
                          disabled={isBusy}
                          onClick={() =>
                            msg.isImageError ? onRetryPreview?.(msg) : onRetryMessage?.(msg)
                          }
                        >
                          {msg.isImageError ? "↻ Retry Preview" : "↻ Try again"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div key={msg.id} className="blume-chat-row is-user">
                <div className="blume-chat-bubble is-user">{msg.text}</div>
                <span className="blume-chat-user-badge" aria-hidden="true">
                  {userInitials}
                </span>
              </div>
            )
          )}

          {/* typing indicator (quick text turn) */}
          {isTyping && !isGeneratingImage && (
            <div className="blume-chat-row is-bot" role="status" aria-label="Blume is typing">
              <span className="blume-chat-avatar" aria-hidden="true">
                <img src={blumeAvatar} alt="" className="blume-chat-avatar-img" />
              </span>
              <div className="blume-chat-bubble is-bot is-typing">
                <span className="blume-chat-typing-dot" />
                <span className="blume-chat-typing-dot" />
                <span className="blume-chat-typing-dot" />
              </div>
            </div>
          )}

          {/* distinct 3:4 shimmer skeleton while SiliconFlow renders the bouquet */}
          {isGeneratingImage && (
            <div
              className="blume-chat-row is-bot"
              role="status"
              aria-label="Designing your bouquet preview"
            >
              <span className="blume-chat-avatar" aria-hidden="true">
                <img src={blumeAvatar} alt="" className="blume-chat-avatar-img" />
              </span>
              <div className="blume-chat-preview-group">
                <div className="blume-chat-bubble is-bot is-full">
                  Designing your bouquet preview... 🌸✨
                </div>
                <div className="blume-chat-skeleton-frame" aria-hidden="true" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* preview action bar (Back / Continue + AI disclaimer) or normal chat input */}
      {showingPreviewCard && !isBusy ? (
        <div className="blume-chat-preview-footer">
          <div className="blume-chat-preview-actions">
            <button
              type="button"
              className="blume-chat-btn is-outline"
              onClick={onBackFromPreview}
            >
              Back
            </button>
            <button
              type="button"
              className="blume-chat-btn is-primary"
              onClick={() => onContinuePreview(latestMsg)}
            >
              Continue
            </button>
          </div>
          <p className="blume-chat-disclaimer">
            Disclaimer: This is an AI-generated image for illustration purposes only. Actual product
            may vary.
          </p>
        </div>
      ) : (
        <>
          {hasStarted && quickChips.length > 0 && !isBusy && (
            <div className="blume-chat-quick-chips" aria-label="Suggested replies">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="blume-chat-quick-chip"
                  onClick={() => submitText(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          <form className="blume-chat-form" onSubmit={handleSubmit}>
            <textarea
              ref={inputRef}
              rows={1}
              className="blume-chat-input"
              placeholder={hasStarted ? "Ask Blume..." : "What's the occasion?"}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                resizeTextarea(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitText(inputText);
                }
              }}
              aria-label="Message Blume"
            />
            {isBusy ? (
              <button
                type="button"
                className="blume-chat-stop-btn"
                onClick={() => onStop?.()}
                aria-label="Stop generating"
                title="Stop"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
                </svg>
              </button>
            ) : (
              <button
                type="submit"
                className="blume-chat-send-btn"
                disabled={!inputText.trim()}
                aria-label="Send message"
              >
                <img src={sendIcon} alt="" className="blume-chat-send-icon" aria-hidden="true" />
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
}
