import { useState } from "react";
import blumeAvatar from "../../assets/images/blume.png";
import downloadIcon from "../../assets/icons/download.svg";
import chevronLeftIcon from "../../assets/icons/chevron-left.svg";
import chevronRightIcon from "../../assets/icons/chevron-right.svg";
import Icon from "../Icon";
import "./VisualPreview.css";

export default function VisualPreview({
  galleryItems = [],
  onExpandImage,
  onDownload,
  onContinue,
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  const count = galleryItems.length;
  const safeIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;
  const current = galleryItems[safeIndex] || null;

  const showPrev = () => setActiveIndex((i) => (i - 1 + count) % count);
  const showNext = () => setActiveIndex((i) => (i + 1) % count);

  return (
    <div className="blume-gallery-panel">
      {/* pinned header */}
      <header className="blume-gallery-header">
        <h2 className="blume-gallery-title">Blume&rsquo;s Gallery</h2>
        <p className="blume-gallery-sub">
          I kept all our bouquet creations right here so
          <br />
          you can look back anytime.
        </p>
      </header>

      {count === 0 ? (
        /* empty state when no previews have been generated yet */
        <div className="blume-gallery-empty">
          <img
            src={blumeAvatar}
            alt=""
            className="blume-gallery-logo"
            aria-hidden="true"
          />
          <p className="blume-gallery-empty-note">
            Start chatting with Blume to generate your first bouquet preview.
          </p>
        </div>
      ) : (
        /* 3:4 bouquet preview carousel */
        <>
          <div className="blume-gallery-stage">
            <button
              type="button"
              className="blume-gallery-nav"
              onClick={showPrev}
              disabled={count <= 1}
              aria-label="Previous bouquet"
            >
              <img src={chevronLeftIcon} alt="" className="blume-gallery-nav-icon" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="blume-gallery-frame"
              onClick={() => onExpandImage?.(current)}
              aria-label="View full-size bouquet preview"
            >
              <img
                src={current.imageUrl}
                alt={current.title || "Generated bouquet preview"}
                className="blume-gallery-img"
              />
            </button>

            <button
              type="button"
              className="blume-gallery-nav"
              onClick={showNext}
              disabled={count <= 1}
              aria-label="Next bouquet"
            >
              <img src={chevronRightIcon} alt="" className="blume-gallery-nav-icon" aria-hidden="true" />
            </button>
          </div>

          <div className="blume-gallery-footer">
            <div className="blume-gallery-actions">
              <button
                type="button"
                className="blume-gallery-btn is-outline"
                onClick={() => onDownload?.(current)}
              >
                <Icon src={downloadIcon} size={18} />
                <span>Download</span>
              </button>
              <button
                type="button"
                className="blume-gallery-btn is-primary"
                onClick={() => onContinue?.(current)}
              >
                Continue
              </button>
            </div>

            <p className="blume-gallery-disclaimer">
              <strong>Disclaimer:</strong> This is an AI-generated image for illustration purposes
              only. Actual product may vary.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
