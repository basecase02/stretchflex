// Signing in to the studio's page (./unfinished-page.ts) with an email and
// password kept in Cognito (StudioUsers in infra/template.src.yaml). Nobody can
// sign themselves up. These are Cognito's public calls: they need the app
// client's id and no AWS permission. Passwords are passed on and never kept or logged.
const call = async (action: string, body: Record<string, unknown>): Promise<Record<string, any>> => {
  const res = await fetch(process.env.COGNITO_URL ?? `https://cognito-idp.${process.env.AWS_REGION}.amazonaws.com/`, {
    method: "POST",
    headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${action}` },
    body: JSON.stringify({ ClientId: process.env.STUDIO_CLIENT_ID, ...body }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (res.ok) return data;
  throw Object.assign(new Error(`Cognito ${action} ${res.status}`), { name: String(data.__type ?? "").split("#").pop() || "CognitoError" });
};

const WEAK = "Choose a password with at least 10 characters, with a small letter and a number.";
const why = (e: unknown, wrong: string): string => {
  const name = (e as Error).name;
  if (name === "NotAuthorizedException" || name === "UserNotFoundException" || name === "CodeMismatchException" || name === "ExpiredCodeException") return wrong;
  if (name === "InvalidPasswordException" || name === "InvalidParameterException") return WEAK;
  if (name === "LimitExceededException" || name === "TooManyRequestsException" || name === "TooManyFailedAttemptsException") return "Too many tries. Please wait a while, then try again.";
  if (name === "PasswordResetRequiredException") return "Please choose a new password with “Forgot your password?”.";
  throw e;
};

/** `in`: signed in. `choose`: the first time, when the temporary password has to be replaced (`user` is Cognito's own name for them). */
export type SignIn = { in: true } | { choose: string; user: string } | { error: string };

export async function signIn(email: string, password: string): Promise<SignIn> {
  try {
    const r = await call("InitiateAuth", { AuthFlow: "USER_PASSWORD_AUTH", AuthParameters: { USERNAME: email, PASSWORD: password } });
    if (r.AuthenticationResult?.AccessToken) return { in: true };
    if (r.ChallengeName === "NEW_PASSWORD_REQUIRED" && r.Session) return { choose: String(r.Session), user: String(r.ChallengeParameters?.USER_ID_FOR_SRP ?? email) };
    throw new Error(`Cognito asked for ${r.ChallengeName}`);
  } catch (e) {
    return { error: why(e, "That email or password isn’t right.") };
  }
}

/** The first sign-in: the temporary password is replaced by their own. */
export async function choosePassword(user: string, password: string, session: string): Promise<SignIn> {
  try {
    const r = await call("RespondToAuthChallenge", { ChallengeName: "NEW_PASSWORD_REQUIRED", Session: session, ChallengeResponses: { USERNAME: user, NEW_PASSWORD: password } });
    if (r.AuthenticationResult?.AccessToken) return { in: true };
    throw new Error(`Cognito asked for ${r.ChallengeName}`);
  } catch (e) {
    return { error: why(e, "That took too long. Please sign in with the temporary password again.") };
  }
}

/** Emails a code, if there is such an account. The page says the same either way. */
export async function sendCode(email: string): Promise<{ error?: string }> {
  try {
    await call("ForgotPassword", { Username: email });
    return {};
  } catch (e) {
    if ((e as Error).name === "InvalidParameterException") return {};
    const error = why(e, "");
    return error ? { error } : {};
  }
}

export async function resetPassword(email: string, code: string, password: string): Promise<{ error?: string }> {
  try {
    await call("ConfirmForgotPassword", { Username: email, ConfirmationCode: code, Password: password });
    return {};
  } catch (e) {
    return { error: why(e, "That code isn’t right, or has run out.") };
  }
}
