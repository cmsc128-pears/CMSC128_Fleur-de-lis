// ReviewManual.jsx — confirmation popup with strict bouquet checklist before creating a Manual Customization preview

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { peso, itemsOf, hasPrices, totalOf } from "../../data/bouquet";
import { getDailyLimit, watchImageQuota } from "../../services/quotaService";
import useUserProfile from "../../services/userUserProfile";
import LoginPrompt from "../pop-up/LoginPrompt";
import "./ReviewManual.css";

const CHECKLIST_GROUPS = [
  { key: "flowers", label: "Flowers", required: true },
  { key: "fillers", label: "Fillers", required: false },
  { key: "wrapper", label: "Wrapper & ribbon", required: false },
  { key: "addOns", label: "Add-ons", required: false },
];

// "baby pink" -> "Baby Pink", "metallic-gold" -> "Metallic-Gold"
const capitalizeWords = (text) =>
  String(text)
    .split(/([\s-]+)/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

function formatChecklistItem(item) {
  const tierLabel = item.tier || item.selectedOption || "";
  const rawColor = tierLabel ? "" : item.selectedColor || item.color || "";
  const color = Array.isArray(rawColor) ? rawColor[0] || "" : rawColor;
  const name = item.name || "Item";
  const hasColor = color && name.toLowerCase().includes(color.toLowerCase());
  const base = !color || hasColor ? name : `${capitalizeWords(color)} ${name}`;
  const qtyPrefix = item.quantity > 1 ? `${item.quantity}× ` : "";
  const optionSuffix =
    tierLabel && !base.toLowerCase().includes(tierLabel.toLowerCase()) ? ` (${tierLabel})` : "";
  return `${qtyPrefix}${base}${optionSuffix}`;
}

export default function ReviewManual({
  bouquet,
  isGuest = false,
  onConfirm,
  onCancel,
}) {
  const id = useId();
  const { profile, loading: profileLoading } = useUserProfile();
  const [quota, setQuota] = useState(() => ({ used: 0, max: getDailyLimit(isGuest) }));
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    if (profileLoading) return;
    return watchImageQuota(profile?.uid, isGuest, setQuota);
  }, [profile?.uid, profileLoading, isGuest]);

  // Focus the safe cancel button on mount and restore focus on close
  useEffect(() => {
    const opener = document.activeElement;
    cancelRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const rows = CHECKLIST_GROUPS.map(({ key, label, required }) => {
    const list = itemsOf(bouquet, key);
    return {
      key,
      label,
      required,
      lines: list.map(formatChecklistItem),
      ok: list.length > 0,
    };
  });

  const totalStems = itemsOf(bouquet, "flowers").reduce(
    (sum, f) => sum + (Number(f.quantity) || 1),
    0
  );
  const hasFlowers = rows[0].ok;
  const outOfCredits = quota.used >= quota.max;
  const showPrices = hasPrices(bouquet);

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel?.();
      return;
    }
    if (e.key === "Tab") {
      const first = cancelRef.current;
      const last = confirmRef.current;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  };

  const root =
    (typeof document !== "undefined" && document.querySelector(".shell")) ||
    (typeof document !== "undefined" ? document.body : null);

  if (!root) return null;

  return createPortal(
    <div
      className="review-manual-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div
        className="review-manual-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-note`}
        onKeyDown={handleKeyDown}
      >
        <h2 id={`${id}-title`} className="review-manual-title">
          Review your bouquet
        </h2>

        <ul className="review-manual-list">
          {rows.map((row) => (
            <li
              key={row.key}
              className={`review-manual-row${row.ok ? " is-ok" : ""}`}
            >
              <span className="review-manual-mark" aria-hidden="true">
                {row.ok ? "✓" : "○"}
              </span>
              <div className="review-manual-body">
                <p className="review-manual-label">
                  {row.label}
                  {row.key === "flowers" && row.ok
                    ? ` · ${totalStems} ${totalStems === 1 ? "stem" : "stems"}`
                    : ""}
                </p>
                {row.ok ? (
                  row.lines.map((line, idx) => (
                    <p key={`${line}_${idx}`} className="review-manual-line">
                      {line}
                    </p>
                  ))
                ) : (
                  <p className="review-manual-line is-none">
                    {row.required ? "Required — pick at least one flower" : "None selected"}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {showPrices && (
          <p className="review-manual-total">
            <span>Estimated Total</span>
            <span>{peso.format(totalOf(bouquet))}</span>
          </p>
        )}

        <p id={`${id}-note`} className="review-manual-note">
          Creating your bouquet preview uses 1 token ({quota.used} of {quota.max} used).
          You won&apos;t be able to edit your picks after this.
        </p>

        <div className="review-manual-actions">
          <button
            ref={cancelRef}
            type="button"
            className="review-manual-btn is-cancel"
            onClick={onCancel}
          >
            Keep editing
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="review-manual-btn is-confirm"
            disabled={!hasFlowers}
            onClick={() => {
              if (outOfCredits) {
                setTokenModalOpen(true);
                return;
              }
              onConfirm?.();
            }}
          >
            Create bouquet
          </button>
        </div>
      </div>

      {tokenModalOpen && (
        <LoginPrompt
          title={isGuest ? "You've used your free token" : "You've used up all your tokens today"}
          lead={
            isGuest ? (
              <>
                Log in or sign up to get <strong>5 daily tokens</strong> and start another round of
                creativity.
              </>
            ) : (
              <>
                Take a little break and come back <strong>tomorrow</strong> at{" "}
                <strong>12:00 AM</strong> to start another round of creativity.
              </>
            )
          }
          buttonLabel="OK"
          onClose={() => setTokenModalOpen(false)}
        />
      )}
    </div>,
    root
  );
}