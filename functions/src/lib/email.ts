import { SESv2Client, SendEmailCommand, type SendEmailCommandInput } from "@aws-sdk/client-sesv2";
import { render } from "@react-email/components";
import * as React from "react";
import * as logger from "firebase-functions/logger";
import { defineSecret } from "firebase-functions/params";
import { maskEmail } from "../pii";

const FROM = "Scorpio <hello@scorpioedu.org>";
const DEFAULT_REGION = "us-east-2";
/** Space sends to stay comfortably within SES rate limits; retry on throttling. */
const MIN_GAP_MS = 100;
const RATE_LIMIT_RETRIES = 3;
const CONNECT_TIMEOUT_MS = 2_500;
const SEND_TIMEOUT_MS = 10_000;

export const FOUNDER_REPLY_TO = "rushil@scorpioedu.org";
export const SITE_URL = "https://scorpioedu.org";

const awsAccessKeyId = defineSecret("AWS_ACCESS_KEY_ID");
const awsSecretAccessKey = defineSecret("AWS_SECRET_ACCESS_KEY");
export const SES_SECRETS = [awsAccessKeyId, awsSecretAccessKey];
export const sesCredentials = (): SesCredentials => ({
  accessKeyId: awsAccessKeyId.value(),
  secretAccessKey: awsSecretAccessKey.value(),
});

export interface SesCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
}

export interface EmailMessage {
  to: string | string[];
  subject: string;
  react: React.ReactElement;
  /** Where replies go. The From address is send-only: it has no inbox behind it. */
  replyTo?: string;
  /** Which kind of email this is (letters, digits, _ and - only), so SES can tag them apart. */
  tag?: string;
}

let cachedKey: string | null = null;
let cachedClient: SESv2Client | null = null;

function resolveCredentials(credentials?: SesCredentials): SesCredentials | null {
  const accessKeyId = (credentials?.accessKeyId || process.env.AWS_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (
    credentials?.secretAccessKey ||
    process.env.AWS_SECRET_ACCESS_KEY ||
    ""
  ).trim();
  if (!accessKeyId || !secretAccessKey) {
    logger.warn("No AWS SES credentials found. Skipping email send.");
    return null;
  }
  const region = (credentials?.region || process.env.AWS_SES_REGION || DEFAULT_REGION).trim();
  return { accessKeyId, secretAccessKey, region };
}

function client(credentials?: SesCredentials): SESv2Client | null {
  const resolved = resolveCredentials(credentials);
  if (!resolved) return null;
  const key = `${resolved.region}:${resolved.accessKeyId}:${resolved.secretAccessKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new SESv2Client({
      region: resolved.region,
      credentials: {
        accessKeyId: resolved.accessKeyId,
        secretAccessKey: resolved.secretAccessKey,
      },
      // Leave time inside the send deadline for the SDK to retry a stalled connection.
      requestHandler: { connectionTimeout: CONNECT_TIMEOUT_MS },
    });
    cachedKey = key;
  }
  return cachedClient;
}

/** A plain-text copy for clients that block HTML; a template that fails to render this way still sends. */
async function plainText(react: React.ReactElement): Promise<string | undefined> {
  return Promise.resolve()
    .then(() => render(react, { plainText: true }))
    .catch(() => undefined);
}

async function buildInput(message: EmailMessage): Promise<SendEmailCommandInput> {
  const [html, text] = await Promise.all([render(message.react), plainText(message.react)]);
  return {
    FromEmailAddress: FROM,
    Destination: {
      ToAddresses: Array.isArray(message.to) ? message.to : [message.to],
    },
    ...(message.replyTo ? { ReplyToAddresses: [message.replyTo] } : {}),
    ...(message.tag ? { EmailTags: [{ Name: "type", Value: message.tag }] } : {}),
    Content: {
      Simple: {
        Subject: { Data: message.subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: html, Charset: "UTF-8" },
          ...(text ? { Text: { Data: text, Charset: "UTF-8" } } : {}),
        },
      },
    },
  };
}

function errorFields(error: unknown) {
  if (!(error instanceof Error)) return { error: "unknown" };
  const { cause, code, $metadata } = error as Error & {
    cause?: unknown;
    code?: string;
    $metadata?: { attempts?: number; httpStatusCode?: number; requestId?: string };
  };
  return {
    error: error.name,
    ...(code ? { code } : {}),
    ...(cause instanceof Error ? { cause: cause.name } : {}),
    ...($metadata?.attempts !== undefined ? { attempts: $metadata.attempts } : {}),
    ...($metadata?.httpStatusCode !== undefined ? { status: $metadata.httpStatusCode } : {}),
    ...($metadata?.requestId ? { requestId: $metadata.requestId } : {}),
  };
}

function isThrottled(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.$metadata?.httpStatusCode === 429 ||
    e.name === "TooManyRequestsException" ||
    e.name === "Throttling" ||
    e.name === "ThrottlingException"
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let lastCallAt = 0;
/** Runs `call`, keeping calls from this instance paced and retrying when SES throttles. */
async function paced<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastCallAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCallAt = Date.now();
    try {
      return await call();
    } catch (error) {
      if (!isThrottled(error) || attempt >= RATE_LIMIT_RETRIES) throw error;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

export async function sendEmail({
  credentials,
  ...message
}: EmailMessage & { credentials?: SesCredentials }) {
  const sesClient = client(credentials);
  if (!sesClient) return;
  const input = await buildInput(message);
  try {
    const data = await paced(() =>
      sesClient.send(new SendEmailCommand(input), {
        abortSignal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }),
    );
    logger.info(`Email sent successfully to ${maskEmail(message.to)}`, { id: data?.MessageId });
    return data;
  } catch (error) {
    logger.error(`Failed to send email to ${maskEmail(message.to)}`, errorFields(error));
    throw error;
  }
}

/**
 * Sends many personalized emails (one per recipient) through SES with pacing and retries.
 * Permissive: one failed address is logged and the rest still go. Returns how many were accepted.
 */
export async function sendEmailBatch({
  credentials,
  messages,
}: {
  credentials?: SesCredentials;
  messages: EmailMessage[];
}) {
  if (messages.length === 0) return 0;
  const sesClient = client(credentials);
  if (!sesClient) return 0;
  let sent = 0;
  for (const message of messages) {
    try {
      const input = await buildInput(message);
      const result = await paced(() =>
        sesClient.send(new SendEmailCommand(input), {
          abortSignal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        }),
      );
      sent += 1;
      logger.info("Email accepted by SES", { id: result?.MessageId, tag: message.tag });
    } catch (error) {
      logger.error(`Failed to send email to ${maskEmail(message.to)}`, errorFields(error));
    }
  }
  logger.info("Batch email sent", { requested: messages.length, sent });
  return sent;
}
