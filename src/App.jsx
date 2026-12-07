import { useState } from "react";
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
import { getBouquet, meaningsFor, relatedTo } from "./data/presetBouquets";
import CreatePicker from "./pages/CreatePicker";
import CreateWithBlume from "./pages/CreateWithBlume";
import ManualCustomization from "./pages/ManualCustomization";
import "/src/appshared.css";
import Preview from "./pages/Preview";
import DetailsForm from "./pages/DetailsForm";
import DownloadTemplate from "./pages/DownloadTemplate";
import ConfirmDialog from "./components/ConfirmDialog";
import useLoadingCover from "./hooks/useLoadingCover";
import { LoadingContext } from "./hooks/usePageLoading";
import TransitionCover from "./components/TransitionCover";

export default function App() {
    // tells which screen we are on
    // can be swapped for React Router later
    const [view, setView] = useState("landing");
    const { phase, setLoading, onStep } = useLoadingCover();
    const [authMode, setAuthMode] = useState("login");
    const [orderDetails, setOrderDetails] = useState({});
    // bouquet details: the page we came from, and the bouquets opened since (for "Back")
    const [detailsReturn, setDetailsReturn] = useState("feed");
    const [bouquetTrail, setBouquetTrail] = useState([]);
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
    const [isGuest, setIsGuest] = useState(false);

    // sign out, then go back to the landing screen
    const handleLogout = async () => {
        await logOut();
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
    const [bouquet, setBouquet] = useState(undefined);
    const [previewImage, setPreviewImage] = useState(null);

    // manual customization: is there a design to lose, and where was the user trying to go?
    const [hasDraft, setHasDraft] = useState(false);
    const [pendingNav, setPendingNav] = useState(null);

    // every nav tap goes through here
    const navigate = (target) => {
        if (view === "manualCreate" && hasDraft && target !== "manualCreate") {
            setPendingNav(target);   // ask first
        } else {
            // Home tab always lands at the top of the feed (Back from a bouquet keeps your spot)
            if (target === "feed") setFeedTopSignal((n) => n + 1);
            setView(target);
        }
    };

    return (
        <div className="shell">
            <LoadingContext.Provider value={setLoading}>
                {hasNav(navView) && <TopBar />}

                <div className="shell__content">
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
                            onEdit={() => setView("editProfile")}
                            onLogout={handleLogout}
                            onLogin={() => { setAuthMode("login"); setView("auth"); }}
                            onSignup={() => { setAuthMode("signup"); setView("auth"); }}
                        />
                    )}
                    {view === "editProfile" && (
                        <EditProfile
                            onBack={() => setView("profile")}
                            onChangePassword={() => setView("changePassword")}
                        />
                    )}
                    {view === "changePassword" && (
                        <ChangePassword onBack={() => setView("editProfile")} />
                    )}

                    {/* the feed stays mounted (just hidden) while a bouquet opened from it is showing,
                        so Back returns to the same scroll spot, search and filters */}
                    {(view === "feed" || (view === "bouquetDetails" && detailsReturn === "feed")) && (
                        <HomeFeed
                            hidden={view !== "feed"}
                            scrollToTop={feedTopSignal}
                            isGuest={isGuest}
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
                            onBack={closeBouquet}
                            onOpenBouquet={openBouquet}
                            onGetDesign={(b) => {
                                setBouquet(b);
                                setPreviewImage(b?.image || null);
                                setView("preview");
                            }}
                            onRequireLogin={(mode) => { setAuthMode(mode); setView("auth"); }}
                        />
                    )}

                    {view === "create" && (
                        <CreatePicker
                            onManual={() => setView("manualCreate")}
                            onBlume={() => setView("aiCreate")}
                        />
                    )}

                    {view === "manualCreate" && (
                        <ManualCustomization
                            isGuest={isGuest}
                            onProgressChange={setHasDraft}
                            onFinish={(items) => {
                                setBouquet(items);
                                setPreviewImage(null);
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
                                setView("preview");
                            }}
                        />
                    )}
                    
                    {view === "preview" && (
                        <Preview
                            bouquet={bouquet}
                            imageSrc={previewImage}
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
                        onConfirm={() => { setView(pendingNav); setPendingNav(null); }}
                        onCancel={() => setPendingNav(null)}
                    />
                )}

                <BottomNav view={view} onNavigate={setView} />
                <TransitionCover phase={phase} onStep={onStep} />
            </LoadingContext.Provider>
        </div>
    );
}