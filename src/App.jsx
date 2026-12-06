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
import CreatePicker from "./pages/CreatePicker";
import CreateWithBlume from "./pages/CreateWithBlume";
import ManualCustomization from "./pages/ManualCustomization";
import HomeFeed from "./pages/home/HomeFeed"; // TEMP: preview HomeFeed UI
import "/src/appshared.css";
import Preview from "./pages/Preview";
import DetailsForm from "./pages/DetailsForm";
import DownloadTemplate from "./pages/DownloadTemplate";

export default function App() {
    // tells which screen we are on
    // can be swapped for React Router later
    const [view, setView] = useState("landing");
    const [authMode, setAuthMode] = useState("login");
    const [orderDetails, setOrderDetails] = useState({});
    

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

    // the finished bouquet; undefined means Preview/Template fall back to the demo data
    const [bouquet, setBouquet] = useState(undefined);

    return (
        <div className="shell">
            {hasNav(view) && <TopBar />}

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

                {/* todo: replace with actual feed screen */}
                {view === "feed" && <main style={{ padding: 24 }}>Feed (guest)</main>}

                {view === "create" && (
                    <CreatePicker
                        onManual={() => setView("manualCreate")}
                        onBlume={() => setView("aiCreate")}
                    />
                )}

                {view === "manualCreate" && (
                    <ManualCustomization
                        isGuest={isGuest}
                        onFinish={(items) => { setBouquet(items); setView("preview"); }}
                    />
                )}


                {view === "aiCreate" && (
                    <CreateWithBlume
                        isGuest={isGuest}
                        onFinish={(items) => { setBouquet(items); setView("preview"); }}
                    />
                )}
                
                {view === "preview" && (
                    <Preview 
                    //bouquet={bouquet} ignore this, use hardcode data instead 
                    onDownloadWithDetails={() => setView("details")} />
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
                    //bouquet={bouquet} ignore this, use hardcode data instead
                    details={orderDetails} onBack={() => setView("details")} />
                )}
            </div>

            <BottomNav view={view} onNavigate={setView} />
        </div>
    );
}