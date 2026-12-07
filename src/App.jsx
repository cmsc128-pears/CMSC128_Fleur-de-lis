import { useState, useRef, useEffect } from "react";
import Landing from "./pages/Landing";
import Onboarding from "./pages/Onboarding";
import AuthPage from "./pages/AuthPage";
import Profile from "./pages/Profile";
import EditProfile from "./pages/EditProfile";
import ChangePassword from "./pages/ChangePassword";
import TopBar from "./components/TopBar";
import BottomNav, { hasNav } from "./components/BottomNav";
import { logIn, signUp, logInAsGuest, logOut, resetPassword } from "./services/Auth";
import HomeFeed from "./pages/home/HomeFeed";
import BouquetDetails from "./pages/home/BouquetDetails";
import { getBouquet, meaningsFor, relatedTo, priceLineOf } from "./data/presetBouquets";
import { peso } from "./data/bouquet.js";
import useLikedBouquets from "./services/useLikedBouquets";
import CreatePicker from "./pages/CreatePicker";
import CreateWithBlume from "./pages/CreateWithBlume";
import ManualCustomization from "./pages/ManualCustomization";
import "/src/appshared.css";
import Preview from "./pages/Preview";
import DetailsForm from "./pages/DetailsForm";
import DownloadTemplate from "./pages/DownloadTemplate";
import ConfirmDialog from "./components/ConfirmDialog";
import Toast from "./components/Toast";
import useLoadingCover from "./hooks/useLoadingCover";
import { LoadingContext } from "./hooks/usePageLoading";
import TransitionCover from "./components/TransitionCover";
import { usePersistentState, useScrollMemory, clearPersisted, forgetScroll } from "./services/persist";

// every screen name; a saved view is only restored if it is one of these
const VIEWS = new Set(["landing", "onboarding", "auth", "profile", "editProfile", "changePassword",
    "feed", "bouquetDetails", "create", "manualCreate", "aiCreate", "preview", "details", "template"]);
// blob: URLs die on reload, so never restore one
const notBlob = (v) => v == null || !String(v).startsWith("blob:");

export default function App() {
    // tells which screen we are on
    // can be swapped for React Router later
    const [view, setView] = usePersistentState("view", "landing", { validate: (v) => VIEWS.has(v) });
    const { phase, setLoading, onStep } = useLoadingCover();
    const [authMode, setAuthMode] = useState("login");
    const [orderDetails, setOrderDetails] = usePersistentState("orderDetails", {});
    // bouquet details: the page we came from, and the bouquets opened since (for "Back")
    const [detailsReturn, setDetailsReturn] = usePersistentState("detailsReturn", "feed");
    const [bouquetTrail, setBouquetTrail] = usePersistentState("bouquetTrail", []);
    const openBouquetId = bouquetTrail[bouquetTrail.length - 1];
    const openBouquetData = getBouquet(openBouquetId);
    // goes up by one each time the Home tab is tapped; the feed scrolls to the top when it changes
    const [feedTopSignal, setFeedTopSignal] = useState(0);

    const openBouquet = (id) => {
        if (view !== "bouquetDetails") {
            setDetailsReturn(view);              // remember where the user was
            setBouquetTrail([id]);
        } else {
            setBouquetTrail((t) => [...t, id]);  // opened from "You may also like"
        }
        setView("bouquetDetails");
    };
    // Back: previous bouquet if there is one, otherwise the page we came from
    const closeBouquet = () => {
        if (bouquetTrail.length > 1) setBouquetTrail((t) => t.slice(0, -1));
        else setView(detailsReturn);
    };

    // the details page keeps the Home tab, top bar and bottom nav, like the feed
    const navView = view === "bouquetDetails" ? "feed" : view;
    

    // guests can browse and build bouquets but cannot favorite
    const [isGuest, setIsGuest] = usePersistentState("isGuest", false);

    // liked preset bouquets, shared by the Home feed, Bouquet Details and Profile > Liked Designs
    const { likedIds, isLiked, toggleLike, likeError, clearLikeError } = useLikedBouquets();

    // sign out, then go back to the landing screen
    const handleLogout = async () => {
        await logOut();
        setResumeBlume(false);
        setProfileResume(null);
        clearPersisted();          // wipe saved screens, drafts and scroll spots
        setIsGuest(false);
        setView("landing");
    };
    // one guest flow for every screen, sign in anonymously, mark as guest, go to the app
    const startGuest = async () => {
        await logInAsGuest();     
        setIsGuest(true);
        setView("feed");        
    };

    // the finished bouquet & generated preview image shared across Preview and DownloadTemplate
    const [bouquet, setBouquet] = usePersistentState("bouquet", undefined);
    const [previewImage, setPreviewImage] = usePersistentState("previewImage", null, { validate: notBlob });
    // price-only summary on Preview (preset bouquets and liked designs have no item breakdown).
    // null = show the full "Bouquet details" dropdown (Manual Customization, Create with Blume)
    const [previewPriceLine, setPreviewPriceLine] = usePersistentState("previewPriceLine", null);

    // true while a Blume chat is open: the Create tab reopens it instead of the picker
    const [resumeBlume, setResumeBlume] = usePersistentState("resumeBlume", false);

    // Edit Profile / Change Password left open: the Profile tab reopens it instead of the profile page
    const [profileResume, setProfileResume] = usePersistentState("profileResume", null,
        { validate: (v) => v === "editProfile" || v === "changePassword" });

    // after a reload, never land on a screen whose data is gone
    useEffect(() => {
        if (["preview", "details", "template"].includes(view) && !bouquet) setView("create");
        if (view === "bouquetDetails" && !openBouquetData) setView("feed");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // remembers the scroll spot of whichever screen scrolls inside the shell (HomeFeed keeps its own)
    const contentRef = useRef(null);
    useScrollMemory(contentRef, `shell:${view}`);

    // tapping a tile in Profile > Liked Designs: open it in Preview
    const openLikedDesign = (design) => {
        const preset = getBouquet(design.id);
        if (preset) {
            setBouquet(preset);
            setPreviewImage(preset.image || null);
            setPreviewPriceLine(priceLineOf(preset) ?? "Price not available yet");
        } else {
            // a liked custom design from the `designs` collection
            setBouquet(design);
            setPreviewImage(design.imageUrl || null);
            setPreviewPriceLine(design.totalPrice != null ? peso.format(design.totalPrice) : "Price not available yet");
        }
        setView("preview");
    };

    // manual customization: is there a design to lose, and where was the user trying to go?
    const [hasDraft, setHasDraft] = useState(false);
    const [pendingNav, setPendingNav] = useState(null);

    // every nav tap goes through here
    const navigate = (target) => {
        if (target === "profile" && profileResume) target = profileResume;   // back into Edit Profile
        if (target === "create" && resumeBlume) target = "aiCreate";   // back into the open Blume chat
        if (view === "manualCreate" && hasDraft && target !== "manualCreate") {
            setPendingNav(target);   // ask first
        } else {
            // Home tab always lands at the top of the feed (Back from a bouquet keeps your spot)
            if (target === "feed") { forgetScroll("feed"); setFeedTopSignal((n) => n + 1); }
            setView(target);
        }
    };

    return (
        <div className="shell">
            <LoadingContext.Provider value={setLoading}>
                {hasNav(navView) && <TopBar />}

                <div className="shell__content" ref={contentRef}>
                    {view === "landing" && <Landing onStart={() => setView("onboarding")} />}

                    {view === "onboarding" && (
                        <Onboarding
                            onBack={() => setView("landing")}
                            onLogin={() => { setAuthMode("login"); setView("auth"); }}
                            onJoin={() => { setAuthMode("signup"); setView("auth"); }}
                            onGuest={() => startGuest()}
                        />
                    )}


                    {view === "auth" && (
                        <AuthPage
                            initialMode={authMode}
                            onLogin={async (...args) => { const res = await logIn(...args); setIsGuest(false); return res; }}
                            onSignup={async (...args) => { const res = await signUp(...args); setIsGuest(false); return res; }}
                            onGuest={startGuest}
                            onResetPassword={resetPassword}
                            onAuthSuccess={() => setView("feed")}
                            onBack={() => setView("onboarding")}
                        />
                    )}

                {view === "profile" && (
                    <Profile
                        isGuest={isGuest}
                        likedBouquetIds={likedIds}
                        onOpenLiked={openLikedDesign}
                        onEdit={() => { setProfileResume("editProfile"); setView("editProfile"); }}
                        onLogout={handleLogout}
                        onLogin={() => { setAuthMode("login"); setView("auth"); }}
                        onSignup={() => { setAuthMode("signup"); setView("auth"); }}
                    />
                )}
                {view === "editProfile" && (
                    <EditProfile
                        onBack={() => { setProfileResume(null); setView("profile"); }}
                        onChangePassword={() => { setProfileResume("changePassword"); setView("changePassword"); }}
                    />
                )}
                {view === "changePassword" && (
                    <ChangePassword onBack={() => { setProfileResume("editProfile"); setView("editProfile"); }} />
                )}

                {/* the feed stays mounted (just hidden) while a bouquet opened from it is showing,
                    so Back returns to the same scroll spot, search and filters */}
                {(view === "feed" || (view === "bouquetDetails" && detailsReturn === "feed")) && (
                    <HomeFeed
                        hidden={view !== "feed"}
                        scrollToTop={feedTopSignal}
                        isGuest={isGuest}
                        isLiked={isLiked}
                        onToggleLike={toggleLike}
                        onRequireLogin={(mode) => { setAuthMode(mode); setView("auth"); }}
                        onOpenBouquet={openBouquet}
                    />
                )}

                {view === "bouquetDetails" && (
                    <BouquetDetails
                        // real bouquet from bouquets.json (see data/presetBouquets.js)
                        key={openBouquetId}
                        bouquet={openBouquetData}
                        meanings={meaningsFor(openBouquetData)}
                        related={relatedTo(openBouquetData)}
                        isGuest={isGuest}
                        isLiked={isLiked}
                        onToggleLike={toggleLike}
                        onBack={closeBouquet}
                        onOpenBouquet={openBouquet}
                        onGetDesign={(b) => {
                            setBouquet(b);
                            setPreviewImage(b?.image || null);
                            setPreviewPriceLine(priceLineOf(b) ?? "Price not available yet");
                            setView("preview");
                        }}
                        onRequireLogin={(mode) => { setAuthMode(mode); setView("auth"); }}
                    />
                )}

                    {view === "create" && (
                        <CreatePicker
                            onManual={() => setView("manualCreate")}
                            onBlume={() => { setResumeBlume(true); setView("aiCreate"); }}
                        />
                    )}

                {view === "manualCreate" && (
                    <ManualCustomization
                        isGuest={isGuest}
                        onProgressChange={setHasDraft}
                        onFinish={(items) => {
                            clearPersisted("manual:");
                            setBouquet(items);
                            setPreviewImage(null);
                            setPreviewPriceLine(null);
                            setView("preview");
                        }}
                    />
                )}


                {view === "aiCreate" && (
                    <CreateWithBlume
                        isGuest={isGuest}
                        onFinish={(payload) => {
                            setBouquet(payload);
                            setPreviewImage(payload?.imageUrl || null);
                            setPreviewPriceLine(null);
                            setView("preview");
                        }}
                        onBack={() => { setResumeBlume(false); setView("create"); }}
                    />
                )}
                
                {view === "preview" && (
                    <Preview
                        bouquet={bouquet}
                        imageSrc={previewImage}
                        priceLine={previewPriceLine}
                        isGuest={isGuest}
                        onImageReady={setPreviewImage}
                        onDownloadWithDetails={() => setView("details")}
                    />
                )}

                    {view === "details" && (
                        <DetailsForm
                            initial={orderDetails}
                            onBack={() => setView("preview")}
                            onSubmit={(d) => { setOrderDetails(d); setView("template"); }}
                        />
                    )}
                    
                    {view === "template" && (
                        <DownloadTemplate
                            bouquet={bouquet}
                            imageSrc={previewImage}
                            details={orderDetails}
                            onBack={() => setView("details")}
                        />
                    )}
                </div>

                {pendingNav && (
                    <ConfirmDialog
                        title="Leave without finishing?"
                        message="Your bouquet design will be lost if you leave now."
                        confirmLabel="Discard bouquet"
                        cancelLabel="Keep designing"
                        onConfirm={() => { clearPersisted("manual:"); setView(pendingNav); setPendingNav(null); }}
                        onCancel={() => setPendingNav(null)}
                    />
                )}

                <BottomNav view={view} onNavigate={navigate} />
                <TransitionCover phase={phase} onStep={onStep} />
                {/* a heart that couldn't be saved (it flips back on its own) */}
                <Toast message={likeError} onClose={clearLikeError} />
            </LoadingContext.Provider>
        </div>
    );
}