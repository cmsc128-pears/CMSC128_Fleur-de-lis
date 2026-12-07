import { useRef, useState } from "react";

const MOVE_THRESHOLD = 6;    // px before a press counts as a drag
const CLOSE_DISTANCE = 80;   // px dragged down that closes the drawer
const FLICK_SPEED    = 0.5;  // px/ms downward flick that closes it

export default function useDragToClose(onClose) {
    const [dragY, setDragY] = useState(0);
    const drag = useRef(null);

    const onPointerDown = (e) => {
        drag.current = { startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, speed: 0, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e) => {
        const d = drag.current;
        if (!d) return;
        const dy = e.clientY - d.startY;
        if (!d.moved && Math.abs(dy) < MOVE_THRESHOLD) return;
        d.moved = true;

        const dt = e.timeStamp - d.lastT;
        if (dt > 0) d.speed = (e.clientY - d.lastY) / dt;   // positive = moving down
        d.lastY = e.clientY;
        d.lastT = e.timeStamp;

        setDragY(Math.max(0, dy));                           // can't drag above rest position
    };

    const onPointerUp = (e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;

        if (!d.moved) { onClose(); return; }                 // plain tap closes

        const dy = Math.max(0, e.clientY - d.startY);
        const idle = e.timeStamp - d.lastT > 100;            // finger paused before lifting
        const flick = !idle && d.speed > FLICK_SPEED;
        if (dy > CLOSE_DISTANCE || flick) onClose();
        else setDragY(0);                                    // snap back
    };

    const onPointerCancel = () => {
        drag.current = null;
        setDragY(0);
    };

    return {
        isDragging: dragY > 0,
        sheetStyle: { transform: `translateY(${dragY}px)` },
        backdropStyle: { opacity: Math.max(0, 1 - dragY / 300) },
        gripProps: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel,
            onClick: (e) => e.detail === 0 && onClose(),     // keyboard only; taps close on pointer up
        },
    };
}