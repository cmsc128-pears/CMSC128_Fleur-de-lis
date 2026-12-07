// ConversationSidebar.jsx — slide-over drawer to start or switch between Blume conversations

import { useEffect, useState } from "react";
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
  onDelete,
  onNewConversation,
  onOpenGallery,
  onClose,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const handleClose = () => {
    setConfirmDeleteId(null);
    onClose();
  };

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setConfirmDeleteId(null);
        onClose();
      }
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
        onClick={handleClose}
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
            onClick={handleClose}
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
              handleClose();
            }}
          >
            + New Conversation
          </button>

          <button
            type="button"
            className={`convo-sidebar-gallery-btn${isGalleryActive ? " is-active" : ""}`}
            onClick={() => {
              onOpenGallery?.();
              handleClose();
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
            const isConfirming = confirmDeleteId === convo.id;

            return (
              <li
                key={convo.id}
                className={`convo-sidebar-row${isActive ? " is-active" : ""}${
                  isConfirming ? " is-confirming" : ""
                }`}
              >
                {isConfirming ? (
                  <div className="convo-sidebar-confirm">
                    <span className="convo-sidebar-confirm-text">Delete chat?</span>
                    <div className="convo-sidebar-confirm-actions">
                      <button
                        type="button"
                        className="convo-sidebar-confirm-cancel"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="convo-sidebar-confirm-delete"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDelete?.(convo.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="convo-sidebar-item"
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => {
                        onSelect(convo.id);
                        handleClose();
                      }}
                    >
                      <span className="convo-sidebar-item-title">{convo.title}</span>
                      <span className="convo-sidebar-item-age">
                        {formatShortAge(convo.updatedAt, nowMs)}
                      </span>
                    </button>

                    {onDelete && (
                      <button
                        type="button"
                        className="convo-sidebar-delete-btn"
                        aria-label={`Delete ${convo.title}`}
                        title="Delete conversation"
                        onClick={() => setConfirmDeleteId(convo.id)}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>,
    portalTarget
  );
}
