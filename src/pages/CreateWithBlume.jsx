// CreateWithBlume.jsx — page shell connecting Gemini consultant, SiliconFlow previews & collective daily quotas

import { useEffect, useRef, useState } from "react";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import Icon from "../components/Icon";
import useUserProfile from "../services/userUserProfile";
import { getGuidedBlumeTurn } from "../services/aiCustomizationService";
import { generateBouquetImage } from "../services/bouquetImageGenerator";
import {
  consumeImageCredit,
  getDailyLimit,
  watchImageQuota,
} from "../services/quotaService";
import { INITIAL_BLUME_PROMPT } from "../data/blumeMockFlow";
import { peso } from "../data/bouquet";
import BlumeChatPanel from "../components/aiCustomization/BlumeChatPanel";
import VisualPreview from "../components/aiCustomization/VisualPreview";
import ConversationSidebar from "../components/aiCustomization/ConversationSidebar";
import ImageLightbox from "../components/aiCustomization/ImageLightbox";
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
    interactionId: undefined,
    pendingSummary: null,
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
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [quota, setQuota] = useState(() => ({ used: 0, max: getDailyLimit(isGuest) }));
  const [expandedImage, setExpandedImage] = useState(null);

  const convoCountRef = useRef(1);
  const msgCounterRef = useRef(0);
  const nextMsgId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  const activeConvo =
    conversations.find((c) => c.id === activeConvoId) || conversations[0];

  const updateConvo = (targetId, updater) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === targetId ? updater(c) : c))
    );
  };

  // Subscribe to collective daily image quota shared across Manual Customization & Create with Blume
  useEffect(() => {
    return watchImageQuota(profile?.uid, isGuest, setQuota);
  }, [profile?.uid, isGuest]);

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

  // Calls SiliconFlow Z-Image-Turbo (with Firestore cache) and deducts 1 credit only on success
  const requestBouquetPreview = async (targetId, summary, replaceErrorId = null) => {
    if (quota.used >= quota.max) {
      const limitText = isGuest
        ? "You've used your **1 free preview** as a guest 🌸 Sign up or log in to get **5 daily bouquet previews**—and you can still keep chatting with me for free! ✨"
        : `You've used all **${quota.max} of ${quota.max}** daily bouquet previews 🌸 Your credits refresh at midnight! You can still keep chatting with me for free anytime ✨`;

      updateConvo(targetId, (c) => ({
        ...c,
        messages: [
          ...c.messages,
          { id: nextMsgId("b"), sender: "blume", type: "text", text: limitText },
        ],
        quickChips: ["I have some changes"],
        updatedAt: Date.now(),
      }));
      return;
    }

    setIsGeneratingImage(true);
    if (replaceErrorId) {
      updateConvo(targetId, (c) => ({
        ...c,
        messages: c.messages.filter((m) => m.id !== replaceErrorId),
      }));
    }

    try {
      const result = await generateBouquetImage(summary.bouquetDraft || summary);

      if (!result.ok) {
        updateConvo(targetId, (c) => ({
          ...c,
          messages: [
            ...c.messages,
            {
              id: nextMsgId("b"),
              sender: "blume",
              type: "text",
              text: `${result.errorMessage} *(No image credit was used.)*`,
              isError: true,
              isImageError: true,
              retryable: Boolean(result.retryable),
              retrySummary: summary,
            },
          ],
          updatedAt: Date.now(),
        }));
        return;
      }

      // Show the generated preview right away, then record the collective credit
      const previewMsg = {
        id: nextMsgId("b"),
        sender: "blume",
        type: "preview",
        text: `Tada! Your heartfelt bouquet is complete and looking absolute perfection. Here's a peek at your custom creation and total: ${peso.format(summary.total || 0)}. Shall we lock in this design for your special occasion? 🌷💗`,
        imageUrl: result.imageUrl,
        summary,
      };

      updateConvo(targetId, (c) => ({
        ...c,
        messages: [...c.messages, previewMsg],
        pendingSummary: null,
        galleryItems: [
          ...c.galleryItems,
          {
            id: previewMsg.id,
            title: summary.title || c.title,
            imageUrl: result.imageUrl,
            summary,
          },
        ],
        updatedAt: Date.now(),
      }));

      setQuota((q) => ({ ...q, used: Math.min(q.used + 1, q.max) }));
      void consumeImageCredit(profile?.uid, isGuest);
    } catch (err) {
      console.error("[BouquetPreview]", err);
      updateConvo(targetId, (c) => ({
        ...c,
        messages: [
          ...c.messages,
          {
            id: nextMsgId("b"),
            sender: "blume",
            type: "text",
            text: "Something went wrong while generating your bouquet preview. Please tap **Retry Preview**. *(No image credit was used.)*",
            isError: true,
            isImageError: true,
            retryable: true,
            retrySummary: summary,
          },
        ],
        updatedAt: Date.now(),
      }));
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // Calls Gemini guided consultant for text turns and bouquet summaries
  const requestConsultantReply = async (targetId, promptText, prevInteractionId, replaceErrorId) => {
    setIsTyping(true);
    if (replaceErrorId) {
      updateConvo(targetId, (c) => ({
        ...c,
        messages: c.messages.filter((m) => m.id !== replaceErrorId),
      }));
    }

    const turn = await getGuidedBlumeTurn({
      userText: promptText,
      previousInteractionId: prevInteractionId,
    });

    const botMsg =
      turn.readyForSummary && turn.summary
        ? { id: nextMsgId("b"), sender: "blume", type: "summary", summary: turn.summary }
        : {
            id: nextMsgId("b"),
            sender: "blume",
            type: "text",
            text: turn.replyText,
            isError: !turn.ok,
            retryable: Boolean(turn.retryable),
            retryPrompt: promptText,
          };

    updateConvo(targetId, (c) => ({
      ...c,
      title: turn.suggestedTitle || c.title,
      messages: [...c.messages, botMsg],
      quickChips: turn.quickChips,
      interactionId: turn.nextInteractionId,
      pendingSummary: turn.readyForSummary ? turn.summary : c.pendingSummary,
      updatedAt: Date.now(),
    }));
    setIsTyping(false);
  };

  // Sends a message through Gemini, or generates a real SiliconFlow preview when confirming "Yes"
  const handleSendMessage = async (trimmed) => {
    const targetId = activeConvo.id;
    const initialEntries =
      activeConvo.messages.length === 0
        ? [{ id: nextMsgId("b"), sender: "blume", type: "text", text: INITIAL_BLUME_PROMPT }]
        : [];
    const userMsg = { id: nextMsgId("u"), sender: "user", type: "text", text: trimmed };

    updateConvo(targetId, (c) => ({
      ...c,
      messages: [...c.messages, ...initialEntries, userMsg],
      quickChips: [],
      updatedAt: Date.now(),
    }));

    if (activeConvo.pendingSummary && /^yes\b/i.test(trimmed)) {
      await requestBouquetPreview(targetId, activeConvo.pendingSummary);
      return;
    }

    await requestConsultantReply(targetId, trimmed, activeConvo.interactionId, null);
  };

  // Retries a failed Gemini text turn without retyping
  const handleRetryMessage = async (failedMsg) => {
    if (isTyping || isGeneratingImage || !failedMsg.retryPrompt) return;
    await requestConsultantReply(
      activeConvo.id,
      failedMsg.retryPrompt,
      activeConvo.interactionId,
      failedMsg.id
    );
  };

  // Retries a failed SiliconFlow image preview without losing the summary
  const handleRetryPreview = async (failedMsg) => {
    if (isTyping || isGeneratingImage || !failedMsg.retrySummary) return;
    await requestBouquetPreview(activeConvo.id, failedMsg.retrySummary, failedMsg.id);
  };

  // Returns from the preview action bar back to tweaking the bouquet in chat
  const handleBackFromPreview = () => {
    updateConvo(activeConvo.id, (c) => ({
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
      quickChips: ["Change flowers", "Change wrapper", "Add chocolates"],
      updatedAt: Date.now(),
    }));
  };

  // Triggers a browser download for the active gallery preview
  const handleDownloadPreview = (item) => {
    if (!item?.imageUrl) return;
    const link = document.createElement("a");
    link.href = item.imageUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = `${(item.title || "fleur-bouquet").toLowerCase().replace(/\s+/g, "-")}.png`;
    link.click();
  };

  // Hands off the selected AI bouquet to the Preview / Details flow
  const handleContinuePreview = (item) => {
    onFinish?.(item?.summary?.bouquetDraft || item?.summary || item);
  };

  return (
    <main className={`ai-create-page${isKeyboardOpen ? " is-keyboard-open" : ""}`}>
      {/* page title */}
      <h1 className="ai-create-title">Create with Blume</h1>

      {/* green rounded stage hosting the top toolbar + BlumeChatPanel or VisualPreview */}
      <section
        className="ai-create-stage"
        aria-label={activeTab === "chat" ? "Blume chat" : "Blume gallery"}
      >
        <header className="ai-create-stage-header">
          <button
            type="button"
            className="ai-create-convo-btn"
            onClick={() => {
              setSidebarOpenedAt(Date.now());
              setSidebarOpen(true);
            }}
            aria-label="Open conversations and gallery"
          >
            <Icon src={sidebarIcon} size={20} />
            <span className="ai-create-convo-title">{activeConvo.title}</span>
          </button>

          {activeTab === "chat" && (
            <div
              className="ai-create-credit-pill"
              title={
                isGuest
                  ? "1 free preview for guests (shared across Manual & Blume)"
                  : "5 daily previews (shared across Manual & Blume, resets at midnight)"
              }
            >
              <Icon src={imageGenIcon} size={15} />
              <span>
                {quota.used} of {quota.max}
              </span>
            </div>
          )}
        </header>

        {activeTab === "chat" ? (
          <BlumeChatPanel
            messages={activeConvo.messages}
            quickChips={activeConvo.quickChips}
            isTyping={isTyping}
            isGeneratingImage={isGeneratingImage}
            isKeyboardOpen={isKeyboardOpen}
            userInitials={userInitials}
            onSendMessage={handleSendMessage}
            onRetryMessage={handleRetryMessage}
            onRetryPreview={handleRetryPreview}
            onExpandImage={setExpandedImage}
            onBackFromPreview={handleBackFromPreview}
            onContinuePreview={handleContinuePreview}
          />
        ) : (
          <VisualPreview
            key={activeConvo.id}
            galleryItems={activeConvo.galleryItems}
            onExpandImage={setExpandedImage}
            onDownload={handleDownloadPreview}
            onContinue={handleContinuePreview}
          />
        )}
      </section>

      {/* slide-over conversation history & gallery sidebar */}
      <ConversationSidebar
        isOpen={sidebarOpen}
        conversations={conversations}
        activeId={activeConvo.id}
        isGalleryActive={activeTab === "preview"}
        nowMs={sidebarOpenedAt}
        onSelect={(id) => {
          setActiveConvoId(id);
          setActiveTab("chat");
        }}
        onNewConversation={handleNewConversation}
        onOpenGallery={() => setActiveTab("preview")}
        onClose={() => setSidebarOpen(false)}
      />

      {/* full-screen bouquet preview lightbox */}
      <ImageLightbox
        item={expandedImage}
        onClose={() => setExpandedImage(null)}
        onDownload={handleDownloadPreview}
      />
    </main>
  );
}
