import { useEffect, useRef } from "react";
import "./Toast.css";

export default function Toast({ message, onClose, duration = 4000 }) {
  // keep the latest onClose without restarting the timer on every re-render
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => closeRef.current?.(), duration);
    return () => clearTimeout(timer);
  }, [message, duration]);

  if (!message) return null;

  return (
    <div className="toast" role="alert" onClick={() => closeRef.current?.()}>
      {message}
    </div>
  );
}