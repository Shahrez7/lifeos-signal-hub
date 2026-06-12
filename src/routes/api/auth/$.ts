import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/auth";

// Catch-all handler for all Better Auth endpoints under /api/auth/*
// Handles: /api/auth/sign-in/email, /api/auth/sign-up/email,
//          /api/auth/sign-out, /api/auth/session, etc.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET:  ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
});
