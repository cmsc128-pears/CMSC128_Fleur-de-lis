// ConversationSidebar.jsx — slide-over drawer to start or switch between Blume conversations

import { useEffect } from "react";
import { createPortal } from "react-dom";
import blumeAvatar from "../../assets/images/blume.png";
import "./ConversationSidebar.css";

// Formats a timestamp into a compact age label ("now", "5m", "8h", "3d")
function formatShortAge(timestamp, nowMs) {
  if (!timestamp) return "now";
  const diffMin = Math.max(0, Math.floor((nowMs - timestamp) / 60000));
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

export default function ConversationSidebar({
  isOpen,
  conversations,
  activeId,
  isGalleryActive = false,
  nowMs,
  onSelect,
  onNewConversation,
  onOpenGallery,
  onClose,
}) {
  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const portalTarget =
    (typeof document !== "undefined" && document.querySelector(".shell")) ||
    (typeof document !== "undefined" ? document.body : null);

  if (!portalTarget) return null;

  return createPortal(
    <div className="convo-sidebar-overlay" role="dialog" aria-modal="true" aria-label="Conversations">
      {/* dim backdrop */}
      <button
        type="button"
        className="convo-sidebar-backdrop"
        aria-label="Close conversations"
        onClick={onClose}
      />

      {/* slide-in panel */}
      <aside className="convo-sidebar-panel">
        <header className="convo-sidebar-header">
          <div className="convo-sidebar-brand">
            <img src={blumeAvatar} alt="" className="convo-sidebar-logo" aria-hidden="true" />
            <h2 className="convo-sidebar-title">Conversations</h2>
          </div>
          <button
            type="button"
            className="convo-sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </header>

        {/* primary sidebar actions */}
        <div className="convo-sidebar-actions">
          <button
            type="button"
            className="convo-sidebar-new-btn"
            onClick={() => {
              onNewConversation();
              onClose();
            }}
          >
            + New Conversation
          </button>

          <button
            type="button"
            className={`convo-sidebar-gallery-btn${isGalleryActive ? " is-active" : ""}`}
            onClick={() => {
              onOpenGallery?.();
              onClose();
            }}
          >
            Gallery
          </button>
        </div>

        {/* recents section */}
        <p className="convo-sidebar-section-label">Recents</p>

        <ul className="convo-sidebar-list">
          {conversations.map((convo) => {
            const isActive = convo.id === activeId;

            return (
              <li key={convo.id}>
                <button
                  type="button"
                  className={`convo-sidebar-item${isActive ? " is-active" : ""}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => {
                    onSelect(convo.id);
                    onClose();
                  }}
                >
                  <span className="convo-sidebar-item-title">{convo.title}</span>
                  <span className="convo-sidebar-item-age">
                    {formatShortAge(convo.updatedAt, nowMs)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>,
    portalTarget
  );
}
