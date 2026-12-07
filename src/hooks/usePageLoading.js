import { createContext, useContext, useEffect } from "react";

export const LoadingContext = createContext(() => {});

// call in any page that fetches data: usePageLoading(isLoading)
export function usePageLoading(isLoading) {
    const setLoading = useContext(LoadingContext);
    useEffect(() => {
        setLoading(isLoading);
        return () => setLoading(false);     // leaving page clears it
    }, [isLoading, setLoading]);
}