// CreatePicker.jsx — lets the user choose between Create your own or Create with Blume

import blumeIcon from "../assets/images/blume.png";
import manualSelectIcon from "../assets/images/manualSelect.png";
import chevronRightIcon from "../assets/icons/circle-right-chevron.svg";
import "./CreatePicker.css";

// Mode picker shown when tapping Create in the bottom navigation
export default function CreatePicker({ onManual, onBlume }) {
  return (
    <main className="create-picker">
      {/* page title & prompt */}
      <header className="create-picker-header">
        <h1 className="create-picker-title">Create your bouquet</h1>
        <p className="create-picker-subtitle">How would you like to begin?</p>
      </header>

      {/* creation mode cards */}
      <section className="create-picker-options" aria-label="Creation modes">
        {/* manual step-by-step builder */}
        <button type="button" className="create-option-card" onClick={onManual}>
          <span className="create-option-icon">
            <img src={manualSelectIcon} alt="" className="create-option-img" aria-hidden="true" />
          </span>
          <span className="create-option-body">
            <strong className="create-option-title">Create Your Own</strong>
            <span className="create-option-desc">
              Manually choose from available flowers to generate a design preview.
            </span>
          </span>
          <img
            src={chevronRightIcon}
            alt=""
            className="create-option-chevron"
            aria-hidden="true"
          />
        </button>

        {/* AI-assisted bouquet builder */}
        <button type="button" className="create-option-card" onClick={onBlume}>
          <span className="create-option-icon">
            <img src={blumeIcon} alt="" className="create-option-img" aria-hidden="true" />
          </span>
          <span className="create-option-body">
            <strong className="create-option-title">Create with Blume</strong>
            <span className="create-option-desc">
              Prompt AI to generate a design based on any idea, color, mood, or budget.
            </span>
          </span>
          <img
            src={chevronRightIcon}
            alt=""
            className="create-option-chevron"
            aria-hidden="true"
          />
        </button>
      </section>

      {/* bottom reassurance tagline */}
      <p className="create-picker-footer">
        You&rsquo;re always in control of your
        <br />
        dream bouquet
      </p>
    </main>
  );
}
