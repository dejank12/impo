import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Route, Routes } from "react-router-dom";

// The portable single-file build is opened from disk. There the pathname is
// the file's own path (/C:/Users/.../Imposinator_latest.html), which
// BrowserRouter can only match to "*" — a 404 on launch. HashRouter keeps the
// route in the fragment, which file:// leaves alone. Served builds are unchanged.
export const pickRouter = (protocol: string) => (protocol === "file:" ? HashRouter : BrowserRouter);
const Router = pickRouter(typeof window !== "undefined" ? window.location.protocol : "https:");
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ProfileProvider } from "@/contexts/ProfileContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <ProfileProvider>
        <TooltipProvider>
        <Toaster />
        <Sonner />
        <Router>
          <Routes>
            <Route path="/" element={<Index />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Router>
        </TooltipProvider>
      </ProfileProvider>
    </LanguageProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
