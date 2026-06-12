import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "./auth";

export const requireAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();

    if (!request?.headers) {
      throw new Response("Unauthorized: no request headers", { status: 401 });
    }

    const session = await auth.api.getSession({ headers: request.headers });

    if (!session) {
      throw new Response("Unauthorized: invalid or missing session", { status: 401 });
    }

    return next({
      context: {
        userId: session.user.id,
        user:   session.user,
        session: session.session,
      },
    });
  }
);
