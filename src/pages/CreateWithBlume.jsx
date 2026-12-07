// CreateWithBlume.jsx — page shell switching between BlumeChatPanel, VisualPreview & ConversationSidebar

import { useEffect, useRef, useState } from "react";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import useUserProfile from "../services/userUserProfile";
import { INITIAL_BLUME_PROMPT, getNextMockTurn } from "../data/blumeMockFlow";
import BlumeChatPanel from "../components/aiCustomization/BlumeChatPanel";
import VisualPreview from "../components/aiCustomization/VisualPreview";
import ConversationSidebar from "../components/aiCustomization/ConversationSidebar";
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

function createEmptyConversation(number, timestamp = Date.now()) {
  return {
    id: `convo_${number}`,
    title: `Conversation #${number}`,
    messages: [],
    quickChips: [],
    flowStep: 0,
    galleryItems: [],
    updatedAt: timestamp,
  };
}

export default function CreateWithBlume({ isGuest = false, onFinish }) {
  const { profile } = useUserProfile();
  const userInitials = getUserInitials(profile, isGuest ? "G" : "FN");

  const [activeTab, setActiveTab] = useState("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarOpenedAt, setSidebarOpenedAt] = useState(() => Date.now());
  const [conversations, setConversations] = useState(() => [createEmptyConversation(1)]);
  const [activeConvoId, setActiveConvoId] = useState("convo_1");
  const [isTyping, setIsTyping] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [usedCredits, setUsedCredits] = useState(0);

  const convoCountRef = useRef(1);
  const msgCounterRef = useRef(0);
  const nextMsgId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  const maxCredits = isGuest ? 1 : 5;
  const activeConvo =
    conversations.find((c) => c.id === activeConvoId) || conversations[0];

  // Helper to update only the currently active conversation
  const updateActiveConvo = (updater) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConvo.id ? updater(c) : c))
    );
  };

  // Hide the bottom navbar when the mobile virtual keyboard is open
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const checkKeyboard = () => setIsKeyboardOpen(vv.height < window.innerHeight - 120);
    checkKeyboard();
    vv.addEventListener("resize", checkKeyboard);
    return () => vv.removeEventListener("resize", checkKeyboard);
  }, []);

  // Starts a fresh conversation from the sidebar
  const handleNewConversation = () => {
    convoCountRef.current += 1;
    const fresh = createEmptyConversation(convoCountRef.current);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvoId(fresh.id);
    setActiveTab("chat");
  };

  // Sends a message through the guided flow and records generated previews in the gallery
  const handleSendMessage = (trimmed) => {
    const targetId = activeConvo.id;
    const currentStep = activeConvo.flowStep;
    const initialEntries =
      activeConvo.messages.length === 0
        ? [{ id: nextMsgId("b"), sender: "blume", type: "text", text: INITIAL_BLUME_PROMPT }]
        : [];
    const userMsg = { id: nextMsgId("u"), sender: "user", type: "text", text: trimmed };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? { ...c, messages: [...c.messages, ...initialEntries, userMsg], quickChips: [] }
          : c
      )
    );
    setIsTyping(true);

    const turn = getNextMockTurn(currentStep, trimmed);

    setTimeout(() => {
      const botMsg = { id: nextMsgId("b"), sender: "blume", ...turn.reply };

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetId) return c;
          const nextTitle = turn.suggestedTitle || c.title;
          const nextGallery =
            turn.consumesCredit && turn.reply.type === "preview"
              ? [
                  ...c.galleryItems,
                  {
                    id: botMsg.id,
                    title: turn.reply.summary?.title || nextTitle,
                    imageUrl: turn.reply.imageUrl,
                    summary: turn.reply.summary,
                  },
                ]
              : c.galleryItems;

          return {
            ...c,
            title: nextTitle,
            messages: [...c.messages, botMsg],
            quickChips: turn.quickChips,
            flowStep: turn.nextStep,
            galleryItems: nextGallery,
            updatedAt: Date.now(),
          };
        })
      );

      if (turn.consumesCredit && turn.reply.type === "preview") {
        setUsedCredits((c) => Math.min(c + 1, maxCredits));
      }
      setIsTyping(false);
    }, 450);
  };

  // Returns from the preview action bar back to tweaking the bouquet in chat
  const handleBackFromPreview = () => {
    updateActiveConvo((c) => ({
      ...c,
      messages: [
        ...c.messages,
        {
          id: nextMsgId("b"),
          sender: "blume",
          type: "text",
          text: "Sure! What would you like to adjust in your bouquet? 🌷",
        },
      ],
      flowStep: 2,
      quickChips: ["Change flowers", "Change wrapper", "Add chocolates"],
    }));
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
        <button
          type="button"
          className="ai-create-convo-btn"
          onClick={() => {
            setSidebarOpenedAt(Date.now());
            setSidebarOpen(true);
          }}
          aria-label="Open conversations"
        >
          <img src={sidebarIcon} alt="" className="ai-create-toolbar-icon" aria-hidden="true" />
          <span className="ai-create-convo-title">{activeConvo.title}</span>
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

      {/* green rounded stage hosting BlumeChatPanel or VisualPreview */}
      <section
        className="ai-create-stage"
        aria-label={activeTab === "chat" ? "Blume chat" : "Blume gallery"}
      >
        {activeTab === "chat" ? (
          <BlumeChatPanel
            messages={activeConvo.messages}
            quickChips={activeConvo.quickChips}
            isTyping={isTyping}
            isKeyboardOpen={isKeyboardOpen}
            userInitials={userInitials}
            onSendMessage={handleSendMessage}
            onBackFromPreview={handleBackFromPreview}
            onContinuePreview={handleContinuePreview}
          />
        ) : (
          <VisualPreview
            key={activeConvo.id}
            galleryItems={activeConvo.galleryItems}
            onDownload={handleDownloadPreview}
            onContinue={handleContinuePreview}
          />
        )}
      </section>

      {/* slide-over conversation history sidebar */}
      <ConversationSidebar
        isOpen={sidebarOpen}
        conversations={conversations}
        activeId={activeConvo.id}
        nowMs={sidebarOpenedAt}
        onSelect={setActiveConvoId}
        onNewConversation={handleNewConversation}
        onClose={() => setSidebarOpen(false)}
      />
    </main>
  );
}
