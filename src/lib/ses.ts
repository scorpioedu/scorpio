import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const FROM = "Scorpio <hello@scorpioedu.org>";
const DEFAULT_REGION = "us-east-2";

export interface SesSendParams {
  to: string;
  subject: string;
  html?: string;
  text: string;
  tag?: string;
  credentials: {
    accessKeyId: string;
    secretAccessKey: string;
    region?: string;
  };
}

let cachedKey: string | null = null;
let cachedClient: SESv2Client | null = null;

function getClient(credentials: SesSendParams["credentials"]): SESv2Client {
  const region = (credentials.region || process.env.AWS_SES_REGION || DEFAULT_REGION).trim();
  const accessKeyId = credentials.accessKeyId.trim();
  const secretAccessKey = credentials.secretAccessKey.trim();
  const key = `${region}:${accessKeyId}:${secretAccessKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new SESv2Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
    cachedKey = key;
  }
  return cachedClient;
}

export async function sendSesEmail({ to, subject, html, text, tag, credentials }: SesSendParams) {
  const client = getClient(credentials);
  return client.send(
    new SendEmailCommand({
      FromEmailAddress: FROM,
      Destination: { ToAddresses: [to] },
      ...(tag ? { EmailTags: [{ Name: "type", Value: tag }] } : {}),
      Content: {
        Simple: {
          Subject: { Data: subject, Charset: "UTF-8" },
          Body: {
            ...(html ? { Html: { Data: html, Charset: "UTF-8" } } : {}),
            Text: { Data: text, Charset: "UTF-8" },
          },
        },
      },
    }),
    { abortSignal: AbortSignal.timeout(10_000) },
  );
}
