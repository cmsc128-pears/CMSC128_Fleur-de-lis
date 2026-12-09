// CreateWithBlume.jsx — connects Gemini consultant, SiliconFlow previews, collective quotas & Firestore session persistence

import { useEffect, useRef, useState } from "react";
import sidebarIcon from "../assets/icons/sidebar.svg";
import imageGenIcon from "../assets/icons/image-gen-icon.svg";
import Icon from "../components/Icon";
import useUserProfile from "../services/userUserProfile";
import {
  INITIAL_BLUME_PROMPT,
  getGuidedBlumeTurn,
} from "../services/aiCustomizationService";
import { generateBouquetImage } from "../services/bouquetImageGenerator";
import {
  consumeImageCredit,
  getDailyLimit,
  watchImageQuota,
} from "../services/quotaService";
import { auth } from "../services/firebase";
import {
  deleteAISession,
  loadAISessions,
  readLocalAISessions,
  saveAISession,
} from "../services/aiSessionService";
import { peso } from "../data/bouquet";
import BlumeChatPanel from "../components/aiCustomization/BlumeChatPanel";
import VisualPreview from "../components/aiCustomization/VisualPreview";
import ConversationSidebar from "../components/aiCustomization/ConversationSidebar";
import ImageLightbox from "../components/aiCustomization/ImageLightbox";
import LoginPrompt from "../components/pop-up/LoginPrompt";
import { usePersistentState, clearPersisted } from "../services/persist";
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

function createEmptyConversation(number, uid = "guest") {
  const now = Date.now();
  return {
    id: `session_${uid}_${now}_${number}`,
    title: `Conversation #${number}`,
    messages: [],
    quickChips: [],
    interactionId: undefined,
    pendingSummary: null,
    galleryItems: [],
    updatedAt: now,
  };
}

function getNextConversationNumber(pastSessions = []) {
  const maxNumbered = pastSessions.reduce((max, s) => {
    const match = String(s.title || "").match(/^Conversation #(\d+)$/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return Math.max(pastSessions.length, maxNumbered) + 1;
}

function buildInitialConversations(isGuest) {
  const initialUid = auth.currentUser?.uid;
  const localSaved = readLocalAISessions(initialUid, isGuest).filter(
    (s) => s.messages.length > 0 || s.galleryItems.length > 0
  );
  const nextNum = getNextConversationNumber(localSaved);
  const fresh = createEmptyConversation(nextNum, initialUid || "guest");
  return { list: [fresh, ...localSaved], fresh, nextNum };
}

export default function CreateWithBlume({ isGuest = false, onFinish, onBack }) {
  const { profile, loading: profileLoading } = useUserProfile();
  const userInitials = getUserInitials(profile, isGuest ? "G" : "FN");

  const [activeTab, setActiveTab] = usePersistentState("blume:tab", "chat", {
    validate: (v) => v === "chat" || v === "preview",
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarOpenedAt, setSidebarOpenedAt] = useState(() => Date.now());
  const [initialSeed] = useState(() => buildInitialConversations(isGuest));
  const [conversations, setConversations] = useState(() => initialSeed.list);
  const [activeConvoId, setActiveConvoId] = usePersistentState("blume:convo", () => initialSeed.fresh.id);
  // the conversation that was open before a tab switch or reload (to reopen it once sessions load)
  const restoreConvoId = useRef(activeConvoId);
  const [sessionsReady, setSessionsReady] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [quota, setQuota] = useState(() => ({ used: 0, max: getDailyLimit(isGuest) }));
  const [expandedImage, setExpandedImage] = useState(null);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);

  const convoCountRef = useRef(initialSeed.nextNum);
  const msgCounterRef = useRef(0);
  const activeRequestIdRef = useRef(0);
  const nextMsgId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}_${Date.now()}_${msgCounterRef.current}`;
  };

  // Cancels any in-flight Blume text or image generation immediately (never deducts tokens)
  const handleStopGeneration = () => {
    activeRequestIdRef.current += 1;
    setIsTyping(false);
    setIsGeneratingImage(false);
  };

  const activeConvo =
    conversations.find((c) => c.id === activeConvoId) || conversations[0];

  // Updates a conversation in state
  const updateConvo = (targetId, updater) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === targetId ? updater(c) : c))
    );
  };

  // Load past conversations & gallery per user, and always start on a fresh new chat
  useEffect(() => {
    if (profileLoading) return;
    let active = true;

    loadAISessions(profile?.uid, isGuest).then((saved) => {
      if (!active) return;
      const pastSessions = saved.filter(
        (s) => s.messages.length > 0 || s.galleryItems.length > 0
      );
      const nextNum = getNextConversationNumber(pastSessions);
      const fresh = createEmptyConversation(nextNum, profile?.uid || "guest");
      convoCountRef.current = nextNum;
      setConversations([fresh, ...pastSessions]);
      // reopen the conversation the user was in; otherwise start a fresh one
      const restored = pastSessions.find((c) => c.id === restoreConvoId.current);
      setActiveConvoId(restored ? restored.id : fresh.id);
      setSessionsReady(true);
    });

    return () => {
      active = false;
    };
  }, [profile?.uid, profileLoading, isGuest]);

  // Persist the active conversation whenever its messages, title, or gallery items change
  useEffect(() => {
    if (!sessionsReady || !activeConvo) return;
    if (activeConvo.messages.length === 0 && activeConvo.galleryItems.length === 0) return;
    void saveAISession(profile?.uid, isGuest, activeConvo);
  }, [activeConvo, sessionsReady, profile?.uid, isGuest]);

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
    const fresh = createEmptyConversation(convoCountRef.current, profile?.uid || "guest");
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvoId(fresh.id);
    setActiveTab("chat");
  };

  // Deletes a conversation from state, localStorage, and Firestore
  const handleDeleteConversation = (targetId) => {
    void deleteAISession(profile?.uid, isGuest, targetId);

    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== targetId);
      if (remaining.length === 0) {
        convoCountRef.current += 1;
        const fresh = createEmptyConversation(
          convoCountRef.current,
          profile?.uid || "guest"
        );
        setActiveConvoId(fresh.id);
        return [fresh];
      }
      if (targetId === activeConvoId) {
        setActiveConvoId(remaining[0].id);
      }
      return remaining;
    });
  };

  // Calls SiliconFlow Z-Image-Turbo (with Firestore cache), always persists conversation + gallery on success
  const requestBouquetPreview = async (targetId, summary, replaceErrorId = null) => {
    if (quota.used >= quota.max) {
      setTokenModalOpen(true);
      return;
    }

    const reqId = ++activeRequestIdRef.current;
    setIsGeneratingImage(true);
    if (replaceErrorId) {
      updateConvo(targetId, (c) => ({
        ...c,
        messages: c.messages.filter((m) => m.id !== replaceErrorId),
      }));
    }

    try {
      const result = await generateBouquetImage(summary.bouquetDraft || summary);
      if (reqId !== activeRequestIdRef.current) return;

      if (!result.ok) {
        updateConvo(
          targetId,
          (c) => ({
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
          }),
          true
        );
        return;
      }

      // Immediately show AND persist the generated preview + gallery item regardless of Back/Continue
      const previewMsg = {
        id: nextMsgId("b"),
        sender: "blume",
        type: "preview",
        text: `Tada! Your heartfelt bouquet is complete and looking absolute perfection. Here's a peek at your custom creation and total: ${peso.format(summary.total || 0)}. Shall we lock in this design for your special occasion? 🌷💗`,
        imageUrl: result.imageUrl,
        summary,
      };

      updateConvo(
        targetId,
        (c) => ({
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
        }),
        true
      );

      setQuota((q) => ({ ...q, used: Math.min(q.used + 1, q.max) }));
      void consumeImageCredit(profile?.uid, isGuest);
    } catch (err) {
      if (reqId !== activeRequestIdRef.current) return;
      console.error("[BouquetPreview]", err);
      updateConvo(
        targetId,
        (c) => ({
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
        }),
        true
      );
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setIsGeneratingImage(false);
      }
    }
  };

  // Calls Gemini guided consultant for text turns and bouquet summaries, saving each turn
  const requestConsultantReply = async (
    targetId,
    promptText,
    prevInteractionId,
    replaceErrorId,
    existingSummary = null
  ) => {
    const reqId = ++activeRequestIdRef.current;
    setIsTyping(true);
    if (replaceErrorId) {
      updateConvo(targetId, (c) => ({
        ...c,
        messages: c.messages.filter((m) => m.id !== replaceErrorId),
      }));
    }

    let summaryToGenerate = null;

    try {
      const turn = await getGuidedBlumeTurn({
        userText: promptText,
        previousInteractionId: prevInteractionId,
      });
      if (reqId !== activeRequestIdRef.current) return;

      const resolvedSummary = turn.summary || existingSummary;
      if (turn.ok && turn.confirmGenerateImage && resolvedSummary) {
        updateConvo(targetId, (c) => ({
          ...c,
          title: turn.suggestedTitle || c.title,
          interactionId: turn.nextInteractionId,
          pendingSummary: resolvedSummary,
          quickChips: [],
          updatedAt: Date.now(),
        }));
        summaryToGenerate = resolvedSummary;
      } else {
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
      }
    } catch (err) {
      if (reqId !== activeRequestIdRef.current) return;
      console.error("[CreateWithBlume] Consultant turn failed:", err);
      updateConvo(targetId, (c) => ({
        ...c,
        messages: [
          ...c.messages,
          {
            id: nextMsgId("b"),
            sender: "blume",
            type: "text",
            text: "Blume had a quick hiccup 🌸 Tap **Try again** in a moment!",
            isError: true,
            retryable: true,
            retryPrompt: promptText,
          },
        ],
        updatedAt: Date.now(),
      }));
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setIsTyping(false);
      }
    }

    if (summaryToGenerate && reqId === activeRequestIdRef.current) {
      await requestBouquetPreview(targetId, summaryToGenerate);
    }
  };

  // Sends a message through Gemini, or generates a real SiliconFlow preview when confirming
  const handleSendMessage = async (trimmed) => {
    const targetId = activeConvo.id;
    const initialEntries =
      activeConvo.messages.length === 0
        ? [{ id: nextMsgId("b"), sender: "blume", type: "text", text: INITIAL_BLUME_PROMPT }]
        : [];
    const userMsg = { id: nextMsgId("u"), sender: "user", type: "text", text: trimmed };

    updateConvo(
      targetId,
      (c) => ({
        ...c,
        messages: [...c.messages, ...initialEntries, userMsg],
        quickChips: [],
        updatedAt: Date.now(),
      }),
      true
    );

    const lastMsg = activeConvo.messages[activeConvo.messages.length - 1];
    const hasSummary = Boolean(activeConvo.pendingSummary);
    const isExplicitGenerateCmd =
      /\b(generate|create|make|render|show)\s+(the\s+)?(image|preview|picture|photo|pic|bouquet\s+image)\b/i.test(
        trimmed
      );
    const isDirectConfirmOnSummary =
      lastMsg?.type === "summary" &&
      /^(yes|yep|yeah|yup|sure|ok|okay|sige|go ahead|go for it|proceed|looks good|sounds good)\b/i.test(
        trimmed
      ) &&
      !/\b(no|wait|change|instead|don't|dont|not yet|as long as|if|but)\b/i.test(trimmed);

    if (hasSummary && (isExplicitGenerateCmd || isDirectConfirmOnSummary)) {
      await requestBouquetPreview(targetId, activeConvo.pendingSummary);
      return;
    }

    await requestConsultantReply(
      targetId,
      trimmed,
      activeConvo.interactionId,
      null,
      activeConvo.pendingSummary
    );
  };

  // Retries a failed Gemini text turn without retyping
  const handleRetryMessage = async (failedMsg) => {
    if (isTyping || isGeneratingImage || !failedMsg.retryPrompt) return;
    await requestConsultantReply(
      activeConvo.id,
      failedMsg.retryPrompt,
      activeConvo.interactionId,
      failedMsg.id,
      activeConvo.pendingSummary
    );
  };

  // Retries a failed SiliconFlow image preview without losing the summary
  const handleRetryPreview = async (failedMsg) => {
    if (isTyping || isGeneratingImage || !failedMsg.retrySummary) return;
    await requestBouquetPreview(activeConvo.id, failedMsg.retrySummary, failedMsg.id);
  };

  // Returns from the preview action bar back to tweaking the bouquet (keeping the generated image saved!)
  const handleBackFromPreview = () => {
    updateConvo(
      activeConvo.id,
      (c) => ({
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
      }),
      true
    );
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

  // Hands off the selected AI bouquet (items + already-generated image) to Preview / Details
  const handleContinuePreview = (item) => {
    onFinish?.({
      ...(item?.summary?.bouquetDraft || {}),
      imageUrl: item?.imageUrl || null,
      title: item?.title || item?.summary?.title || activeConvo.title,
      summary: item?.summary || null,
    });
  };

  const handleBack = () => {
    if (activeTab === "preview") {
      setActiveTab("chat");
      return;
    }
    clearPersisted("blume:");   // leaving Blume on purpose: next visit starts fresh
    onBack?.();
  };

  // Collects all generated images across every saved conversation for Blume's Gallery
  const allGalleryItems = conversations.flatMap((c) => c.galleryItems || []);

  return (
    <main className={`ai-create-page${isKeyboardOpen ? " is-keyboard-open" : ""}`}>
      {/* page title + back btn  */}
      <div className="ai-create-header">
        <button
          type="button"
          className="ai-create-back-btn"
          onClick={handleBack}
          aria-label="Go back"
        >
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>

        <h1 className="ai-create-title">Create with Blume</h1>
      </div>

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
            <span className="ai-create-convo-title">
              {sessionsReady || conversations.length > 1 ? activeConvo.title : "New Conversation"}
            </span>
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
            onStop={handleStopGeneration}
            onRetryMessage={handleRetryMessage}
            onRetryPreview={handleRetryPreview}
            onExpandImage={setExpandedImage}
            onBackFromPreview={handleBackFromPreview}
            onContinuePreview={handleContinuePreview}
          />
        ) : (
          <VisualPreview
            galleryItems={allGalleryItems}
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
        onDelete={handleDeleteConversation}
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

      {/* out-of-tokens popup */}
      {tokenModalOpen && (
        <LoginPrompt
          title={isGuest ? "You've used your free token" : "You've used up all your tokens today"}
          lead={
            isGuest ? (
              <>
                Log in or sign up to get <strong>5 daily tokens</strong> and start another round of
                creativity.
              </>
            ) : (
              <>
                Take a little break and come back <strong>tomorrow</strong> at{" "}
                <strong>12:00 AM</strong> to start another round of creativity.
              </>
            )
          }
          buttonLabel="OK"
          onClose={() => setTokenModalOpen(false)}
        />
      )}
    </main>
  );
}