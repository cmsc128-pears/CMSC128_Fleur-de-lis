import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import "./ConfirmDialog.css";

// Reusable "are you sure?" popup. Render it only while it should show:
//
//   {askLeave && (
//       <ConfirmDialog
//           title="Leave without finishing?"
//           message="Your bouquet design will be lost if you leave now."
//           confirmLabel="Discard bouquet"
//           cancelLabel="Keep designing"
//           onConfirm={leave}
//           onCancel={() => setAskLeave(false)}
//       />
//   )}
//
// The filled, bold button on the right (confirmLabel) runs the action. The
// outlined button on the left (cancelLabel) is the safe way out. Esc and
// tapping the dark backdrop also count as cancel. Pass icon={null} to hide the warning triangle,
// or icon={<YourIcon />} to swap it.

function WarningIcon() {
    return (
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <circle cx="12" cy="17" r="0.5" fill="currentColor" />
        </svg>
    );
}

export default function ConfirmDialog({
    title,
    message,
    confirmLabel = "Yes",
    cancelLabel = "Cancel",
    onConfirm,
    onCancel,
    icon = <WarningIcon />,
}) {
    const id = useId();
    const confirmRef = useRef(null);
    const cancelRef = useRef(null);

    // start on the safe button, and give focus back to whatever opened the dialog
    useEffect(() => {
        const opener = document.activeElement;
        cancelRef.current?.focus();
        return () => opener?.focus?.();
    }, []);

    const handleKeyDown = (e) => {
        if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
            return;
        }
        // keep Tab inside the dialog
        if (e.key === "Tab") {
            const first = cancelRef.current;     // left button
            const last = confirmRef.current;     // right button
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    };

    // sits inside the app frame (.shell) so it dims the top bar and nav too
    const root = document.querySelector(".shell") ?? document.body;

    return createPortal(
        <div className="confirm" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
            <div
                className="confirm__card"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={`${id}-title`}
                aria-describedby={message ? `${id}-message` : undefined}
                onKeyDown={handleKeyDown}
            >
                {icon && <div className="confirm__icon">{icon}</div>}
                <h2 id={`${id}-title`} className="confirm__title">{title}</h2>
                {message && <p id={`${id}-message`} className="confirm__message">{message}</p>}

                <div className="confirm__actions">
                    <button ref={cancelRef} type="button" className="confirm__btn confirm__btn--cancel" onClick={onCancel}>
                        {cancelLabel}
                    </button>
                    <button ref={confirmRef} type="button" className="confirm__btn confirm__btn--confirm" onClick={onConfirm}>
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>,
        root
    );
}