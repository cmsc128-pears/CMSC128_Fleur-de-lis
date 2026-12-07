import "./TransitionCover.css";
import logo from "../assets/images/logo.png";

export default function TransitionCover({ phase, onStep }) {
    if (phase === "idle") return null;

    return (
        <div
            className={`cover cover--${phase}`}
            aria-hidden="true"
            onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) onStep();
            }}
        >
            <img className="cover__logo" src={logo} alt="" />
            <div className="cover__spinner" />
        </div>
    );
}