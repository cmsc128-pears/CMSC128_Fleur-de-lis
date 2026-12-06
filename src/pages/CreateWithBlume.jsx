// CreateWithBlume.jsx — full-page AI bouquet assistant & visual preview gallery

import { useState } from "react";
import blumeAvatar from "../assets/images/blume.png";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import sendIcon from "../assets/icons/send.svg";
import "./CreateWithBlume.css";

const STARTER_ROWS = [
  ["Birthday", "Wedding"],
  ["Congratulations", "Just Because"],
];

export default function CreateWithBlume({ isGuest = false }) {
  const [activeTab, setActiveTab] = useState("chat");
  const [conversationTitle] = useState("Conversation #1");
  const [inputText, setInputText] = useState("");

  const maxCredits = isGuest ? 1 : 5;
  const usedCredits = 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    setInputText("");
  };

  return (
    <main className="ai-create-page">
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
      <section className="ai-create-stage" aria-label={activeTab === "chat" ? "Blume chat" : "Blume gallery"}>
        {activeTab === "chat" ? (
          <>
            {/* welcome screen (placeholder before first message) */}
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
                        onClick={() => setInputText(occasion)}
                      >
                        {occasion}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* bottom input bar */}
            <form className="ai-create-form" onSubmit={handleSubmit}>
              <input
                type="text"
                className="ai-create-input"
                placeholder="What's the occasion?"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                aria-label="Message Blume"
              />
              <button
                type="submit"
                className="ai-create-send-btn"
                disabled={!inputText.trim()}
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
