// ImageLightbox.jsx — full-screen preview modal with back icon (left) and download button (right)

import { useEffect } from "react";
import { createPortal } from "react-dom";
import backIcon from "../../assets/icons/back.svg";
import downloadIcon from "../../assets/icons/download.svg";
import Icon from "../Icon";
import "./ImageLightbox.css";

export default function ImageLightbox({ item, onClose, onDownload }) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item?.imageUrl) return null;

  const portalTarget =
    (typeof document !== "undefined" && document.querySelector(".shell")) ||
    (typeof document !== "undefined" ? document.body : null);

  if (!portalTarget) return null;

  return createPortal(
    <div
      className="image-lightbox-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={item.title || "Bouquet preview"}
    >
      {/* top action bar */}
      <header className="image-lightbox-header">
        <button
          type="button"
          className="image-lightbox-btn"
          onClick={onClose}
          aria-label="Back"
        >
          <Icon src={backIcon} size={22} />
        </button>

        <button
          type="button"
          className="image-lightbox-btn"
          onClick={() => onDownload?.(item)}
          aria-label="Download bouquet image"
        >
          <Icon src={downloadIcon} size={22} />
        </button>
      </header>

      {/* full-size image area (tapping around the photo also closes) */}
      <div className="image-lightbox-stage" onClick={onClose}>
        <img
          src={item.imageUrl}
          alt={item.title || "Generated bouquet preview"}
          className="image-lightbox-img"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>,
    portalTarget
  );
}
