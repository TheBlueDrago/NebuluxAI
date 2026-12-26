import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { lazyRetry as lazy } from "@/lib/lazyRetry";

// Loaded only when it's shown, so the app starts faster for everyone else.
const Landing = lazy(() => import("@/pages/Landing"));

// "/": signed-in people go straight to the chat; everyone else sees what Nebulux AI is.
// "/home" (stay): the same page for people who are signed in, from the logo. Signed out it's just "/".
export default function Home({ stay = false }) {
  const { isAuthenticated } = useAuth();
  const { hash } = useLocation();
  if (isAuthenticated && !stay) return <Navigate to="/chat" replace />;
  if (!isAuthenticated && stay) return <Navigate to={"/" + hash} replace />;
  return <Landing />;
}
