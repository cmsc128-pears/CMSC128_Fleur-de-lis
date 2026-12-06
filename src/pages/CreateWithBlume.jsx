// CreateWithBlume.jsx — page shell switching between BlumeChatPanel and VisualPreview

import { useEffect, useRef, useState } from "react";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import useUserProfile from "../services/userUserProfile";
import { INITIAL_BLUME_PROMPT, getNextMockTurn } from "../data/blumeMockFlow";
import BlumeChatPanel from "../components/aiCustomization/BlumeChatPanel";
import VisualPreview from "../components/aiCustomization/VisualPreview";
import "./CreateWithBlume.css";

// Returns first + last initials (e.g. "Juan Antonio Cruz" -> "JC")
function getUserInitials(profile, fallback = "FN") {
  const fullName = [profile?.firstName, profile?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!fullName) return fallback;

  const words = fullName.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0][0].toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export default function CreateWithBlume({ isGuest = false, onFinish }) {
  const { profile } = useUserProfile();
  const userInitials = getUserInitials(profile, isGuest ? "G" : "FN");

  const [activeTab, setActiveTab] = useState("chat");
  const [conversationTitle, setConversationTitle] = useState("Conversation #1");
  const [messages, setMessages] = useState([]);
  const [quickChips, setQuickChips] = useState([]);
  const [flowStep, setFlowStep] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [galleryItems, setGalleryItems] = useState([]);
  const [usedCredits, setUsedCredits] = useState(0);

  const msgCounterRef = useRef(0);
  const nextMsgId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  const maxCredits = isGuest ? 1 : 5;

  // Hide the bottom navbar when the mobile virtual keyboard is open
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const checkKeyboard = () => setIsKeyboardOpen(vv.height < window.innerHeight - 120);
    checkKeyboard();
    vv.addEventListener("resize", checkKeyboard);
    return () => vv.removeEventListener("resize", checkKeyboard);
  }, []);

  // Sends a message through the guided flow and records generated previews in the gallery
  const handleSendMessage = (trimmed) => {
    const initialEntries =
      messages.length === 0
        ? [{ id: nextMsgId("b"), sender: "blume", type: "text", text: INITIAL_BLUME_PROMPT }]
        : [];
    const userMsg = { id: nextMsgId("u"), sender: "user", type: "text", text: trimmed };

    setMessages((prev) => [...prev, ...initialEntries, userMsg]);
    setQuickChips([]);
    setIsTyping(true);

    const turn = getNextMockTurn(flowStep, trimmed);

    setTimeout(() => {
      if (turn.suggestedTitle) setConversationTitle(turn.suggestedTitle);

      const botMsg = { id: nextMsgId("b"), sender: "blume", ...turn.reply };
      setMessages((prev) => [...prev, botMsg]);
      setQuickChips(turn.quickChips);
      setFlowStep(turn.nextStep);

      if (turn.consumesCredit && turn.reply.type === "preview") {
        setUsedCredits((c) => Math.min(c + 1, maxCredits));
        setGalleryItems((prev) => [
          ...prev,
          {
            id: botMsg.id,
            title: turn.reply.summary?.title || conversationTitle,
            imageUrl: turn.reply.imageUrl,
            summary: turn.reply.summary,
          },
        ]);
      }
      setIsTyping(false);
    }, 450);
  };

  // Returns from the preview action bar back to tweaking the bouquet in chat
  const handleBackFromPreview = () => {
    setMessages((prev) => [
      ...prev,
      {
        id: nextMsgId("b"),
        sender: "blume",
        type: "text",
        text: "Sure! What would you like to adjust in your bouquet? 🌷",
      },
    ]);
    setFlowStep(2);
    setQuickChips(["Change flowers", "Change wrapper", "Add chocolates"]);
  };

  // Triggers a browser download for the active gallery preview
  const handleDownloadPreview = (item) => {
    if (!item?.imageUrl) return;
    const link = document.createElement("a");
    link.href = item.imageUrl;
    link.download = `${(item.title || "fleur-bouquet").toLowerCase().replace(/\s+/g, "-")}.jpg`;
    link.click();
  };

  // Hands off the selected AI bouquet to the Preview / Details flow
  const handleContinuePreview = (item) => {
    onFinish?.(item?.summary || item);
  };

  return (
    <main className={`ai-create-page${isKeyboardOpen ? " is-keyboard-open" : ""}`}>
      {/* page title */}
      <h1 className="ai-create-title">Create with Blume</h1>

      {/* segmented tab switcher */}
      <div className="ai-create-tabs" role="tablist" aria-label="Blume views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "chat"}
          className={`ai-create-tab${activeTab === "chat" ? " is-active" : ""}`}
          onClick={() => setActiveTab("chat")}
        >
          Chat Assistant
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "preview"}
          className={`ai-create-tab${activeTab === "preview" ? " is-active" : ""}`}
          onClick={() => setActiveTab("preview")}
        >
          Visual Preview
        </button>
      </div>

      {/* conversation bar & image credit pill */}
      <div className="ai-create-toolbar">
        <button type="button" className="ai-create-convo-btn" aria-label="Open conversations">
          <img src={sidebarIcon} alt="" className="ai-create-toolbar-icon" aria-hidden="true" />
          <span className="ai-create-convo-title">{conversationTitle}</span>
        </button>

        {activeTab === "chat" && (
          <div className="ai-create-credit-pill" title="Daily AI bouquet image credits">
            <img src={imageGenIcon} alt="" className="ai-create-credit-icon" aria-hidden="true" />
            <span>
              {usedCredits} of {maxCredits}
            </span>
          </div>
        )}
      </div>

      {/* green rounded stage hosting Chat Assistant or Visual Preview */}
      <section
        className="ai-create-stage"
        aria-label={activeTab === "chat" ? "Blume chat" : "Blume gallery"}
      >
        {activeTab === "chat" ? (
          <BlumeChatPanel
            messages={messages}
            quickChips={quickChips}
            isTyping={isTyping}
            isKeyboardOpen={isKeyboardOpen}
            userInitials={userInitials}
            onSendMessage={handleSendMessage}
            onBackFromPreview={handleBackFromPreview}
            onContinuePreview={handleContinuePreview}
          />
        ) : (
          <VisualPreview
            galleryItems={galleryItems}
            onDownload={handleDownloadPreview}
            onContinue={handleContinuePreview}
          />
        )}
      </section>
    </main>
  );
}
