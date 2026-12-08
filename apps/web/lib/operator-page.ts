import { getSession } from "./auth";

/**
 * Every /admin page starts with `if (!(await isOperatorRequest())) return null;`.
 *
 * The admin layout's redirect is not enough on its own: Next renders a page
 * alongside its layout, so a page that doesn't check streams its data to whoever
 * asked, signed in or not. Returning nothing leaves the redirect to the layout.
 */
export async function isOperatorRequest(): Promise<boolean> {
  return Boolean((await getSession())?.user.isAdmin);
}
